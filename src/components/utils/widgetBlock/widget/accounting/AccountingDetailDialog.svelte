<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { projectWidgetTitle } from "@/homepage/theme/widgetPresentation/titleCompatibility";
    import { onMount } from "svelte";
    import { fitMobileDialogViewport } from "@/libs/mobileDialogPortal";
    import { confirmDialogBoolean, safeConfirmContent } from "@/libs/dialog";
    import AccountingIcon from "./AccountingIcon.svelte";
    import type { AccountingIconName } from "./accountingIconTypes";
    import AccountingDashboard from "./AccountingDashboard.svelte";
    import AccountingRecordForm from "./AccountingRecordForm.svelte";
    import AccountingRecordList from "./AccountingRecordList.svelte";
    import AccountingCharts from "./AccountingCharts.svelte";
    import AccountingSettingsPanel from "./AccountingSettingsPanel.svelte";
    import AccountingAssetsPanel from "./AccountingAssetsPanel.svelte";
    import type { AccountingAppSettings } from "./accountingSettings";
    import { loadAccountingSettings } from "./accountingSettings";
    import { loadAccountingAccounts } from "./accountingAccountData";
    import { accountingCurrency, inspectAccountingBalances } from "./accountingBalances";
    import {
        formatAccountingCurrency,
        summarizeAccounting,
    } from "./accountingAnalytics";
    import {
        archiveAccountingRecord,
        findAccountingRecordById,
        loadAccountingRecordsAll,
        loadAccountingRecordsForYear,
        loadAccountingRecordYears,
        saveAccountingRecord,
    } from "./accountingData";
    import type {
        AccountingAccount,
        AccountingFilter,
        AccountingPeriod,
        AccountingRecord,
        AccountingRecordInput,
        AccountingStoreStatus,
        AccountingWidgetConfig,
    } from "./accountingTypes";
    const { t: workspaceMessage } = useI18n();

    type DialogTab = "overview" | "transactions" | "record" | "analytics" | "settings" | "assets";

    interface Props {
        config: AccountingWidgetConfig;
        plugin?: any;
        appSettings?: AccountingAppSettings | null;
        accounts?: AccountingAccount[];
        initialTab?: DialogTab;
        initialRecordId?: string;
        onClose: () => void;
        onChanged?: () => void | Promise<void>;
        onSettingsChanged?: () => void;
    }

    let {
        config,
        plugin,
        appSettings = null,
        accounts = [],
        initialTab = "overview",
        initialRecordId = "",
        onClose,
        onChanged,
        onSettingsChanged,
    }: Props = $props();

    // Local mirrors — refreshed internally (set in onMount)
    let localAppSettings = $state<AccountingAppSettings | null>(null);
    let localAccounts = $state<AccountingAccount[]>([]);

    let effectiveCurrency = $derived(localAppSettings?.defaultCurrency || "CNY");
    let effectiveBudget = $derived(localAppSettings?.monthlyBudget ?? 0);
    let effectivePeriod = $derived(localAppSettings?.defaultPeriod || "month");

    let activeTab = $state<DialogTab>("overview");
    let dialogBodyEl = $state<HTMLDivElement | null>(null);
    let records = $state<AccountingRecord[]>([]);
    let status = $state<AccountingStoreStatus>({
        ok: false,
        missingFields: [],
        message: workspaceMessage("workspaces.money.ledgerState12"),
    });
    let isLoading = $state(true);
    let isSaving = $state(false);
    let actionError = $state("");
    let editingRecord = $state<AccountingRecord | null>(null);
    let listFilter = $state<AccountingFilter>({ direction: "all", month: getCurrentYearMonth() });
    let period = $state<AccountingPeriod>("month");
    let initialEditApplied = false;
    let availableYears = $state<number[]>([]);
    let selectedYear = $state<number>(new Date().getFullYear());
    let assetBalanceRecords = $state<AccountingRecord[]>([]);
    let assetDataError = $state("");
    let assetBalanceError = $state("");
    let balancesLoading = $state(true);
    let initialValues = $state<Partial<AccountingRecordInput> | undefined>();
    let statsCurrency = $state("CNY");
    let statsCurrencies = $derived([...new Set([effectiveCurrency, ...records.map(r => accountingCurrency(r.currency))])]);

    let summary = $derived(summarizeAccounting(records, {
        currency: statsCurrency,
        period: effectivePeriod,
        monthlyBudget: statsCurrency === effectiveCurrency ? effectiveBudget : 0,
        recentLimit: config.homeRecentLimit,
    }));

    const tabs: Array<{ key: DialogTab; label: string; icon?: AccountingIconName }> = [
        { key: "overview", label: workspaceMessage("workspaces.money.overview"), icon: "wallet" },
        { key: "transactions", label: workspaceMessage("workspaces.money.transactions"), icon: "records" },
        { key: "record", label: workspaceMessage("mobile.action.accounting.label"), icon: "plus" },
        { key: "analytics", label: workspaceMessage("workspaces.money.analysis"), icon: "chartColumn" },
        { key: "settings", label: workspaceMessage("mobile.action.settings.label"), icon: "settings" },
        { key: "assets", label: workspaceMessage("workspaces.money.assets"), icon: "landmark" },
    ];

    onMount(() => {
        activeTab = initialRecordId ? "record" : initialTab;
        localAppSettings = appSettings;
        statsCurrency = appSettings?.defaultCurrency || "CNY";
        localAccounts = accounts;
        period = localAppSettings?.defaultPeriod || "month";
        void initializeYearsAndRecords();
    });

    function getCurrentYearMonth(): string {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    }

    function getMonthForYear(year: number): string {
        const month = listFilter.month?.split("-")[1] || getCurrentYearMonth().split("-")[1];
        return `${year}-${month}`;
    }

    async function initializeYearsAndRecords(): Promise<void> {
        if (!plugin) return;
        const years = await loadAccountingRecordYears(plugin);
        availableYears = years;
        const currentYear = new Date().getFullYear();
        if (years.length === 0) {
            selectedYear = currentYear;
        } else if (years.includes(currentYear)) {
            selectedYear = currentYear;
        } else {
            selectedYear = years[0];
        }
        listFilter = { ...listFilter, month: getMonthForYear(selectedYear) };
        await refreshRecordsForYear(selectedYear);
        await refreshAssets();
        await refreshAssetBalanceRecords();
        if (initialRecordId && !initialEditApplied) {
            await openRecordAcrossYears(initialRecordId);
        }
    }

    async function refreshAssets(): Promise<void> {
        if (!plugin) {
            assetDataError = workspaceMessage("workspaces.money.ledgerState2");
            return;
        }
        try {
            const result = await loadAccountingAccounts(plugin, true);
            if (!result.status.ok) throw new Error(result.status.message);
            localAccounts = result.accounts;
            assetDataError = "";
        } catch (error) {
            assetDataError = error instanceof Error ? error.message : workspaceMessage("workspaces.money.ledgerState3");
        }
    }

    async function refreshSettingsAndAssets(): Promise<void> {
        if (!plugin) return;
        try {
            const settings = await loadAccountingSettings(plugin);
            localAppSettings = settings;
            await refreshRecordsForYear(selectedYear);
            await refreshAssets();
            await refreshAssetBalanceRecords();
        } catch {
            // Keep existing state on error
        }
    }

    async function refreshRecordsForYear(year: number): Promise<void> {
        if (!plugin) return;
        isLoading = true;
        try {
            actionError = "";
            selectedYear = year;
            const result = await loadAccountingRecordsForYear(plugin, year);
            records = result.records;
            status = result.status;
        } catch (error) {
            status = {
                ok: false,
                missingFields: [],
                message: error instanceof Error ? error.message : workspaceMessage("workspaces.money.ledgerState4"),
            };
        } finally {
            isLoading = false;
        }
    }

    async function refreshAssetBalanceRecords(): Promise<void> {
        if (!plugin) {
            assetBalanceError = workspaceMessage("workspaces.money.ledgerState5");
            balancesLoading = false;
            return;
        }
        balancesLoading = true;
        try {
            const result = await loadAccountingRecordsAll(plugin);
            if (!result.status.ok) throw new Error(result.status.message);
            assetBalanceRecords = result.records;
            assetBalanceError = "";
        } catch (error) {
            assetBalanceError = error instanceof Error ? error.message : workspaceMessage("workspaces.money.ledgerState6");
        } finally {
            balancesLoading = false;
        }
    }

    async function openRecordAcrossYears(recordId: string): Promise<void> {
        if (!plugin) return;
        const localMatch = records.find((r) => r.recordId === recordId);
        if (localMatch) {
            editingRecord = localMatch;
            activeTab = "record";
            initialEditApplied = true;
            return;
        }
        const record = await findAccountingRecordById(plugin, recordId);
        if (record) {
            const year = parseInt(record.date.slice(0, 4), 10);
            if (Number.isFinite(year)) {
                selectedYear = year;
                await refreshRecordsForYear(year);
            }
            editingRecord = record;
            activeTab = "record";
        }
        initialEditApplied = true;
    }

    async function handleMonthChange(month: string | undefined): Promise<void> {
        if (!month) {
            await refreshRecordsForYear(selectedYear);
            return;
        }
        listFilter = { ...listFilter, month };
    }

    function openCreateForm(): void {
        initialValues = undefined;
        editingRecord = null;
        activeTab = "record";
    }

    function openEditForm(record: AccountingRecord): void {
        initialValues = undefined;
        editingRecord = record;
        activeTab = "record";
    }

    function openQuickTransfer(account: AccountingAccount, repay = false): void {
        const currency = accountingCurrency(account.currency);
        const report = repay ? inspectAccountingBalances(localAccounts, assetBalanceRecords) : undefined;
        const funds = report ? localAccounts.filter(a =>
            !a.archived && a.accountId !== account.accountId && accountingCurrency(a.currency) === currency
            && !report.issues.has(a.accountId) && (report.balances.get(a.accountId) ?? 0) > 0,
        ) : [];
        const fund = funds.find(a => a.accountId === localAppSettings?.defaultAccountId) || funds[0];
        editingRecord = null;
        initialValues = {
            direction: "transfer",
            title: repay ? workspaceMessage("workspaces.money.repayment2", { value1: String(account.name) }) : "",
            categoryPrimary: repay ? "还款" : "转账",
            currency,
            account: repay ? fund?.accountId || "" : account.accountId,
            counterAccount: repay ? account.accountId : undefined,
        };
        activeTab = "record";
    }

    async function handleSaveRecord(input: AccountingRecordInput): Promise<void> {
        if (!plugin) return;
        isSaving = true;
        actionError = "";
        let saved = false;
        try {
            await saveAccountingRecord(plugin, {
                ...input,
                recordId: editingRecord?.recordId || input.recordId,
                createdAt: editingRecord?.createdAt || input.createdAt,
                currency: input.currency || effectiveCurrency,
            }, { expectedUpdatedAt: editingRecord?.updatedAt });
            saved = true;
            editingRecord = null;
            initialValues = undefined;
            activeTab = "transactions";
            selectedYear = Number(input.date.slice(0, 4));
            availableYears = await loadAccountingRecordYears(plugin);
            listFilter = { ...listFilter, month: input.date.slice(0, 7) };
            await refreshRecordsForYear(selectedYear);
            await refreshAssetBalanceRecords();
            await onChanged?.();
        } catch (error) {
            actionError = (saved ? workspaceMessage("workspaces.money.ledgerState7") : "") + (error instanceof Error ? error.message : workspaceMessage("workspaces.money.ledgerState8"));
            if (!saved) throw error;
        } finally {
            isSaving = false;
        }
    }

    async function handleDeleteRecord(record: AccountingRecord): Promise<void> {
        if (!plugin) return;
        const confirmed = await confirmDialogBoolean({
            title: workspaceMessage("workspaces.money.deleteTransaction"),
            content: safeConfirmContent(workspaceMessage("workspaces.money.archiveTransactionPrompt", { value1: record.title })),
        });
        if (!confirmed) return;

        actionError = "";
        try {
            await archiveAccountingRecord(plugin, record.recordId, record.date, { expectedUpdatedAt: record.updatedAt });
            if (editingRecord?.recordId === record.recordId) {
                editingRecord = null;
            }
            await refreshRecordsForYear(selectedYear);
            await refreshAssetBalanceRecords();
            await onChanged?.();
        } catch (error) {
            actionError = error instanceof Error ? error.message : workspaceMessage("workspaces.money.ledgerState9");
        }
    }
</script>

<div class="accounting-dialog" role="dialog" aria-label={workspaceMessage("workspaces.money.ledger")} use:fitMobileDialogViewport>
        <header class="dialog-header">
            <div class="dialog-title">
                <span class="dialog-icon"><AccountingIcon name="wallet" size={19} /></span>
                <div>
                    <h2>{projectWidgetTitle("accounting", config.title, workspaceMessage("widget.accounting.title")) || workspaceMessage("widget.accounting.title")}</h2>
                    <p>{records.length} {workspaceMessage("workspaces.money.unarchivedTransactions")} {formatAccountingCurrency(summary.balance, statsCurrency)} {workspaceMessage("workspaces.money.balance")}</p>
                </div>
            </div>
            <button type="button" class="dialog-close" onclick={onClose} title={workspaceMessage("common.close")} aria-label={workspaceMessage("workspaces.money.closeLedger")}>
                <AccountingIcon name="close" size={15} />
            </button>
        </header>

        <div class="dialog-tabs-shell">
            <nav class="dialog-tabs" aria-label={workspaceMessage("workspaces.money.ledgerTabs")}>
                {#each tabs as tab}
                    <button
                        type="button"
                        class:active={activeTab === tab.key}
                        aria-current={activeTab === tab.key ? "page" : undefined}
                        onclick={() => {
                            activeTab = tab.key;
                            if (tab.key === "record" && !editingRecord) {
                                initialValues = undefined;
                                editingRecord = null;
                            }
                            // Reset scroll on tab switch
                            if (dialogBodyEl) {
                                requestAnimationFrame(() => { dialogBodyEl!.scrollTop = 0; });
                            }
                        }}
                    >
                        {#if tab.key === "record" && tab.icon}
                            <span class="record-tab-icon" aria-hidden="true"><AccountingIcon name={tab.icon} size={15} /></span>
                        {:else if tab.icon}
                            <AccountingIcon name={tab.icon} size={15} />
                        {/if}
                        <span>{tab.label}</span>
                    </button>
                {/each}
            </nav>
        </div>

        {#if actionError}
            <div class="dialog-error">{actionError}</div>
        {/if}

        <div class="dialog-body" bind:this={dialogBodyEl}>
            {#if statsCurrencies.length > 1 && (activeTab === "overview" || activeTab === "analytics")}
                <label class="currency-filter">{workspaceMessage("workspaces.money.reportingCurrency")} <select bind:value={statsCurrency}>{#each statsCurrencies as currency}<option value={currency}>{currency}</option>{/each}</select></label>
            {/if}
            {#if isLoading}
                <div class="dialog-state">{workspaceMessage("workspaces.money.loadingTransactions")}</div>
            {:else if !status.ok}
                <div class="dialog-state error">
                    <strong>{status.message}</strong>
                    <button type="button" onclick={initializeYearsAndRecords}>{workspaceMessage("workspaces.habits.reload")}</button>
                    {#if status.missingFields.length > 0}
                        <span>{workspaceMessage("workspaces.money.missingFields")}{status.missingFields.join("、")}</span>
                    {/if}
                </div>
            {:else if activeTab === "overview"}
                <AccountingDashboard
                    {summary}
                    records={summary.recentRecords}
                    defaultCurrency={statsCurrency}
                    monthlyBudget={statsCurrency === effectiveCurrency ? effectiveBudget : 0}
                    onAdd={openCreateForm}
                    onEdit={openEditForm}
                />
            {:else if activeTab === "transactions"}
                <AccountingRecordList
                    {records}
                    accounts={localAccounts}
                    availableYears={availableYears}
                    selectedYear={selectedYear}
                    bind:filter={listFilter}
                    defaultCurrency={effectiveCurrency}
                    onEdit={openEditForm}
                    onDelete={handleDeleteRecord}
                    onMonthChange={handleMonthChange}
                    onYearChange={async (year) => {
                        listFilter = listFilter.month
                            ? { ...listFilter, month: getMonthForYear(year) }
                            : { ...listFilter };
                        await refreshRecordsForYear(year);
                    }}
                />
            {:else if activeTab === "record"}
                <AccountingRecordForm
                    record={editingRecord}
                    {initialValues}
                    balanceError={assetDataError || assetBalanceError || (balancesLoading ? workspaceMessage("workspaces.money.ledgerState10") : "")}
                    defaultCurrency={effectiveCurrency}
                    submitting={isSaving}
                    appSettings={localAppSettings}
                    accounts={localAccounts}
                    balanceRecords={assetBalanceRecords}
                    onSubmit={handleSaveRecord}
                    onCancel={() => {
                        editingRecord = null;
                        initialValues = undefined;
                        activeTab = "transactions";
                    }}
                />
            {:else if activeTab === "analytics"}
                <div class="analytics-head">
                    <label>
                        <span>{workspaceMessage("workspaces.money.reportingPeriod")}</span>
                        <select bind:value={period}>
                            <option value="month">{workspaceMessage("workspaces.countdown.thisMonth")}</option>
                            <option value="recent30">{workspaceMessage("workspaces.money.last30Days")}</option>
                            <option value="year">{workspaceMessage("workspaces.countdown.thisYear")}</option>
                        </select>
                    </label>
                    <p>{workspaceMessage("workspaces.money.transferSavedTrendsAndCategoryReportsCount")}</p>
                </div>
                <AccountingCharts
                    records={records.filter(r => accountingCurrency(r.currency) === statsCurrency)}
                    {period}
                    year={selectedYear}
                    defaultCurrency={statsCurrency}
                    onYearChange={async (year) => {
                        await refreshRecordsForYear(year);
                    }}
                />
            {:else if activeTab === "settings"}
                <AccountingSettingsPanel
                    {plugin}
                    appSettings={localAppSettings}
                    onChanged={async () => {
                        await refreshSettingsAndAssets();
                        onSettingsChanged?.();
                    }}
                />
            {:else if activeTab === "assets"}
                <AccountingAssetsPanel
                    {plugin}
                    appSettings={localAppSettings}
                    accounts={localAccounts}
                    records={assetBalanceRecords}
                    dataError={assetDataError || assetBalanceError}
                    {balancesLoading}
                    onRetry={async () => { await refreshAssets(); await refreshAssetBalanceRecords(); }}
                    onQuickTransfer={openQuickTransfer}
                    onChanged={async () => {
                        await refreshSettingsAndAssets();
                        onSettingsChanged?.();
                    }}
                />
            {/if}
        </div>
</div>

<style lang="scss">
    .currency-filter { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
    .record-tab-icon { display: none; }

    :global(.accounting-detail-dialog-host--mobile) .record-tab-icon {
        display: inline-flex;
    }

    .accounting-dialog {
        width: 100%;
        height: 100%;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border-radius: 10px;
        background: var(--b3-theme-background);
        color: var(--b3-theme-on-background);
    }

    .dialog-header {
        flex: 0 0 auto;
        min-height: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.9rem 1rem;
        border-bottom: 1px solid var(--b3-border-color);
    }

    .dialog-title {
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 0.7rem;
    }

    .dialog-icon {
        width: 2.25rem;
        height: 2.25rem;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: color-mix(in srgb, var(--b3-theme-primary) 12%, transparent);
        color: var(--b3-theme-primary);
    }

    h2, p { margin: 0; }

    h2 {
        font-size: 1.05rem;
        line-height: 1.35;
    }

    .dialog-title p,
    .analytics-head p {
        margin-top: 0.12rem;
        color: var(--b3-theme-on-surface, CanvasText);
        font-size: 0.76rem;
    }

    .dialog-close {
        width: 32px;
        height: 32px;
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid color-mix(in srgb, var(--b3-border-color, ButtonBorder) 75%, transparent);
        border-radius: 6px;
        background: transparent;
        color: var(--b3-theme-on-background, CanvasText);
        cursor: pointer;
    }

    .dialog-close:hover {
        background: var(--b3-list-hover, var(--b3-theme-surface, Canvas));
    }

    .dialog-close:focus-visible {
        outline: 2px solid var(--b3-theme-primary, Highlight);
        outline-offset: 2px;
    }

    .dialog-tabs-shell {
        flex: 0 0 auto;
        min-height: 0;
        overflow: hidden;
        padding: 0.6rem 0.75rem 0;
        background: var(--b3-theme-background);
    }

    .dialog-tabs {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 0;
        padding: 0.35rem;
        border-radius: 10px;
        background: var(--b3-theme-surface);
        overflow: hidden;
        scrollbar-width: none;
        -ms-overflow-style: none;
    }

    .dialog-tabs::-webkit-scrollbar {
        display: none;
    }

    .dialog-tabs button {
        min-width: 0;
        height: 2.05rem;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.3rem;
        padding: 0.28rem 0.35rem;
        border: none;
        border-radius: 8px;
        background: transparent;
        color: var(--b3-theme-on-surface, CanvasText);
        cursor: pointer;
        font: inherit;
        font-size: 0.8rem;
        font-weight: 550;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        transition: all 0.15s;
    }

    .dialog-tabs button:hover {
        color: var(--b3-theme-on-background);
    }

    .dialog-tabs button.active {
        background: var(--b3-theme-background);
        color: var(--b3-theme-on-background);
        font-weight: 650;
        box-shadow: 0 1px 3px rgba(0,0,0,0.06);
    }

    .dialog-error {
        flex: 0 0 auto;
        margin: 0.65rem 1rem 0;
        padding: 0.45rem 0.6rem;
        border-radius: 6px;
        background: color-mix(in srgb, var(--b3-theme-error) 12%, transparent);
        color: var(--b3-theme-error);
        font-size: 0.78rem;
    }

    .dialog-body {
        flex: 1 1 0;
        min-height: 0;
        overflow-y: auto;
        overflow-x: hidden;
        padding: 1rem;
        background: var(--b3-theme-surface, color-mix(in srgb, var(--b3-theme-on-background, CanvasText) 4%, var(--b3-theme-background, Canvas)));
        scrollbar-gutter: stable;
        overscroll-behavior: contain;
    }

    .dialog-state {
        min-height: 16rem;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
        color: var(--b3-theme-on-surface-light);
        text-align: center;
    }

    .dialog-state.error strong {
        color: var(--b3-theme-error);
    }

    .analytics-head {
        display: flex;
        align-items: end;
        justify-content: space-between;
        gap: 0.75rem;
        margin-bottom: 0.75rem;
        flex-wrap: wrap;
    }

    .analytics-head label {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        color: var(--b3-theme-on-surface-light);
        font-size: 0.76rem;
    }

    .analytics-head select {
        min-width: 9rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-surface);
        color: var(--b3-theme-on-background);
        padding: 0.38rem 0.45rem;
        font: inherit;
    }

    // ── Dialog host container fixes ──
    :global(.accounting-detail-dialog-host .dialog-content) {
        overflow: hidden;
        min-height: 0;
    }

    :global(.accounting-detail-dialog-host .b3-dialog__container) {
        overflow: hidden;
    }

    // ── Mobile / narrow width ──
    @media (max-width: 640px) {
        .accounting-dialog {
            border-radius: 0;
        }

        .dialog-header {
            padding-top: max(0.75rem, var(--siyuan-homepage-mobile-safe-area-top, env(safe-area-inset-top)));
        }

        .dialog-title p {
            color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
        }

        .dialog-close {
            width: 44px;
            height: 44px;
            border-radius: 10px;
        }

        .dialog-tabs {
            display: flex;
            overflow-x: auto;
            overflow-y: hidden;
            scrollbar-width: none;
            -ms-overflow-style: none;
            scroll-padding-inline: 0.35rem;
        }

        .dialog-tabs::-webkit-scrollbar {
            display: none;
        }

        .dialog-tabs button {
            flex: 0 0 auto;
            min-width: 5.5rem;
            min-height: 44px;
            padding: 0 0.75rem;
            touch-action: manipulation;
        }

        .dialog-body {
            padding: 0.75rem 0.75rem max(1rem, env(safe-area-inset-bottom));
            scrollbar-gutter: auto;
        }
    }
</style>
