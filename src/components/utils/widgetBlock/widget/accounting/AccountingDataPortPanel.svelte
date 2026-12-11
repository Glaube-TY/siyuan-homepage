<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import AccountingIcon from "./AccountingIcon.svelte";
    import {
        parseQianjiCsv,
        parseQianjiJson,
        parseSiyuanHomepageJson,
        parseGenericCsv,
        detectImportFormat,
        buildAccountingImportPreview,
        importAccountingData,
        exportAccountingData,
        readFileAsText,
        isPcEnvironment,
        type AccountingImportFormat,
        type AccountingImportPreview,
        type AccountingImportResult,
        type AccountingImportRow,
        prepareAccountingImportAccounts,
        accountingImportReviewMessage,
    } from "./accountingImportExport";
    import { loadAccountingRecordsAll } from "./accountingData";
    import { loadAccountingAccounts } from "./accountingAccountData";
    import type { AccountingAppSettings } from "./accountingSettings";
    import type { AccountingAccount, AccountingAccountInput } from "./accountingTypes";
    import { accountingCurrency, resolveAccountingAccount } from "./accountingBalances";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        plugin: any;
        appSettings: AccountingAppSettings | null;
        onImportCompleted?: () => void | Promise<void>;
    }

    let { plugin, appSettings, onImportCompleted }: Props = $props();

    let selectedFormat = $state<AccountingImportFormat>("auto");
    let preview = $state<AccountingImportPreview | null>(null);
    let pendingRows = $state<AccountingImportRow[]>([]);
    let pendingAssets = $state<AccountingAccountInput[]>([]);
    let existingAssets = $state<AccountingAccount[]>([]);
    let existingIds = $state<Set<string>>(new Set());
    let parseBlocked = $state(false);
    let reviewRows = $derived(pendingRows.filter(r => !existingIds.has(r.recordId) && accountingImportReviewMessage(r)));
    let selectableAccounts = $derived([...existingAssets, ...pendingAssets.filter(a => !findExisting(a))] as AccountingAccount[]);

    function findExisting(account: AccountingAccountInput): AccountingAccount | undefined {
        if (preview?.format === "siyuan-homepage-json") return existingAssets.find(a => a.accountId === account.accountId);
        return resolveAccountingAccount(account.accountId, existingAssets, account.currency) || resolveAccountingAccount(account.name, existingAssets, account.currency);
    }

    function updateReviewAccount(row: AccountingImportRow, field: "account" | "counterAccount", event: Event): void {
        const ref = (event.target as HTMLSelectElement).value;
        row[field] = ref;
        if (field === "account") row.assetRef = ref; else row.counterAssetRef = ref;
        row.reviewAction = undefined;
    }
    let isImporting = $state(false);
    let progress = $state({ current: 0, total: 0, success: 0, skipped: 0, failed: 0 });
    let result = $state<AccountingImportResult | null>(null);
    let importError = $state("");
    let fileName = $state("");
    let isPc = $state(isPcEnvironment());

    let fileInput: HTMLInputElement | undefined = $state();

    const formatLabels: Record<AccountingImportFormat, string> = {
        auto: workspaceMessage("workspaces.money.importLabel1"),
        "qianji-csv": workspaceMessage("workspaces.money.importLabel2"),
        "qianji-json": workspaceMessage("workspaces.money.importLabel3"),
        "siyuan-homepage-json": workspaceMessage("workspaces.money.importLabel4"),
        "generic-csv": workspaceMessage("workspaces.money.importLabel5"),
    };

    async function buildPreview(format: Exclude<AccountingImportFormat, "auto">, text: string): Promise<void> {
        if (!appSettings) {
            importError = workspaceMessage("workspaces.money.importLabel6");
            return;
        }

        let rows: AccountingImportRow[] = [];
        let assets: AccountingAccountInput[] = [];
        const errors: string[] = [];

        try {
            switch (format) {
                case "qianji-csv": {
                    const parsed = parseQianjiCsv(text, appSettings);
                    rows = parsed.rows;
                    errors.push(...parsed.errors);
                    break;
                }
                case "qianji-json": {
                    const parsed = parseQianjiJson(text, appSettings);
                    rows = parsed.rows;
                    errors.push(...parsed.errors);
                    break;
                }
                case "siyuan-homepage-json": {
                    const parsed = parseSiyuanHomepageJson(text);
                    rows = parsed.rows;
                    assets = parsed.assets;
                    errors.push(...parsed.errors);
                    break;
                }
                case "generic-csv": {
                    const parsed = parseGenericCsv(text, appSettings);
                    rows = parsed.rows;
                    errors.push(...parsed.errors);
                    break;
                }
            }
        } catch (e) {
            importError = e instanceof Error ? e.message : workspaceMessage("workspaces.money.importLabel7");
            return;
        }

        const recordsResult = await loadAccountingRecordsAll(plugin, true);
        const accountsResult = await loadAccountingAccounts(plugin, true);
        if (!recordsResult.status.ok) throw new Error(recordsResult.status.message);
        if (!accountsResult.status.ok) throw new Error(accountsResult.status.message);
        const existingRecordIds = new Set(recordsResult.records.map(r => r.recordId));
        const existingAccounts = accountsResult.accounts;
        existingAssets = existingAccounts;
        existingIds = existingRecordIds;
        parseBlocked = errors.length > 0;

        pendingRows = rows;
        pendingAssets = prepareAccountingImportAccounts(rows.filter(r => !existingRecordIds.has(r.recordId)), existingAccounts, assets);
        preview = buildAccountingImportPreview(format, rows, existingRecordIds, existingAccounts, errors);
        preview.newAssetCount = pendingAssets.filter(a => !findExisting(a)).length;
        result = null;
        importError = "";
    }

    async function handleFileSelect(event: Event): Promise<void> {
        const target = event.target as HTMLInputElement;
        const file = target.files?.[0];
        if (!file || !appSettings) return;

        fileName = file.name;
        importError = "";
        result = null;
        preview = null;
        pendingRows = [];
        pendingAssets = [];

        try {
            const text = await readFileAsText(file);
            const detected: Exclude<AccountingImportFormat, "auto"> =
                selectedFormat === "auto" ? detectImportFormat(file.name, text) : selectedFormat;
            if (selectedFormat === "auto") {
                selectedFormat = detected;
            }
            await buildPreview(detected, text);
        } catch (e) {
            importError = e instanceof Error ? e.message : workspaceMessage("workspaces.money.importLabel8");
        } finally {
            if (fileInput) fileInput.value = "";
        }
    }

    async function runImport(): Promise<void> {
        if (!appSettings || (!pendingRows.length && !pendingAssets.length) || parseBlocked) return;

        isImporting = true;
        progress = { current: 0, total: pendingRows.length, success: 0, skipped: 0, failed: 0 };
        result = null;
        importError = "";

        try {
            const existingRecordIds = new Set<string>();
            const existingAccounts: AccountingAccount[] = [];

            const recordsResult = await loadAccountingRecordsAll(plugin, true);
            const accountsResult = await loadAccountingAccounts(plugin, true);
            if (!recordsResult.status.ok) throw new Error(recordsResult.status.message);
            if (!accountsResult.status.ok) throw new Error(accountsResult.status.message);
            recordsResult.records.forEach(r => existingRecordIds.add(r.recordId));
            existingAccounts.push(...accountsResult.accounts);

            result = await importAccountingData({
                plugin,
                appSettings,
                rows: pendingRows,
                existingRecordIds,
                existingAccounts,
                assets: pendingAssets,
                onProgress: (p) => {
                    progress = p;
                },
            });

            await onImportCompleted?.();
        } catch (e) {
            importError = e instanceof Error ? e.message : workspaceMessage("workspaces.money.importLabel9");
        } finally {
            isImporting = false;
            progress = { current: 0, total: 0, success: 0, skipped: 0, failed: 0 };
        }
    }

    function clearPreview(): void {
        preview = null;
        pendingRows = [];
        pendingAssets = [];
        existingAssets = [];
        existingIds = new Set();
        parseBlocked = false;
        result = null;
        importError = "";
        fileName = "";
        selectedFormat = "auto";
    }

    function triggerDownload(blob: Blob, name: string): void {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    async function runExport(): Promise<void> {
        if (!appSettings) {
            importError = workspaceMessage("workspaces.money.importLabel6");
            return;
        }
        try {
            const { blob, fileName: exportName } = await exportAccountingData({ plugin, appSettings });
            triggerDownload(blob, exportName);
        } catch (e) {
            importError = e instanceof Error ? e.message : workspaceMessage("workspaces.money.importLabel10");
        }
    }
</script>

<section class="sp-section">
    <div class="sp-section-title">{workspaceMessage("workspaces.money.importAndExport")}</div>

    <div class="sp-row">
        <label class="sp-label" for="import-format">{workspaceMessage("workspaces.money.importFormat")}</label>
        <select id="import-format" class="sp-select" bind:value={selectedFormat} disabled={isImporting}>
            <option value="auto">{workspaceMessage("workspaces.money.autoDetect")}</option>
            <option value="qianji-csv">{workspaceMessage("workspaces.money.qianjiCsv")}</option>
            <option value="qianji-json">{workspaceMessage("workspaces.money.qianjiJsonTxt")}</option>
            <option value="siyuan-homepage-json">{workspaceMessage("workspaces.money.pluginJsonBackup")}</option>
            <option value="generic-csv">{workspaceMessage("workspaces.money.genericCsv")}</option>
        </select>
    </div>

    {#if !isPc}
        <div class="sp-hint">{workspaceMessage("workspaces.money.importAndExportAreAvailableOnDesktop")}</div>
    {:else}
        <div class="sp-actions">
            <button class="sp-button sp-button--secondary" onclick={() => fileInput?.click()} disabled={isImporting}>
                <AccountingIcon name="open" size={14} />
                <span>{workspaceMessage("workspaces.money.chooseFile")}</span>
            </button>
            <input bind:this={fileInput} type="file" accept=".csv,.txt,.json" onchange={handleFileSelect} style="display: none;" />
        </div>
    {/if}

    {#if fileName}
        <div class="sp-file-name">{workspaceMessage("workspaces.money.selected")}{fileName}</div>
    {/if}

    {#if preview}
        <div class="sp-preview">
            <div class="sp-preview-title">{workspaceMessage("workspaces.money.importPreview")}</div>
            <div class="sp-preview-grid">
                <div class="sp-preview-item">
                    <span class="sp-preview-label">{workspaceMessage("workspaces.money.detectedFormat")}</span>
                    <span class="sp-preview-value">{formatLabels[preview.format]}</span>
                </div>
                <div class="sp-preview-item">
                    <span class="sp-preview-label">{workspaceMessage("workspaces.money.totalRecords")}</span>
                    <span class="sp-preview-value">{preview.totalRows}</span>
                </div>
                <div class="sp-preview-item">
                    <span class="sp-preview-label">{workspaceMessage("workspaces.money.validInvalid")}</span>
                    <span class="sp-preview-value">{preview.validRows} / {preview.invalidRows}</span>
                </div>
                <div class="sp-preview-item">
                    <span class="sp-preview-label">{workspaceMessage("workspaces.money.expensesIncomeTransfers")}</span>
                    <span class="sp-preview-value">{preview.expenseCount} / {preview.incomeCount} / {preview.transferCount}</span>
                </div>
                <div class="sp-preview-item">
                    <span class="sp-preview-label">{workspaceMessage("workspaces.money.expectedDuplicates")}</span>
                    <span class="sp-preview-value">{preview.duplicateCount}</span>
                </div>
                <div class="sp-preview-item">
                    <span class="sp-preview-label">{workspaceMessage("workspaces.money.expectedNewAssets")}</span>
                    <span class="sp-preview-value">{preview.newAssetCount}</span>
                </div>
            </div>

            {#if preview.sampleRows.length > 0}
                <div class="sp-preview-subtitle">{workspaceMessage("widget.viz.past")} {preview.sampleRows.length} {workspaceMessage("workspaces.money.previewItems")}</div>
                <div class="sp-sample-list">
                    {#each preview.sampleRows as row}
                        <div class="sp-sample-item">
                            <span class="sp-sample-date">{row.date}</span>
                            <span class="sp-sample-direction" data-direction={row.direction}>
                                {row.direction === "expense" ? workspaceMessage("workspaces.money.out") : row.direction === "income" ? workspaceMessage("workspaces.money.in") : workspaceMessage("workspaces.money.transfer2")}
                            </span>
                            <span class="sp-sample-title">{row.title}</span>
                            <span class="sp-sample-amount">{row.amount.toFixed(2)} {row.currency}</span>
                        </div>
                    {/each}
                </div>
            {/if}

            {#if pendingAssets.length}
                <div class="sp-preview-subtitle">{workspaceMessage("workspaces.money.importAccount")}</div>
                <p class="sp-hint">{workspaceMessage("workspaces.money.useANegativeNumberForDebtExclude2")}</p>
                {#each pendingAssets as account (account.accountId)}
                    <div class="sp-account-review">
                        <span>{account.name} · {account.currency}</span>
                        {#if findExisting(account)}
                            <span class="sp-hint">{workspaceMessage("workspaces.money.useTheExistingAccountBalance")}</span>
                        {:else}
                            <label>{workspaceMessage("workspaces.money.openingBalance")} <input class="sp-select" type="number" step="0.01" bind:value={account.openingBalance} disabled={isImporting} /></label>
                        {/if}
                    </div>
                {/each}
            {/if}
            {#if reviewRows.length}
                <div class="sp-preview-subtitle">{workspaceMessage("workspaces.money.reviewSpecialTransactions")}</div>
                {#each reviewRows as row}
                    <div class="sp-account-review">
                        <strong>{row.date} · {row.rawType || row.direction} · {row.amount} {row.currency}</strong>
                        <p class="sp-hint">{accountingImportReviewMessage(row)}</p>
                        {#if !row.rawType?.includes("退款")}
                            {#if !/借入|还款|还贷/.test(row.rawType || "")}
                                <label>{workspaceMessage("workspaces.money.direction")} <select class="sp-select" bind:value={row.direction} disabled={isImporting}><option value="expense">{workspaceMessage("workspaces.money.expenses")}</option><option value="income">{workspaceMessage("workspaces.money.income")}</option><option value="transfer">{workspaceMessage("workspaces.money.transfer")}</option></select></label>
                            {/if}
                            <label>{workspaceMessage("workspaces.money.sourceTransactionAccount")} <select class="sp-select" value={row.assetRef || row.account} onchange={e => updateReviewAccount(row, "account", e)} disabled={isImporting}>
                                <option value="">{workspaceMessage("workspaces.money.selectAnOption")}</option>
                                {#each selectableAccounts.filter(a => !a.archived && accountingCurrency(a.currency) === accountingCurrency(row.currency)) as a}<option value={a.accountId}>{a.name}</option>{/each}
                            </select></label>
                            {#if row.direction === "transfer"}<label>{workspaceMessage("workspaces.money.destinationAccount")} <select class="sp-select" value={row.counterAssetRef || row.counterAccount || ""} onchange={e => updateReviewAccount(row, "counterAccount", e)} disabled={isImporting}>
                                <option value="">{workspaceMessage("workspaces.money.selectAnOption")}</option>
                                {#each selectableAccounts.filter(a => !a.archived && accountingCurrency(a.currency) === accountingCurrency(row.currency)) as a}<option value={a.accountId}>{a.name}</option>{/each}
                            </select></label>{/if}
                        {/if}
                        <label>{workspaceMessage("workspaces.money.action")} <select class="sp-select" bind:value={row.reviewAction} disabled={isImporting}>
                            <option value={undefined}>{workspaceMessage("workspaces.money.needsReview")}</option>
                            {#if !row.rawType?.includes("退款")}<option value="confirmed">{workspaceMessage("workspaces.money.confirmAndImportIntoTheSelectedAccounts")}</option>{/if}
                            <option value="skip">{workspaceMessage("workspaces.money.skipThisImport")}</option>
                        </select></label>
                    </div>
                {/each}
            {/if}

            {#if preview.errors.length > 0}
                <div class="sp-preview-errors">
                    {#each preview.errors.slice(0, 5) as err}
                        <div class="sp-preview-error">{err}</div>
                    {/each}
                </div>
            {/if}
        </div>

        <div class="sp-actions">
            <button class="sp-button sp-button--primary" onclick={runImport} disabled={isImporting || parseBlocked || preview.invalidRows > 0 || (!preview.validRows && !pendingAssets.length) || reviewRows.some(r => !r.reviewAction)}>
                {#if isImporting}
                    {workspaceMessage("workspaces.money.importing")}
                {:else}
                    {workspaceMessage("workspaces.money.confirmImport")}
                {/if}
            </button>
            <button class="sp-button sp-button--ghost" onclick={clearPreview} disabled={isImporting}>{workspaceMessage("workspaces.money.clearPreview")}</button>
        </div>
    {/if}

    {#if isImporting}
        <div class="sp-progress">
            {workspaceMessage("workspaces.money.importing2")} {progress.current}/{progress.total} {workspaceMessage("workspaces.money.imported")} {progress.success} {workspaceMessage("workspaces.money.skipped")} {progress.skipped} {workspaceMessage("workspaces.money.failed")} {progress.failed}
        </div>
    {/if}

    {#if result}
        <div class="sp-result">
            {workspaceMessage("workspaces.money.importCompleteImported")} {result.successCount} {workspaceMessage("workspaces.money.duplicatesSkipped")} {result.skippedCount} {workspaceMessage("workspaces.money.failed")} {result.failedCount} {workspaceMessage("workspaces.money.newAssets")} {result.newAssetCount}
            {#if result.errors.length > 0}
                <div class="sp-result-errors">
                    {#each result.errors.slice(0, 5) as err}
                        <div class="sp-result-error">{err.recordId}: {err.message}</div>
                    {/each}
                </div>
            {/if}
        </div>
    {/if}

    {#if importError}
        <div class="sp-error" role="alert">{importError}</div>
    {/if}

    {#if isPc}
        <div class="sp-actions">
            <button class="sp-button sp-button--secondary" onclick={runExport} disabled={isImporting}>
                <AccountingIcon name="records" size={14} />
                <span>{workspaceMessage("workspaces.money.exportBackup")}</span>
            </button>
        </div>
    {/if}
</section>

<style>
    .sp-account-review { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--b3-border-color); }
    .sp-account-review label { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .sp-account-review .sp-hint { width: 100%; margin: 0; }
    .sp-section {
        margin-top: 16px;
        padding: 16px;
        border: 1px solid var(--b3-border-color, #e0e0e0);
        border-radius: 8px;
        background: var(--b3-theme-background, #fff);
    }

    .sp-section-title {
        font-size: 15px;
        font-weight: 600;
        margin-bottom: 12px;
        color: var(--b3-theme-on-background, #222);
    }

    .sp-row {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 12px;
    }

    .sp-label {
        font-size: 13px;
        color: var(--b3-theme-on-surface, #666);
        white-space: nowrap;
    }

    .sp-select {
        flex: 1;
        padding: 6px 10px;
        font-size: 13px;
        border: 1px solid var(--b3-border-color, #d0d0d0);
        border-radius: 6px;
        background: var(--b3-theme-background, #fff);
        color: var(--b3-theme-on-background, #222);
    }

    .sp-hint {
        font-size: 13px;
        color: var(--b3-theme-on-surface, #888);
        padding: 12px 0;
    }

    .sp-actions {
        display: flex;
        gap: 8px;
        margin-top: 12px;
    }

    .sp-button {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        font-size: 13px;
        border-radius: 6px;
        border: 1px solid var(--b3-border-color, #d0d0d0);
        background: var(--b3-theme-background, #fff);
        color: var(--b3-theme-on-background, #222);
        cursor: pointer;
    }

    .sp-button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .sp-button--primary {
        background: var(--b3-theme-primary, #4285f4);
        color: #fff;
        border-color: var(--b3-theme-primary, #4285f4);
    }

    .sp-button--ghost {
        border-color: transparent;
        background: transparent;
    }

    .sp-file-name {
        font-size: 12px;
        color: var(--b3-theme-on-surface, #888);
        margin-top: 8px;
    }

    .sp-preview {
        margin-top: 12px;
        padding: 12px;
        border-radius: 6px;
        background: var(--b3-theme-surface, #f8f9fa);
    }

    .sp-preview-title,
    .sp-preview-subtitle {
        font-size: 13px;
        font-weight: 600;
        margin-bottom: 8px;
        color: var(--b3-theme-on-background, #222);
    }

    .sp-preview-subtitle {
        margin-top: 12px;
    }

    .sp-preview-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        gap: 8px;
    }

    .sp-preview-item {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .sp-preview-label {
        font-size: 11px;
        color: var(--b3-theme-on-surface, #888);
    }

    .sp-preview-value {
        font-size: 13px;
        color: var(--b3-theme-on-background, #222);
    }

    .sp-sample-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .sp-sample-item {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        padding: 6px 8px;
        border-radius: 4px;
        background: var(--b3-theme-background, #fff);
        color: var(--b3-theme-on-background, #222);
    }

    .sp-sample-date {
        color: var(--b3-theme-on-surface, #888);
        white-space: nowrap;
    }

    .sp-sample-direction {
        width: 18px;
        height: 18px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        font-size: 10px;
        color: #fff;
        flex-shrink: 0;
    }

    .sp-sample-direction[data-direction="expense"] {
        background: #ef4444;
    }

    .sp-sample-direction[data-direction="income"] {
        background: #22c55e;
    }

    .sp-sample-direction[data-direction="transfer"] {
        background: #8b5cf6;
    }

    .sp-sample-title {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .sp-sample-amount {
        white-space: nowrap;
        font-weight: 500;
    }

    .sp-preview-errors,
    .sp-result-errors {
        margin-top: 8px;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .sp-preview-error,
    .sp-result-error {
        font-size: 12px;
        color: #ef4444;
    }

    .sp-progress {
        margin-top: 12px;
        font-size: 13px;
        color: var(--b3-theme-primary, #4285f4);
    }

    .sp-result {
        margin-top: 12px;
        font-size: 13px;
        padding: 10px;
        border-radius: 6px;
        background: var(--b3-theme-surface, #f0fdf4);
        color: var(--b3-theme-on-background, #222);
    }

    .sp-error {
        margin-top: 12px;
        font-size: 13px;
        color: #ef4444;
        padding: 8px;
        border-radius: 6px;
        background: #fef2f2;
    }
</style>
