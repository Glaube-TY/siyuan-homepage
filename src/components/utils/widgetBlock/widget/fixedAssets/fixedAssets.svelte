<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy, onMount } from "svelte";
    import { showMessage } from "siyuan";
    import { formatLocalDate } from "@/components/tools/date-utils";
    import { createLocalDayBoundaryWatcher } from "@/utils/runtime/localDayBoundaryWatcher";
    import {
        archiveFixedAsset,
        getAssetCostDays,
        getAssetDailyCost,
        getAssetTotalCost,
        getDaysBetween,
        loadFixedAssets,
        saveFixedAsset,
        FIXED_ASSET_COST_PERIODS,
        normalizeFixedAssetCostPeriod,
        getAssetPeriodCost,
        type FixedAssetCostMode,
        type FixedAssetRecord,
        type FixedAssetsStoreStatus,
    } from "./fixedAssetsData";
    import { openSiyuanEmojiPicker } from "@/homepage/homepageSetting/emojiPicker";
    import { resolveConfiguredDocIcon } from "@/components/tools/docIcon";
    import { subscribeSharedWidgetDataUpdated } from "../sharedLocalStorage/sharedWidgetDataEvents";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import { confirmDialogBoolean, safeConfirmContent } from "@/libs/dialog";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";
    const { t: workspaceMessage } = useI18n();
    const costPeriodSuffix = {
        hour: workspaceMessage("workspaces.money.perHour"),
        day: workspaceMessage("workspaces.money.perDay"),
        week: workspaceMessage("workspaces.money.perWeek"),
        month: workspaceMessage("workspaces.money.perMonth"),
        quarter: workspaceMessage("workspaces.money.perQuarter"),
        year: workspaceMessage("workspaces.money.perYear"),
    };

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    type FixedAssetSortBy = "updated" | "dailyCost" | "totalCost" | "days" | "name";

    type FixedAssetForm = {
        id?: string;
        name: string;
        category: string;
        icon: string;
        purchasePrice: number;
        extraCost: number;
        purchaseDate: string;
        retireDate: string;
        warrantyDate: string;
        expectedDays: number;
        costMode: FixedAssetCostMode;
        note: string;
        createdAt?: string;
        updatedAt?: string;
    };

    let { plugin, contentTypeJson = "{}", placement }: Props = $props();
    const mobile = $derived(placement === "mobile");
    let compactDesktop = $state(false);

    let parsedContent = $derived(parseContent(contentTypeJson));
    let widgetTitle = $derived(parsedContent.data?.fixedAssetsTitle || "固定资产");
    let listLimit = $derived(Math.max(1, Number(parsedContent.data?.fixedAssetsListLimit) || 6));
    let sortBy = $derived(normalizeSortBy(parsedContent.data?.fixedAssetsSortBy));
    let showHourly = $derived(parsedContent.data?.fixedAssetsShowHourly ?? true);
    let showMonthly = $derived(parsedContent.data?.fixedAssetsShowMonthly ?? true);
    let showWeekly = $derived(parsedContent.data?.fixedAssetsShowWeekly ?? false);
    let showQuarterly = $derived(parsedContent.data?.fixedAssetsShowQuarterly ?? false);
    let showYearly = $derived(parsedContent.data?.fixedAssetsShowYearly ?? false);
    let itemCostPeriod = $derived(normalizeFixedAssetCostPeriod(parsedContent.data?.fixedAssetsItemCostPeriod, "day"));

    let advancedEnabled = $state(false);
    let isLoading = $state(true);
    let isSaving = $state(false);
    let assets = $state<FixedAssetRecord[]>([]);
    let status = $state<FixedAssetsStoreStatus>({
        ok: false,
        missingFields: [],
        message: workspaceMessage("workspaces.money.assetLoading"),
    });
    let editorOpen = $state(false);
    let editingAssetId = $state<string | null>(null);
    let form = $state<FixedAssetForm>(createEmptyForm());
    let iconPickerButtonRef = $state<HTMLButtonElement | null>(null);
    let unsubscribeDataUpdated: (() => void) | null = null;
    let destroyed = false;
    let currentDate = $state(new Date());
    let stopDay: (() => void) | null = null;

    let sortedAssets = $derived(sortAssets(assets, sortBy).slice(0, listLimit));
    let totalCost = $derived(assets.reduce((sum, asset) => sum + getAssetTotalCost(asset), 0));
    let totalDailyCost = $derived(assets.reduce((sum, asset) => sum + getAssetDailyCost(asset, currentDate), 0));
    
    let summaryCards = $derived.by(() => {
        type SummaryCard = { label: string; value: string; subtle?: boolean };
        const cards: SummaryCard[] = [];
        
        // 总资产（必显示）
        cards.push({
            label: workspaceMessage("workspaces.money.totalAssets"),
            value: formatCurrency(totalCost),
        });
        
        // 日均成本（必显示）
        cards.push({
            label: workspaceMessage("workspaces.money.daily"),
            value: formatCost(totalDailyCost, workspaceMessage("workspaces.money.perDay")),
        });
        
        // 小时成本
        if (showHourly) {
            const totalHourlyCost = totalDailyCost * FIXED_ASSET_COST_PERIODS.hour.dailyMultiplier;
            cards.push({
                label: workspaceMessage("widget.time.hours"),
                value: formatCost(totalHourlyCost, workspaceMessage("workspaces.money.perHour")),
                subtle: true,
            });
        }
        
        // 周均成本
        if (showWeekly) {
            const totalWeeklyCost = totalDailyCost * FIXED_ASSET_COST_PERIODS.week.dailyMultiplier;
            cards.push({
                label: workspaceMessage("workspaces.money.weekly"),
                value: formatCost(totalWeeklyCost, workspaceMessage("workspaces.money.perWeek")),
                subtle: true,
            });
        }
        
        // 月均成本
        if (showMonthly) {
            const totalMonthlyCost = totalDailyCost * FIXED_ASSET_COST_PERIODS.month.dailyMultiplier;
            cards.push({
                label: workspaceMessage("workspaces.money.monthly"),
                value: formatCost(totalMonthlyCost, workspaceMessage("workspaces.money.perMonth")),
                subtle: true,
            });
        }
        
        // 季均成本
        if (showQuarterly) {
            const totalQuarterlyCost = totalDailyCost * FIXED_ASSET_COST_PERIODS.quarter.dailyMultiplier;
            cards.push({
                label: workspaceMessage("workspaces.money.quarterly"),
                value: formatCost(totalQuarterlyCost, workspaceMessage("workspaces.money.perQuarter")),
                subtle: true,
            });
        }
        
        // 年均成本
        if (showYearly) {
            const totalYearlyCost = totalDailyCost * FIXED_ASSET_COST_PERIODS.year.dailyMultiplier;
            cards.push({
                label: workspaceMessage("workspaces.money.yearly"),
                value: formatCost(totalYearlyCost, workspaceMessage("workspaces.money.perYear")),
                subtle: true,
            });
        }
        
        return cards;
    });

    onMount(() => {
        advancedEnabled = Boolean(plugin?.ADVANCED);
        if (!advancedEnabled) {
            isLoading = false;
            return;
        }

        currentDate = new Date();
        stopDay = createLocalDayBoundaryWatcher(() => { currentDate = new Date(); });
        unsubscribeDataUpdated = subscribeSharedWidgetDataUpdated("fixed-assets", () => {
            void refreshAssets();
        });
        void refreshAssets();
    });

    onDestroy(() => {
        destroyed = true;
        stopDay?.();
        stopDay = null;
        unsubscribeDataUpdated?.();
        unsubscribeDataUpdated = null;
    });

    function parseContent(value: string): any {
        try {
            return JSON.parse(value || "{}");
        } catch (error) {
            console.warn("[fixedAssets] 无法解析组件配置", error);
            return {};
        }
    }

    function normalizeSortBy(value: unknown): FixedAssetSortBy {
        if (
            value === "updated" ||
            value === "dailyCost" ||
            value === "totalCost" ||
            value === "days" ||
            value === "name"
        ) {
            return value;
        }
        return "updated";
    }

    function createEmptyForm(): FixedAssetForm {
        return {
            name: "",
            category: "未分类",
            icon: "▣",
            purchasePrice: 0,
            extraCost: 0,
            purchaseDate: formatLocalDate(new Date()),
            retireDate: "",
            warrantyDate: "",
            expectedDays: 0,
            costMode: "elapsed",
            note: "",
        };
    }

    function createFormFromAsset(asset: FixedAssetRecord): FixedAssetForm {
        return {
            id: asset.id,
            name: asset.name,
            category: asset.category,
            icon: asset.icon,
            purchasePrice: asset.purchasePrice,
            extraCost: asset.extraCost,
            purchaseDate: asset.purchaseDate,
            retireDate: asset.retireDate || "",
            warrantyDate: asset.warrantyDate || "",
            expectedDays: asset.expectedDays || 0,
            costMode: asset.costMode,
            note: asset.note || "",
            createdAt: asset.createdAt,
            updatedAt: asset.updatedAt,
        };
    }

    async function refreshAssets(): Promise<void> {
        if (destroyed) return;
        isLoading = true;
        try {
            const result = await loadFixedAssets();
            if (destroyed) return;
            assets = result.assets;
            status = result.status;
        } catch (error) {
            if (destroyed) return;
            assets = [];
            status = {
                ok: false,
                missingFields: [],
                message: error instanceof Error ? error.message : workspaceMessage("workspaces.money.assetLoadFailed"),
            };
        } finally {
            if (!destroyed) isLoading = false;
        }
    }

    function sortAssets(list: FixedAssetRecord[], sortValue: FixedAssetSortBy): FixedAssetRecord[] {
        const today = formatLocalDate(currentDate);
        const sorted = [...list];

        sorted.sort((a, b) => {
            if (sortValue === "dailyCost") return getAssetDailyCost(b, currentDate) - getAssetDailyCost(a, currentDate);
            if (sortValue === "totalCost") return getAssetTotalCost(b) - getAssetTotalCost(a);
            if (sortValue === "days") {
                return getDaysBetween(b.purchaseDate, today) - getDaysBetween(a.purchaseDate, today);
            }
            if (sortValue === "name") return a.name.localeCompare(b.name, "zh-CN");
            return b.updatedAt.localeCompare(a.updatedAt);
        });

        return sorted;
    }

    function formatCurrency(value: number): string {
        return new Intl.NumberFormat("zh-CN", {
            style: "currency",
            currency: "CNY",
            maximumFractionDigits: value >= 100 ? 0 : 2,
        }).format(Number.isFinite(value) ? value : 0);
    }

    function formatCost(value: number, suffix: string): string {
        return `${formatCurrency(value)}${suffix}`;
    }

    function getOwnedDays(asset: FixedAssetRecord): number {
        return getDaysBetween(asset.purchaseDate, formatLocalDate(currentDate));
    }

    function openCreateEditor(): void {
        editingAssetId = null;
        form = createEmptyForm();
        editorOpen = true;
    }

    function openEditEditor(asset: FixedAssetRecord): void {
        editingAssetId = asset.id;
        form = createFormFromAsset(asset);
        editorOpen = true;
    }

    function closeEditor(): void {
        editorOpen = false;
        editingAssetId = null;
        form = createEmptyForm();
    }

    function getIconResult(value: string): { type: "image" | "text"; value: string } {
        return resolveConfiguredDocIcon(value, "▣");
    }

    function handlePickAssetIcon(): void {
        if (!iconPickerButtonRef) return;
        openSiyuanEmojiPicker(iconPickerButtonRef, (emoji) => {
            form.icon = emoji || "▣";
        });
    }

    function handleFormSubmit(event: SubmitEvent): void {
        event.preventDefault();
        void handleSaveAsset();
    }

    async function handleSaveAsset(): Promise<void> {
        if (isSaving) return;
        if (!form.name.trim()) {
            showMessage(workspaceMessage("workspaces.money.enterAnItemName"));
            return;
        }
        if (!form.purchaseDate) {
            showMessage(workspaceMessage("workspaces.money.chooseThePurchaseDate"));
            return;
        }

        isSaving = true;
        try {
            await saveFixedAsset({
                ...form,
                id: form.id || editingAssetId || undefined,
                purchasePrice: Number(form.purchasePrice) || 0,
                extraCost: Number(form.extraCost) || 0,
                expectedDays: Number(form.expectedDays) || 0,
            }, { expectedUpdatedAt: form.updatedAt });
            showMessage(workspaceMessage("workspaces.money.fixedAssetSaved"));
            closeEditor();
            await refreshAssets();
        } catch (error) {
            showMessage(error instanceof Error ? error.message : workspaceMessage("workspaces.money.couldNotSave"));
            await refreshAssets();
        } finally {
            isSaving = false;
        }
    }

    async function handleDeleteAsset(asset: FixedAssetRecord): Promise<void> {
        const confirmed = await confirmDialogBoolean({
            title: workspaceMessage("workspaces.money.deleteAsset"),
            content: safeConfirmContent(workspaceMessage("workspaces.money.deleteAssetPrompt", { value1: asset.name })),
        });
        if (!confirmed) return;

        try {
            await archiveFixedAsset(asset.id, { expectedUpdatedAt: asset.updatedAt });
            showMessage(workspaceMessage("workspaces.money.assetDeleted"));
            await refreshAssets();
        } catch (error) {
            showMessage(error instanceof Error ? error.message : workspaceMessage("workspaces.habits.couldNotDelete"));
        }
    }
</script>

<div class="fixed-assets-widget" class:mobile data-widget-part="root" use:observeCompactDesktopWidget={(compact) => { compactDesktop = compact; }}>
    {#if !advancedEnabled}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title={workspaceMessage("widget.fixedAssets.title")}
                subtitle={workspaceMessage("workspaces.money.trackAssetsAndCalculateCostOverTime")}
                icon="database"
                features={[
                    workspaceMessage("workspaces.money.trackAndManageFixedAssets"),
                    workspaceMessage("workspaces.money.costOverTimeDayWeekMonthYear"),
                    workspaceMessage("workspaces.money.assetTrackingAndFinancialAnalysis")
                ]}
                highlights={[workspaceMessage("workspaces.money.assetTracking"), workspaceMessage("workspaces.money.costCalculation"), workspaceMessage("workspaces.money.financialAnalysis")]}
                compact
            />
        </div>
    {:else if isLoading}
        <div class="state-text">{workspaceMessage("workspaces.money.loadingFixedAssets")}</div>
    {:else if !status.ok}
        <div class="setup-state">
            <div class="setup-title">{workspaceMessage("workspaces.money.localFixedAssetDataIsUnavailable")}</div>
            <p>{status.message}</p>
            {#if status.missingFields.length > 0}
                <p class="field-hint">{workspaceMessage("workspaces.money.missingFields")}{status.missingFields.join("、")}</p>
            {/if}
            <p class="field-hint">{workspaceMessage("workspaces.money.reloadThePluginAndRetryIfThe")}</p>
        </div>
    {:else}
        <div class="asset-header">
            <WidgetSemanticTitle widgetType="fixedAssets" configuredTitle={widgetTitle} semanticLabel={workspaceMessage("widget.fixedAssets.title")} fallbackIcon="iconWorkspace" />
            <div class="asset-subtitle">{workspaceMessage("workspaces.favorites.total")} {assets.length} {workspaceMessage("workspaces.money.items")}</div>
            {#if compactDesktop && sortedAssets.length > 0}
                <button type="button" class="classic-asset-create" onclick={openCreateEditor}>{workspaceMessage("workspaces.money.addAsset")}</button>
            {/if}
        </div>

        <div class="asset-scroll-area" data-widget-part="body">
            <div class="summary-panel">
                {#each summaryCards as card, index}
                    <div class="summary-item" class:subtle={card.subtle} class:full={summaryCards.length % 2 === 1 && index === summaryCards.length - 1}>
                        <span>{card.label}</span>
                        <strong>{card.value}</strong>
                    </div>
                {/each}
            </div>

            {#if sortedAssets.length === 0}
                <div class="empty-state">
                    <p>{workspaceMessage("workspaces.money.noAssetsYet")}</p>
                    <button onclick={openCreateEditor}>{workspaceMessage("workspaces.money.addYourFirstAsset")}</button>
                </div>
            {:else}
                <div class="asset-list">
                    {#if !compactDesktop}
                        <button class="asset-create-card" onclick={openCreateEditor}>
                            <span>{workspaceMessage("workspaces.money.addAsset")}</span>
                        </button>
                    {/if}
                    {#each sortedAssets as asset (asset.id)}
                        {@const iconResult = getIconResult(asset.icon)}
                        <article class="asset-card">
                            <button class="asset-main" onclick={() => openEditEditor(asset)} title={workspaceMessage("workspaces.money.editAsset")} aria-label={mobile ? workspaceMessage("workspaces.money.editAsset2", { value1: String(asset.name) }) : undefined}>
                                <span class="asset-icon">
                                    {#if iconResult.type === "image"}
                                        <img class="asset-icon__image" src={iconResult.value} alt="" />
                                    {:else}
                                        <span class="asset-icon__text">{iconResult.value}</span>
                                    {/if}
                                </span>
                                <span class="asset-info">
                                    <span class="asset-name">{asset.name}</span>
                                    {#if compactDesktop}
                                        <span class="asset-meta classic-asset-meta">
                                            <time datetime={asset.purchaseDate}>{asset.purchaseDate}</time>
                                            <span>{asset.category}</span>
                                        </span>
                                    {:else}
                                        <span class="asset-meta">
                                            {asset.category} · {formatCurrency(getAssetTotalCost(asset))} · {formatCost(getAssetPeriodCost(asset, itemCostPeriod, currentDate), costPeriodSuffix[itemCostPeriod])}
                                        </span>
                                    {/if}
                                    {#if asset.note?.trim()}
                                        <span class="asset-note" title={asset.note}>{asset.note}</span>
                                    {/if}
                                </span>
                                <span class="asset-days">
                                    {#if compactDesktop}
                                        <strong>{formatCurrency(getAssetTotalCost(asset))}</strong>
                                        <span>{formatCost(getAssetPeriodCost(asset, itemCostPeriod, currentDate), costPeriodSuffix[itemCostPeriod])}</span>
                                        <span>{getOwnedDays(asset)} {workspaceMessage("workspaces.habits.days")}</span>
                                    {:else}
                                        <strong>{getOwnedDays(asset)}</strong>
                                        <span>{workspaceMessage("workspaces.habits.days")}</span>
                                    {/if}
                                    {#if mobile}<span class="asset-edit-label">{workspaceMessage("workspaces.habits.edit")}</span>{/if}
                                </span>
                            </button>
                            <button class="asset-delete" onclick={() => handleDeleteAsset(asset)} title={workspaceMessage("workspaces.money.deleteAsset")} aria-label={mobile || compactDesktop ? workspaceMessage("workspaces.money.deleteAsset2", { value1: String(asset.name) }) : undefined}>{workspaceMessage("common.delete")}</button>
                        </article>
                    {/each}
                </div>
            {/if}
        </div>

        {#if editorOpen}
            {@const formIconResult = getIconResult(form.icon)}
            <div class="asset-editor-backdrop">
                <form class="asset-editor" onsubmit={handleFormSubmit}>
                    <div class="editor-header">
                        <strong>{editingAssetId ? workspaceMessage("workspaces.money.editAsset") : workspaceMessage("workspaces.money.addAsset")}</strong>
                    </div>

                    <label>
                        <span>{workspaceMessage("workspaces.money.itemName")}</span>
                        <input type="text" bind:value={form.name} placeholder={workspaceMessage("workspaces.money.eGLaptop")} />
                    </label>

                    <div class="editor-grid">
                        <label>
                            <span>{workspaceMessage("workspaces.review.category2")}</span>
                            <input type="text" bind:value={form.category} placeholder={workspaceMessage("workspaces.money.eGElectronics")} />
                        </label>
                        <label>
                            <span>{workspaceMessage("workspaces.countdown.icon")}</span>
                            <div class="asset-icon-field">
                                <button
                                    bind:this={iconPickerButtonRef}
                                    type="button"
                                    class="asset-icon-picker"
                                    onclick={handlePickAssetIcon}
                                    title={workspaceMessage("widget.common.chooseIcon")}
                                >
                                    <span class="asset-icon-picker-preview">
                                        {#if formIconResult.type === "image"}
                                            <img class="asset-icon-picker-preview__image" src={formIconResult.value} alt="" />
                                        {:else}
                                            <span class="asset-icon-picker-preview__text">{formIconResult.value}</span>
                                        {/if}
                                    </span>
                                    <span class="asset-icon-picker-text">{workspaceMessage("widget.common.chooseIcon")}</span>
                                </button>
                            </div>
                        </label>
                    </div>

                    <div class="editor-grid">
                        <label>
                            <span>{workspaceMessage("workspaces.money.purchasePrice")}</span>
                            <input type="number" min="0" step="0.01" bind:value={form.purchasePrice} />
                        </label>
                        <label>
                            <span>{workspaceMessage("workspaces.money.additionalCosts")}</span>
                            <input type="number" min="0" step="0.01" bind:value={form.extraCost} />
                        </label>
                    </div>

                    <div class="editor-grid">
                        <label>
                            <span>{workspaceMessage("workspaces.money.purchaseDate")}</span>
                            <input type="date" bind:value={form.purchaseDate} />
                        </label>
                        <label>
                            <span>{workspaceMessage("workspaces.money.retirementDate")}</span>
                            <input type="date" bind:value={form.retireDate} />
                        </label>
                    </div>

                    <div class="editor-grid">
                        <label>
                            <span>{workspaceMessage("workspaces.money.warrantyExpiry")}</span>
                            <input type="date" bind:value={form.warrantyDate} />
                        </label>
                        <label>
                            <span>{workspaceMessage("workspaces.money.expectedDaysOfUse")}</span>
                            <input type="number" min="0" bind:value={form.expectedDays} />
                        </label>
                    </div>

                    <label>
                        <span>{workspaceMessage("workspaces.money.averageCostBasis")}</span>
                        <select bind:value={form.costMode}>
                            <option value="elapsed">{workspaceMessage("workspaces.money.timeOwned")}</option>
                            <option value="expectedLife">{workspaceMessage("workspaces.money.expectedDaysOfUse2")}</option>
                            <option value="retireDate">{workspaceMessage("workspaces.money.purchaseToRetirement")}</option>
                        </select>
                    </label>

                    <label>
                        <span>{workspaceMessage("workspaces.calendar.notes")}</span>
                        <textarea bind:value={form.note} placeholder={workspaceMessage("workspaces.money.repairsAccessoriesOrStore")}></textarea>
                    </label>

                    <div class="editor-preview">
                        <span>{workspaceMessage("workspaces.money.currentDailyCost")}</span>
                        <strong>{formatCost(getAssetTotalCost(form) / Math.max(1, getAssetCostDays({
                            ...form,
                            id: form.id || "preview",
                            createdAt: form.createdAt || "",
                            updatedAt: form.updatedAt || "",
                        }, currentDate)), workspaceMessage("workspaces.money.perDay"))}</strong>
                    </div>

                    <div class="editor-actions">
                        <button type="button" class="ghost" onclick={closeEditor}>{workspaceMessage("common.cancel")}</button>
                        <button type="submit" disabled={isSaving}>{isSaving ? workspaceMessage("workspaces.review.saving") : workspaceMessage("common.save")}</button>
                    </div>
                </form>
            </div>
        {/if}
    {/if}
</div>

<style lang="scss">
    .fixed-assets-widget {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 0;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding: 0.75rem;
        overflow: hidden;
        overscroll-behavior: contain;
        color: var(--b3-theme-on-background);
        background: transparent;
    }

    .content-not-advanced {
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        box-sizing: border-box;
        overflow: hidden;
        padding: 8px;
    }

    .state-text,
    .setup-state,
    .empty-state {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        text-align: center;
        color: var(--b3-theme-on-surface-light);
    }

    .setup-title {
        font-size: 1rem;
        font-weight: 700;
        color: var(--b3-theme-primary);
    }

    .setup-state p,
    .empty-state p {
        margin: 0;
        line-height: 1.6;
    }

    .field-hint {
        font-size: 0.78rem;
    }

    .asset-header {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.1rem;
        padding-inline: 3rem;
        text-align: center;
    }

    .asset-header :global(.hp-widget-title) {
        width: 100%;
        margin: 0 0 0.12rem;
        padding-bottom: 0.3rem;
        border-bottom: 1px solid var(--b3-border-color);
        font-size: 18px;
        font-weight: 600;
        line-height: 1.2;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .asset-subtitle {
        font-size: 0.72rem;
        color: var(--b3-theme-on-surface-light);
    }

    button {
        border: 1px solid var(--b3-border-color);
        background: transparent;
        color: var(--b3-theme-on-background);
        border-radius: 6px;
        cursor: pointer;
        font: inherit;
    }

    button:hover:not(:disabled) {
        border-color: var(--b3-theme-primary);
        color: var(--b3-theme-primary);
    }

    button:disabled {
        cursor: not-allowed;
        opacity: 0.6;
    }

    .empty-state button,
    .editor-actions button[type="submit"] {
        padding: 0.25rem 0.7rem;
        border-color: var(--b3-theme-primary);
        background: var(--b3-theme-primary);
        color: var(--b3-theme-on-primary);
    }

    .summary-panel {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.4rem;
    }

    .asset-scroll-area {
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        overflow-y: auto;
        overflow-x: hidden;
        overscroll-behavior: contain;
        padding-right: 0.15rem;
        padding-bottom: 0.15rem;
    }

    .summary-item {
        min-width: 0;
        padding: 0.5rem;
        border-radius: 8px;
        background: color-mix(in srgb, var(--b3-theme-surface-light) 78%, transparent);
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
    }

    .summary-item span {
        font-size: 0.72rem;
        color: var(--b3-theme-on-surface-light);
    }

    .summary-item strong {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--b3-theme-primary);
    }

    .summary-item.subtle strong {
        font-size: 0.86rem;
        color: var(--b3-theme-on-background);
    }

    .summary-item.full {
        grid-column: 1 / -1;
    }

    .asset-list {
        flex: 0 0 auto;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        overflow: visible;
    }

    .asset-create-card {
        width: 100%;
        padding: 0.45rem 0.6rem;
        border-style: dashed;
        border-color: color-mix(in srgb, var(--b3-theme-primary) 60%, transparent);
        color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 9%, transparent);
        font-weight: 600;
    }

    .asset-card {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 0;
        gap: 0;
        align-items: stretch;
        overflow: hidden;
        transition:
            grid-template-columns 0.22s ease,
            gap 0.22s ease;
    }

    .asset-card:hover,
    .asset-card:focus-within {
        grid-template-columns: minmax(0, 1fr) 3.3rem;
        gap: 0.35rem;
    }

    .asset-main {
        min-width: 0;
        width: 100%;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        align-items: center;
        gap: 0.55rem;
        padding: 0.55rem;
        text-align: left;
        background: color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
    }

    .asset-icon {
        width: 2rem;
        height: 2rem;
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: color-mix(in srgb, var(--b3-theme-background) 64%, transparent);
        color: var(--b3-theme-primary);
        font-weight: 700;
    }

    .asset-icon__image {
        width: 100%;
        height: 100%;
        object-fit: contain;
        border-radius: 6px;
    }

    .asset-icon__text {
        font-size: inherit;
        color: inherit;
    }

    .asset-icon-field {
        display: flex;
        align-items: center;
        justify-content: flex-start;
    }

    .asset-icon-picker {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        min-height: 2.2rem;
        padding: 0.35rem 0.7rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 8px;
        background: color-mix(in srgb, var(--b3-theme-surface) 100%, transparent);
        color: var(--b3-theme-on-background);
        cursor: pointer;
        font: inherit;
    }

    .asset-icon-picker:hover {
        border-color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
    }

    .asset-icon-picker-text {
        font-size: 0.82rem;
        color: var(--b3-theme-on-surface-light);
        white-space: nowrap;
    }

    .asset-icon-picker-preview {
        width: 1.4rem;
        height: 1.4rem;
        flex: 0 0 1.4rem;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
    }

    .asset-icon-picker-preview__image {
        width: 100%;
        height: 100%;
        object-fit: contain;
    }

    .asset-icon-picker-preview__text {
        line-height: 1;
        font-size: 1rem;
    }

    .asset-note {
        display: block;
        margin-top: 0.24rem;
        font-size: 0.72rem;
        color: var(--b3-theme-on-surface-light);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .asset-info {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 0.18rem;
    }

    .asset-name,
    .asset-meta {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .asset-name {
        font-weight: 700;
    }

    .asset-meta {
        font-size: 0.72rem;
        color: var(--b3-theme-on-surface-light);
    }

    .asset-days {
        display: flex;
        align-items: baseline;
        gap: 0.18rem;
        color: var(--b3-theme-primary);
    }

    .asset-days strong {
        font-size: 1.3rem;
    }

    .asset-delete {
        width: 100%;
        min-width: 0;
        padding: 0;
        font-size: 0.72rem;
        color: var(--b3-theme-error);
        background: color-mix(in srgb, var(--b3-theme-background) 42%, transparent);
        opacity: 0;
        overflow: hidden;
        pointer-events: none;
        transform: translateX(100%);
        white-space: nowrap;
        transition:
            opacity 0.18s ease,
            transform 0.22s ease;
    }

    .asset-card:hover .asset-delete,
    .asset-card:focus-within .asset-delete {
        opacity: 1;
        pointer-events: auto;
        transform: translateX(0);
    }

    .asset-editor-backdrop {
        position: absolute;
        inset: 0;
        padding: 0.6rem;
        background: rgba(0, 0, 0, 0.18);
        display: flex;
        align-items: stretch;
        justify-content: center;
        z-index: 5;
    }

    .asset-editor {
        width: min(100%, 520px);
        max-height: 100%;
        overflow: auto;
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
        padding: 0.75rem;
        box-sizing: border-box;
        border: 1px solid var(--b3-border-color);
        border-radius: 8px;
        background: var(--b3-theme-background);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
    }

    .editor-header,
    .editor-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.6rem;
    }

    .editor-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.5rem;
    }

    label {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.78rem;
        color: var(--b3-theme-on-surface-light);
    }

    input,
    select,
    textarea {
        width: 100%;
        min-width: 0;
        box-sizing: border-box;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-surface);
        color: var(--b3-theme-on-background);
        padding: 0.38rem 0.45rem;
        font: inherit;
    }

    textarea {
        min-height: 4.5rem;
        resize: vertical;
    }

    .editor-preview {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.5rem;
        border-radius: 6px;
        background: var(--b3-theme-surface-light);
    }

    .editor-actions {
        justify-content: flex-end;
    }

    .editor-actions button {
        padding: 0.35rem 1rem;
    }

    .editor-actions .ghost {
        background: transparent;
    }

    .fixed-assets-widget.mobile {
        --asset-action-ink: color-mix(in srgb, var(--b3-theme-on-background) 75%, var(--b3-theme-primary));
        --asset-muted-ink: color-mix(in srgb, var(--b3-theme-on-background) 78%, var(--b3-theme-background));

        .asset-create-card,
        .empty-state button,
        .editor-actions button {
            min-height: 44px;
        }

        .asset-create-card {
            border-style: solid;
            border-color: var(--asset-action-ink);
            color: var(--asset-action-ink);
        }

        .summary-item strong,
        .asset-days,
        .asset-edit-label {
            color: var(--asset-action-ink);
        }

        .asset-subtitle,
        .summary-item span,
        .asset-meta,
        .asset-note,
        .asset-icon-picker-text,
        label {
            color: var(--asset-muted-ink);
        }

        .summary-item strong,
        .asset-name,
        .asset-meta,
        .asset-note,
        .asset-days strong,
        .editor-preview strong {
            min-width: 0;
            overflow: visible;
            overflow-wrap: anywhere;
            white-space: normal;
        }

        .asset-card,
        .asset-card:hover,
        .asset-card:focus-within {
            grid-template-columns: minmax(0, 1fr) 44px;
            gap: 5px;
        }

        .asset-main {
            box-sizing: border-box;
            min-height: 44px;
            grid-template-columns: auto minmax(0, 1fr) minmax(0, max-content);
            column-gap: 6px;
            padding: 6px;
        }

        .asset-days {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto;
            max-width: 4.5rem;
        }

        .asset-edit-label {
            grid-column: 1 / -1;
            justify-self: end;
            font-size: .75rem;
        }

        .asset-delete {
            box-sizing: border-box;
            min-width: 44px;
            min-height: 44px;
            opacity: 1;
            pointer-events: auto;
            transform: none;
            color: color-mix(in srgb, var(--b3-theme-on-background) 58%, var(--b3-theme-error));
        }

        .asset-editor {
            min-width: 0;
            overscroll-behavior-y: contain;
            touch-action: pan-y;
        }

        .asset-editor > * {
            flex-shrink: 0;
        }

        .asset-editor input,
        .asset-editor select,
        .asset-editor textarea,
        .asset-icon-picker {
            box-sizing: border-box;
            min-height: 44px;
        }

        .asset-icon-picker {
            min-width: 0;
            max-width: 100%;
            padding-inline: 6px;
        }

        .asset-icon-picker-text {
            white-space: normal;
            overflow-wrap: anywhere;
        }

        .editor-preview {
            gap: 8px;
        }
    }
</style>
