<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { mount, onMount } from "svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    import { showMessage } from "siyuan";
    import { svelteDialog, confirmDialogBoolean, inputDialogSync } from "@/libs/dialog";
    import { openDocs } from "@/components/tools/openDocs";
    import {
        createFloatingDocPopup,
        hideImmediately,
        setMouseOnTrigger,
    } from "@/components/tools/floatingDoc";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import LocalIndexEmptyState from "../common/LocalIndexEmptyState.svelte";
    import { subscribeSharedWidgetDataUpdated } from "../sharedLocalStorage/sharedWidgetDataEvents";
    import { subscribeHomepageBusinessDataUpdated } from "../common/homepageBusinessDataEvents";
    import ReviewDocsDialog from "./reviewDocsDialog.svelte";
    import ReviewDatePickerDialog from "./ReviewDatePickerDialog.svelte";
    import ReviewForgettingCurveDialog from "./ReviewForgettingCurveDialog.svelte";
    import ReviewDocsPopover from "./ReviewDocsPopover.svelte";
    import { desktopReviewStatus, desktopReviewTitle, reviewFilterCount } from "./reviewDocsDesktopPresentation";
    import {
        clearReviewTarget,
        completeReviewOnce,
        filterAndSortReviewItems,
        finishReviewTarget,
        getDefaultManualNextDate,
        getReviewSummary,
        loadAllReviewItemsResult,
        postponeReviewTarget,
        updateReviewTarget,
        type ReviewOperationResult,
    } from "./reviewDocs";
    import { loadReviewLogStats } from "./reviewDocsData";
    import {
        addDaysFromToday,
        diffDays,
        getNextIntervalReviewDate,
        parseIntervalsText,
        shouldUseIntervalSchedule,
        toLocalDateString,
    } from "./reviewDocsSchedule";
    import {
        DEFAULT_REVIEW_DOCS_CONFIG,
        type ReviewDocsConfig,
        type ReviewItem,
        type ReviewPriority,
        type ReviewSortBy,
        type ReviewView,
    } from "./reviewDocsTypes";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const instanceId = $props.id();
    const isMobilePlacement = $derived(placement === "mobile");
    let showMobileFilters = $state(false);
    let mobileItemDetails = $state("");

    let advancedEnabled = $state(false);
    let isLoading = $state(true);
    let actionTargetId = $state("");
    let allItems = $state<ReviewItem[]>([]);
    let logStatusMessage = $state("");
    let todayReviewed = $state<number | null>(null);
    let reviewIndexStatus = $state<"ok" | "empty" | "limited" | "disabled" | "unsupported" | "error">("empty");
    let reviewIndexMessage = $state("");
    let currentView = $state<ReviewView>("due");
    let currentSortBy = $state<ReviewSortBy>("dueAsc");
    let selectedCategory = $state("");
    let selectedPriority = $state<ReviewPriority | "all">("all");
    let searchText = $state("");
    let floatDocTimeout: number | null = $state(null);
    let mouseLeaveTimeout: number | null = $state(null);
    type DesktopReviewPanel = { kind: "filters" } | { kind: "actions" | "postpone"; item: ReviewItem };
    type ActiveDesktopPanel = DesktopReviewPanel & { anchor: HTMLButtonElement; owner: DesktopReviewPanel["kind"]; focusLast: boolean };
    const desktopPanelId = `${instanceId}-review-panel`;
    let desktopPanel = $state.raw<ActiveDesktopPanel | null>(null);
    let desktopFilterButton = $state<HTMLButtonElement>();
    // 组件销毁后丢弃异步 SQL 结果，避免更新已卸载状态
    let isDestroyed = false;
    let unsubscribeDataUpdated: (() => void) | null = null;
    let unsubscribeBusinessUpdated: (() => void) | null = null;

    onMount(() => {
        isDestroyed = false;
        advancedEnabled = Boolean(plugin?.ADVANCED);
        currentView = config.reviewDocsDefaultView;
        currentSortBy = config.reviewDocsSortBy;

        if (!advancedEnabled) {
            isLoading = false;
            return undefined;
        }

        void initialize();
        unsubscribeDataUpdated = subscribeSharedWidgetDataUpdated("review-docs", () => void refreshAll());
        unsubscribeBusinessUpdated = subscribeHomepageBusinessDataUpdated("homepage_review", () => void refreshAll());

        return () => {
            isDestroyed = true;
            unsubscribeDataUpdated?.();
            unsubscribeDataUpdated = null;
            unsubscribeBusinessUpdated?.();
            unsubscribeBusinessUpdated = null;
            clearFloatDocTimeouts();
        };
    });

    async function initialize() {
        await refreshAll();
    }

    function parseContent(value: string): any {
        try {
            return JSON.parse(value || "{}");
        } catch {
            return {};
        }
    }

    function normalizeConfig(data: Record<string, any>): ReviewDocsConfig {
        return {
            ...DEFAULT_REVIEW_DOCS_CONFIG,
            ...data,
            reviewDocsLimit: Math.max(1, Number(data.reviewDocsLimit) || DEFAULT_REVIEW_DOCS_CONFIG.reviewDocsLimit),
            reviewDocsFutureDays: Math.max(1, Number(data.reviewDocsFutureDays) || DEFAULT_REVIEW_DOCS_CONFIG.reviewDocsFutureDays),
            reviewDocsFloatDocShowTime: Number(data.reviewDocsFloatDocShowTime) || DEFAULT_REVIEW_DOCS_CONFIG.reviewDocsFloatDocShowTime,
        };
    }

    async function refreshAll(readOnly = false) {
        if (!advancedEnabled || isDestroyed) return;
        let indexRead = false;
        try {
            const result = await loadAllReviewItemsResult(plugin, reviewDocsSelectedNotebookIds, readOnly);
            if (isDestroyed) return;
            allItems = result.items;
            reviewIndexStatus = result.status;
            reviewIndexMessage = result.message || "";
            indexRead = true;
            if (readOnly) return;
            const stats = await loadReviewLogStats();
            if (isDestroyed) return;
            todayReviewed = stats.todayReviewed;
            logStatusMessage = stats.statusMessage;
        } catch (error) {
            if (isDestroyed) return;
            const message = error instanceof Error ? error.message : workspaceMessage("workspaces.review.loadFailed");
            if (!indexRead) {
                reviewIndexStatus = "error";
                reviewIndexMessage = message;
            }
            if (!readOnly) showMessage(message, 4000);
        } finally {
            if (!isDestroyed) {
                isLoading = false;
            }
        }
    }

    function clearFloatDocTimeouts() {
        if (floatDocTimeout) {
            clearTimeout(floatDocTimeout);
            floatDocTimeout = null;
        }
        if (mouseLeaveTimeout) {
            clearTimeout(mouseLeaveTimeout);
            mouseLeaveTimeout = null;
        }
    }

    function previewReviewItem(item: ReviewItem, event: MouseEvent): void {
        if (!config.reviewDocsShowFloatDoc || plugin.isMobile) return;
        clearFloatDocTimeouts();
        floatDocTimeout = window.setTimeout(() => {
            createFloatingDocPopup({ ...item, content: item.title }, event, plugin);
            floatDocTimeout = null;
        }, config.reviewDocsFloatDocShowTime * 1000);
    }

    function leaveReviewPreview(): void {
        if (!config.reviewDocsShowFloatDoc || plugin.isMobile) return;
        clearFloatDocTimeouts();
        mouseLeaveTimeout = window.setTimeout(() => {
            setMouseOnTrigger(false);
            mouseLeaveTimeout = null;
        }, 150);
    }

    const parsedContent = $derived(parseContent(contentTypeJson));
    const config = $derived(normalizeConfig(parsedContent.data || {}));
    const reviewDocsSelectedNotebookIds = $derived<string[]>(
        (parsedContent.data?.reviewDocsSelectedNotebookIds ?? []).map((item: { value?: string }) => item.value).filter(Boolean)
    );
    const summary = $derived(getReviewSummary(allItems, config.reviewDocsFutureDays));
    const categories = $derived(
        Object.keys(summary.categories).sort((a, b) => a.localeCompare(b, "zh-CN"))
    );
    const visibleItems = $derived(filterAndSortReviewItems(allItems, {
        view: currentView,
        sortBy: currentSortBy,
        showDocs: config.reviewDocsShowDocs,
        showBlocks: config.reviewDocsShowBlocks,
        showFuture: config.reviewDocsShowFuture,
        futureDays: config.reviewDocsFutureDays,
        category: selectedCategory,
        priority: selectedPriority,
        search: searchText,
        limit: config.reviewDocsLimit,
    }));

    const desktopFilterCount = $derived(reviewFilterCount(selectedCategory, selectedPriority, currentSortBy, config.reviewDocsSortBy));
    const desktopMetrics = $derived([
        { label: workspaceMessage("workspaces.habits.today"), value: summary.today },
        { label: workspaceMessage("widget.tasks.overdue"), value: summary.overdue, overdue: summary.overdue > 0 },
        { label: workspaceMessage("workspaces.review.nextDays", { value1: String(config.reviewDocsFutureDays) }), value: summary.future },
        { label: workspaceMessage("workspaces.review.reviewedToday"), value: todayReviewed ?? "--" },
        { label: workspaceMessage("workspaces.review.total"), value: summary.total },
    ]);

    function closeDesktopPanel(panel = desktopPanel): void {
        if (!panel || desktopPanel !== panel) return;
        desktopPanel = null;
        const focusTarget = panel.anchor.isConnected && panel.anchor.getClientRects().length ? panel.anchor : desktopFilterButton;
        focusTarget?.focus({ preventScroll: true });
    }

    function toggleDesktopPanel(anchor: HTMLButtonElement, panel: DesktopReviewPanel, focusLast = false): void {
        if (desktopPanel?.anchor === anchor && desktopPanel.kind === panel.kind) {
            closeDesktopPanel();
            return;
        }
        clearFloatDocTimeouts();
        if (config.reviewDocsShowFloatDoc) hideImmediately();
        const owner = desktopPanel?.anchor === anchor ? desktopPanel.owner : panel.kind;
        desktopPanel = { ...panel, anchor, owner, focusLast };
    }

    function openDesktopMenuOnArrow(event: KeyboardEvent & { currentTarget: HTMLButtonElement }, panel: DesktopReviewPanel): void {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        event.stopPropagation();
        toggleDesktopPanel(event.currentTarget, panel, event.key === "ArrowUp");
    }

    async function runDesktopMenuAction(action: (item: ReviewItem) => void | Promise<void>): Promise<void> {
        const panel = desktopPanel;
        if (!panel || panel.kind === "filters") return;
        const { anchor, item } = panel;
        closeDesktopPanel(panel);
        await action(item);
        if (!anchor.isConnected && document.activeElement === document.body) {
            desktopFilterButton?.focus({ preventScroll: true });
        }
    }

    function resetDesktopFilters(): void {
        selectedCategory = "";
        selectedPriority = "all";
        currentSortBy = config.reviewDocsSortBy;
        closeDesktopPanel();
    }

    function openReviewItem(item: ReviewItem) {
        if (config.reviewDocsShowFloatDoc && !plugin.isMobile) {
            hideImmediately();
        }
        if (item.type === "doc") {
            openDocs(plugin, item.id, 0);
        } else {
            // 块项目：优先定位到具体块，失败则回退到所属文档
            try {
                openDocs(plugin, item.id, 1);
            } catch {
                openDocs(plugin, item.rootId, 0);
            }
        }
    }

    function showOperationResult(result: ReviewOperationResult) {
        showMessage(
            result.logWarning ? workspaceMessage("workspaces.review.theReviewIsCompleteButTheActivity", { value1: String(result.message), value2: String(result.logWarning) }) : result.message,
            4000
        );
    }

    async function runItemAction(item: ReviewItem, action: () => Promise<ReviewOperationResult>) {
        actionTargetId = item.id;
        try {
            const result = await action();
            showOperationResult(result);
            await refreshAll();
        } catch (error) {
            showMessage(error instanceof Error ? error.message : workspaceMessage("workspaces.review.actionFailed"), 4000);
        } finally {
            actionTargetId = "";
        }
    }

    function askNextDate(defaultDate = getDefaultManualNextDate(), dialogTitle = workspaceMessage("workspaces.review.chooseNextReviewDate")): Promise<string | null> {
        return new Promise<string | null>((resolve) => {
            let settled = false;
            const settle = (value: string | null) => {
                if (settled) return;
                settled = true;
                resolve(value);
            };
            const dialog = svelteDialog({
                title: dialogTitle,
                width: "min(520px, calc(100vw - 32px))",
                constructor: (containerEl: HTMLElement) => {
                    return mount(ReviewDatePickerDialog as any, {
                        target: containerEl,
                        props: {
                            defaultDate,
                            title: dialogTitle,
                            onConfirm: (date: string) => {
                                settle(date);
                                dialog.close();
                            },
                            onCancel: () => {
                                settle(null);
                                dialog.close();
                            },
                        },
                    });
                },
                callback: () => settle(null),
            });
        });
    }

    async function handleComplete(item: ReviewItem) {
        if (shouldUseIntervalSchedule(item.attrs)) {
            const next = getNextIntervalReviewDate(item.attrs);
            if (next.hasNext) {
                await runItemAction(item, () => completeReviewOnce({
                    targetId: item.id,
                    targetType: item.type,
                }));
                return;
            }

            const shouldFinish = await confirmDialogBoolean({
                title: workspaceMessage("workspaces.review.allReviewIntervalsAreComplete"),
                content: workspaceMessage("workspaces.review.finishIntervals"),
                width: "440px",
            });
            if (shouldFinish) {
                await handleFinish(item);
                return;
            }

            const manualDate = await askNextDate();
            if (!manualDate) return;
            await runItemAction(item, () => completeReviewOnce({
                targetId: item.id,
                targetType: item.type,
                manualNextDate: manualDate,
                switchToManual: true,
            }));
            return;
        }

        const manualDate = await askNextDate();
        if (!manualDate) return;
        await runItemAction(item, () => completeReviewOnce({
            targetId: item.id,
            targetType: item.type,
            manualNextDate: manualDate,
        }));
    }

    async function handleFinish(item: ReviewItem) {
        await runItemAction(item, () => finishReviewTarget({
            targetId: item.id,
            targetType: item.type,
        }));
    }

    async function handleSelectNext(item: ReviewItem) {
        const manualDate = await askNextDate(item.attrs.nextDate || getDefaultManualNextDate());
        if (!manualDate) return;
        let intervals: number[] = [];
        try {
            intervals = item.attrs.plan === "manual" ? [] : parseIntervalsText(item.attrs.intervals.join(","));
        } catch {
            intervals = item.attrs.intervals;
        }

        await runItemAction(item, () => updateReviewTarget({
            targetId: item.id,
            targetType: item.type,
            input: {
                nextDate: manualDate,
                note: item.attrs.note,
                category: item.attrs.category,
                priority: item.attrs.priority || "medium",
                plan: item.attrs.plan || "manual",
                intervals,
            },
        }));
    }

    async function handleClear(item: ReviewItem) {
        const confirmed = await confirmDialogBoolean({
            title: workspaceMessage("workspaces.review.deleteReviewPlan"),
            content: workspaceMessage("workspaces.review.deletePlanPrompt"),
            width: "420px",
        });
        if (!confirmed) return;

        await runItemAction(item, () => clearReviewTarget({
            targetId: item.id,
            targetType: item.type,
        }));
    }

    async function handlePostponeSelect(item: ReviewItem, event: Event) {
        const select = event.currentTarget as HTMLSelectElement;
        const value = select.value;
        select.value = "";
        if (!value) return;
        await postponeReviewItem(item, value);
    }

    async function postponeReviewItem(item: ReviewItem, value: string) {
        let nextDate = "";
        if (value === "tomorrow") nextDate = addDaysFromToday(1);
        if (value === "three") nextDate = addDaysFromToday(3);
        if (value === "week") nextDate = addDaysFromToday(7);
        if (value === "custom") {
            const customDate = await askNextDate(item.attrs.nextDate || getDefaultManualNextDate());
            if (!customDate) return;
            nextDate = customDate;
        }
        if (!nextDate) return;

        await runItemAction(item, () => postponeReviewTarget({
            targetId: item.id,
            targetType: item.type,
            nextDate,
        }));
    }

    function openEditDialog(item: ReviewItem) {
        const dialog = svelteDialog({
            title: workspaceMessage("workspaces.review.editReviewPlan"),
            width: "min(860px, calc(100vw - 32px))",
            constructor: (containerEl: HTMLElement) => {
                return mount(ReviewDocsDialog as any, {
                    target: containerEl,
                    props: {
                        plugin,
                        targetId: item.id,
                        targetType: item.type,
                        mode: "edit",
                        defaultIntervalsText: config.reviewDocsDefaultIntervals,
                        close: () => dialog.close(),
                        onSaved: () => void refreshAll(),
                    },
                });
            },
        });
    }

    function openForgettingCurveDialog(item: ReviewItem) {
        svelteDialog({
            title: workspaceMessage("workspaces.review.forgettingCurve"),
            width: "min(960px, calc(100vw - 32px))",
            constructor: (containerEl: HTMLElement) => {
                return mount(ReviewForgettingCurveDialog as any, {
                    target: containerEl,
                    props: {
                        item,
                    },
                });
            },
        });
    }

    async function handleInlineNoteEdit(item: ReviewItem) {
        const nextNote = await inputDialogSync({
            title: workspaceMessage("workspaces.review.editReviewNotes"),
            placeholder: workspaceMessage("workspaces.calendar.notes"),
            defaultText: item.attrs.note,
            width: "460px",
        });
        if (nextNote === null) return;

        let intervals: number[] = [];
        try {
            intervals = item.attrs.plan === "manual" ? [] : parseIntervalsText(item.attrs.intervals.join(","));
        } catch {
            intervals = item.attrs.intervals;
        }

        await runItemAction(item, () => updateReviewTarget({
            targetId: item.id,
            targetType: item.type,
            input: {
                nextDate: item.attrs.nextDate,
                note: nextNote,
                category: item.attrs.category,
                priority: item.attrs.priority || "medium",
                plan: item.attrs.plan || "manual",
                intervals,
            },
        }));
    }

    function statusLabel(item: ReviewItem): string {
        if (item.dueStatus === "today") return workspaceMessage("workspaces.review.dueToday");
        if (item.dueStatus === "overdue") return workspaceMessage("workspaces.review.overdueDays", { value1: item.overdueDays });
        return workspaceMessage("workspaces.review.futureReview");
    }

    function priorityLabel(priority: ReviewPriority): string {
        if (priority === "high") return workspaceMessage("workspaces.review.high");
        if (priority === "medium") return workspaceMessage("workspaces.review.medium");
        if (priority === "low") return workspaceMessage("workspaces.review.low");
        return workspaceMessage("workspaces.review.unset");
    }

    function planLabel(plan: string): string {
        if (plan === "ebbinghaus") return workspaceMessage("workspaces.review.ebbinghaus");
        if (plan === "custom") return workspaceMessage("workspaces.review.custom");
        return workspaceMessage("workspaces.review.manual");
    }
</script>

{#snippet viewOptions()}
    <option value="due">{workspaceMessage("workspaces.review.due")}</option>
    <option value="today">{workspaceMessage("workspaces.habits.today")}</option>
    <option value="overdue">{workspaceMessage("widget.tasks.overdue")}</option>
    <option value="future">{workspaceMessage("workspaces.review.upcoming")}</option>
    <option value="all">{workspaceMessage("mobile.all")}</option>
{/snippet}

{#snippet categoryOptions()}
    <option value="">{workspaceMessage("workspaces.review.allCategories")}</option>
    {#each categories as category}
        <option value={category}>{category}</option>
    {/each}
{/snippet}

{#snippet priorityOptions()}
    <option value="all">{workspaceMessage("workspaces.review.allPriorities")}</option>
    <option value="high">{workspaceMessage("settings.high")}</option>
    <option value="medium">{workspaceMessage("settings.medium")}</option>
    <option value="low">{workspaceMessage("settings.low")}</option>
{/snippet}

{#snippet sortOptions()}
    <option value="dueAsc">{workspaceMessage("workspaces.review.dueFirst")}</option>
    <option value="priorityDesc">{workspaceMessage("widget.tasks.priority")}</option>
    <option value="updatedDesc">{workspaceMessage("widget.docs.updated3")}</option>
    <option value="createdDesc">{workspaceMessage("workspaces.review.marked")}</option>
    <option value="reviewCountAsc">{workspaceMessage("workspaces.review.fewestReviews")}</option>
{/snippet}

{#snippet desktopMenuItem(label: string, action: (item: ReviewItem) => void | Promise<void>, disabled = false, danger = false)}
    <button class:review-desktop-delete={danger} type="button" role="menuitem" tabindex="-1" {disabled}
        onclick={() => void runDesktopMenuAction(action)}>{label}</button>
{/snippet}

<div class="review-docs-widget" class:mobile-review={isMobilePlacement} data-widget-part="root">
    {#if !advancedEnabled}
        <AdvancedFeatureLock
            title={workspaceMessage("widget.reviewDocs.title")}
            subtitle={workspaceMessage("workspaces.review.setReviewDatesForDocumentsAndBlocks")}
            icon="review"
            features={[workspaceMessage("workspaces.review.documentAndBlockReviewPlans"), workspaceMessage("workspaces.review.dueReminders"), workspaceMessage("workspaces.review.activityLog")]}
            highlights={[workspaceMessage("workspaces.review.reviewPlan")]}
            compact
        />
    {:else if reviewIndexStatus === "disabled"}
        <LocalIndexEmptyState title={workspaceMessage("workspaces.review.theReviewIndexHasNotBeenBuilt")} state="unindexed" {plugin} indexFocusKey="index-review" />
    {:else}
        <div class="review-docs-header" class:mobile-titlebar={isMobilePlacement}>
            <WidgetSemanticTitle
                widgetType="reviewDocs"
                configuredTitle={config.reviewDocsTitle}
                semanticLabel={workspaceMessage("widget.reviewDocs.title")}
                fallbackIcon="iconFile"
                compact={isMobilePlacement}
                summary={isMobilePlacement ? workspaceMessage("workspaces.review.dueCount", { value1: summary.today + summary.overdue }) : undefined}
            />
            {#if isMobilePlacement}
                <button class="review-filter-toggle" type="button" aria-label={workspaceMessage("workspaces.review.filtersAndSorting")} title={workspaceMessage("workspaces.review.filtersAndSorting")}
                    aria-expanded={showMobileFilters} onclick={() => (showMobileFilters = !showMobileFilters)}>
                    <SiyuanIcon name="settings" size={16} />
                </button>
            {/if}
        </div>

        <div class="review-docs-body" data-widget-part="body">
        {#if config.reviewDocsShowStats}
            {#if isMobilePlacement}
            <div class="stats-grid">
                <div class="stat-card">
                    <span>{workspaceMessage("workspaces.habits.today")}</span>
                    <strong>{summary.today}</strong>
                </div>
                <div class="stat-card danger">
                    <span>{workspaceMessage("widget.tasks.overdue")}</span>
                    <strong>{summary.overdue}</strong>
                </div>
                <div class="stat-card">
                    <span>{workspaceMessage("workspaces.review.upcoming")} {config.reviewDocsFutureDays} {workspaceMessage("workspaces.habits.days")}</span>
                    <strong>{summary.future}</strong>
                </div>
                <div class="stat-card">
                    <span>{workspaceMessage("workspaces.review.reviewedToday")}</span>
                    <strong>{todayReviewed === null ? "--" : todayReviewed}</strong>
                </div>
                <div class="stat-card">
                    <span>{workspaceMessage("workspaces.review.total")}</span>
                    <strong>{summary.total}</strong>
                </div>
            </div>
            {:else}
                <dl class="review-desktop-stats" aria-label={workspaceMessage("workspaces.review.reviewStatistics")}>
                    {#each desktopMetrics as metric (metric.label)}
                        <div class="review-desktop-metric" class:is-overdue={metric.overdue}>
                            <dt>{metric.label}</dt>
                            <dd>{metric.value}</dd>
                        </div>
                    {/each}
                </dl>
            {/if}
            {#if logStatusMessage}
                <div class="status-hint">{logStatusMessage}</div>
            {/if}
        {/if}

        {#if !isMobilePlacement}
            <div class="review-desktop-toolbar" data-widget-part="actions">
                <select bind:value={currentView} aria-label={workspaceMessage("workspaces.review.reviewView")}>
                    {@render viewOptions()}
                </select>
                <input type="search" bind:value={searchText} placeholder={workspaceMessage("workspaces.review.searchTitlePathOrNotes")} aria-label={workspaceMessage("workspaces.review.searchTitlePathOrNotes")} />
                <button
                    class="review-desktop-filter"
                    class:has-active-filters={desktopFilterCount > 0}
                    type="button"
                    bind:this={desktopFilterButton}
                    aria-haspopup="dialog"
                    aria-controls={desktopPanel?.anchor === desktopFilterButton ? desktopPanelId : undefined}
                    aria-expanded={desktopPanel?.kind === "filters"}
                    onclick={(event) => toggleDesktopPanel(event.currentTarget, { kind: "filters" })}
                >
                    {workspaceMessage("workspaces.review.filters")}{#if desktopFilterCount > 0} · {desktopFilterCount}{/if}
                </button>
            </div>
        {:else if showMobileFilters}
        <div class="toolbar" data-widget-part="actions">
            <select bind:value={currentView} aria-label={workspaceMessage("workspaces.review.reviewView")}>
                {@render viewOptions()}
            </select>

            <select bind:value={selectedCategory} aria-label={workspaceMessage("workspaces.review.filterByCategory")}>
                {@render categoryOptions()}
            </select>

            <select bind:value={selectedPriority} aria-label={workspaceMessage("workspaces.review.filterByPriority")}>
                {@render priorityOptions()}
            </select>

            <select bind:value={currentSortBy} aria-label={workspaceMessage("workspaces.review.sort")}>
                {@render sortOptions()}
            </select>

            <input type="search" bind:value={searchText} placeholder={workspaceMessage("workspaces.review.searchTitlePathOrNotes")} />
        </div>
        {/if}

        <div class="review-list" class:review-desktop-list={!isMobilePlacement} data-widget-part="list" aria-busy={isLoading}>
            {#if isLoading}
                <div class="empty-state">{workspaceMessage("workspaces.review.loadingReviewPlans")}</div>
            {:else if visibleItems.length === 0}
                {#if reviewIndexStatus === "error" || reviewIndexStatus === "unsupported"}
                    <LocalIndexEmptyState title={workspaceMessage("workspaces.review.theReviewIndexIsTemporarilyUnavailable")} message={reviewIndexMessage} state="error"
                        {plugin} indexFocusKey="index-review" onRetry={() => refreshAll(true)} />
                {:else if allItems.length}
                    <LocalIndexEmptyState title={workspaceMessage("workspaces.review.noPlansMatchTheFilters")} {plugin} indexFocusKey="index-review"
                        actionLabel={workspaceMessage("workspaces.review.viewAll")} onAction={() => {
                            currentView = "all";
                            selectedCategory = "";
                            selectedPriority = "all";
                            searchText = "";
                        }} />
                {:else}
                    <LocalIndexEmptyState title={workspaceMessage("workspaces.review.noReviewPlans")}
                        message={reviewIndexStatus === "limited" ? reviewIndexMessage : workspaceMessage("workspaces.review.addAReviewPlanFromTheDocument")}
                        {plugin} indexFocusKey="index-review" />
                {/if}
            {:else if isMobilePlacement}
                {#each visibleItems as item}
                    <article
                        class={`review-card status-${item.dueStatus}`}
                    >
                        <div class="card-main">
                            <button
                                type="button"
                                class="title-button"
                                onclick={() => openReviewItem(item)}
                                onmouseenter={(event) => previewReviewItem(item, event)}
                                onmouseleave={leaveReviewPreview}
                            >
                                <span class="type-icon">{item.type === "doc" ? "📄" : "▣"}</span>
                                <span class="mobile-review-heading">
                                    <span class="title-text">{item.title}</span>
                                    <span class="mobile-review-status" class:overdue={item.dueStatus === "overdue"}>{statusLabel(item)}</span>
                                </span>
                            </button>
                            <button class="review-item-toggle" type="button"
                                aria-label={mobileItemDetails === item.id ? workspaceMessage("workspaces.review.hideReviewActions") : workspaceMessage("workspaces.review.showReviewActions")}
                                aria-expanded={mobileItemDetails === item.id}
                                onclick={() => (mobileItemDetails = mobileItemDetails === item.id ? "" : item.id)}>
                                <SiyuanIcon name="more" size={17} />
                            </button>
                            {#if mobileItemDetails === item.id && config.reviewDocsShowPath && (item.hpath || item.path)}
                                <div class="path-text">{item.hpath || item.path}</div>
                            {/if}
                        </div>

                        {#if mobileItemDetails === item.id}
                        <div class="meta-row">
                            <span class="date-pill">{item.attrs.nextDate}</span>
                            <span class={`status-pill ${item.dueStatus}`}>{statusLabel(item)}</span>
                            <span>{workspaceMessage("workspaces.review.category")}{item.attrs.category || workspaceMessage("workspaces.countdown.uncategorized")}</span>
                            <span>{workspaceMessage("workspaces.review.priority")}{priorityLabel(item.attrs.priority)}</span>
                            <span>{workspaceMessage("workspaces.review.reviews")}{item.attrs.reviewCount}</span>
                            <span>{workspaceMessage("workspaces.review.plan")}{planLabel(item.attrs.plan)}</span>
                        </div>

                        {#if config.reviewDocsShowNote && item.attrs.note}
                            <div class="note-row">{item.attrs.note}</div>
                        {/if}

                        <div class="action-row">
                            <button type="button" onclick={() => openReviewItem(item)}>{workspaceMessage("settings.open")}</button>
                            <button
                                type="button"
                                disabled={actionTargetId === item.id}
                                onclick={() => void handleComplete(item)}
                            >
                                {workspaceMessage("workspaces.review.completeReview")}
                            </button>
                            {#if item.attrs.plan === "ebbinghaus"}
                                <button
                                    type="button"
                                    class="curve-button"
                                    onclick={() => openForgettingCurveDialog(item)}
                                >
                                    {workspaceMessage("workspaces.review.forgettingCurve")}
                                </button>
                            {/if}
                            <button
                                type="button"
                                disabled={actionTargetId === item.id}
                                onclick={() => void handleFinish(item)}
                            >
                                {workspaceMessage("workspaces.review.endReviewPlan")}
                            </button>
                            <select
                                class="postpone-select"
                                disabled={actionTargetId === item.id}
                                onchange={(event) => void handlePostponeSelect(item, event)}
                            >
                                <option value="">{workspaceMessage("workspaces.review.postpone")}</option>
                                <option value="tomorrow">{workspaceMessage("workspaces.review.tomorrow")}</option>
                                <option value="three">{workspaceMessage("workspaces.review.inThreeDays")}</option>
                                <option value="week">{workspaceMessage("workspaces.review.inOneWeek")}</option>
                                <option value="custom">{workspaceMessage("workspaces.review.customDate")}</option>
                            </select>
                            <button
                                type="button"
                                disabled={actionTargetId === item.id}
                                onclick={() => void handleSelectNext(item)}
                            >
                                {workspaceMessage("workspaces.review.setNextReview")}
                            </button>
                            <button type="button" onclick={() => openEditDialog(item)}>{workspaceMessage("workspaces.habits.edit")}</button>
                            <button type="button" onclick={() => void handleInlineNoteEdit(item)}>{workspaceMessage("workspaces.calendar.notes")}</button>
                            <button
                                type="button"
                                disabled={actionTargetId === item.id}
                                onclick={() => void handleClear(item)}
                            >
                                {workspaceMessage("workspaces.review.deletePlan")}
                            </button>
                        </div>
                        {/if}
                    </article>
                {/each}
            {:else}
                {#each visibleItems as item (item.id)}
                    {@const titleTooltip = desktopReviewTitle(item, config.reviewDocsShowPath)}
                    {@const status = desktopReviewStatus(item, item.dueStatus === "future" ? diffDays(item.attrs.nextDate, toLocalDateString()) : 0, workspaceMessage)}
                    {@const busy = actionTargetId === item.id}
                    {@const postponeOpen = desktopPanel?.kind === "postpone" && desktopPanel.owner === "postpone" && desktopPanel.item.id === item.id}
                    {@const actionsOpen = !!desktopPanel && desktopPanel.kind !== "filters" && desktopPanel.owner === "actions" && desktopPanel.item.id === item.id}
                    {@const metadata = [
                        item.attrs.nextDate,
                        item.attrs.category || workspaceMessage("workspaces.review.uncategorized"),
                        item.attrs.priority ? workspaceMessage("workspaces.review.priorityValue", { value1: priorityLabel(item.attrs.priority) }) : workspaceMessage("workspaces.review.noPriority"),
                        workspaceMessage("workspaces.review.reviewCount", { value1: item.attrs.reviewCount }),
                        planLabel(item.attrs.plan),
                    ].join(" · ")}
                    <article class="review-desktop-card" data-widget-part="item" data-review-id={item.id} data-review-status={item.dueStatus}>
                        <div class="review-desktop-card-main">
                            <button
                                class="title-button review-desktop-title"
                                type="button"
                                onclick={() => openReviewItem(item)}
                                onmouseenter={(event) => previewReviewItem(item, event)}
                                onmouseleave={leaveReviewPreview}
                            >
                                <SiyuanIcon name={item.type === "doc" ? "iconFile" : "iconParagraph"} size={14} />
                                <span class="title-text" title={titleTooltip}>{item.title}</span>
                            </button>
                            <span class="review-desktop-status" title={[status.label, status.detail].filter(Boolean).join(" ")}>
                                {status.label}{#if status.detail}<span class="review-desktop-status-detail">{status.detail}</span>{/if}
                            </span>
                            <button class="review-desktop-complete" type="button" disabled={busy} title={workspaceMessage("workspaces.review.completeReview")} aria-label={workspaceMessage("workspaces.review.completeReview")}
                                onclick={() => void handleComplete(item)}>
                                <span class="review-desktop-complete-short">{workspaceMessage("workspaces.review.completeShort")}</span><span class="review-desktop-complete-detail">{workspaceMessage("workspaces.review.completeReview")}</span>
                            </button>
                            <button
                                class="review-desktop-postpone"
                                type="button"
                                aria-haspopup="menu"
                                aria-expanded={postponeOpen}
                                aria-controls={postponeOpen ? desktopPanelId : undefined}
                                disabled={busy}
                                onclick={(event) => toggleDesktopPanel(event.currentTarget, { kind: "postpone", item })}
                                onkeydown={(event) => openDesktopMenuOnArrow(event, { kind: "postpone", item })}
                            >{workspaceMessage("workspaces.review.postpone")}</button>
                            <button
                                class="review-desktop-more"
                                type="button"
                                title={workspaceMessage("workspaces.review.moreActions")}
                                aria-label={workspaceMessage("workspaces.review.moreActionsFor", { value1: String(item.title) })}
                                aria-haspopup="menu"
                                aria-expanded={actionsOpen}
                                aria-controls={actionsOpen ? desktopPanelId : undefined}
                                onclick={(event) => toggleDesktopPanel(event.currentTarget, { kind: "actions", item })}
                                onkeydown={(event) => openDesktopMenuOnArrow(event, { kind: "actions", item })}
                            ><SiyuanIcon name="more" size={16} /></button>
                        </div>
                        <div class="review-desktop-meta" title={metadata}>{metadata}</div>
                        {#if config.reviewDocsShowNote && item.attrs.note.trim()}
                            <div class="review-desktop-note" title={item.attrs.note}>{item.attrs.note}</div>
                        {/if}
                    </article>
                {/each}
            {/if}
        </div>
        {#if !isMobilePlacement && desktopPanel}
            {@const panel = desktopPanel}
            {#key panel}
                <ReviewDocsPopover
                    id={desktopPanelId}
                    kind={panel.kind}
                    anchor={panel.anchor}
                    focusLast={panel.focusLast}
                    label={panel.kind === "filters" ? workspaceMessage("workspaces.review.filterReviewPlans") : panel.kind === "postpone" ? workspaceMessage("workspaces.review.postponeReview") : workspaceMessage("workspaces.review.moreReviewActions")}
                    onDismiss={() => closeDesktopPanel(panel)}
                >
                    {#if panel.kind === "filters"}
                        <label>{workspaceMessage("workspaces.review.category2")}<select aria-label={workspaceMessage("workspaces.review.category2")} bind:value={selectedCategory}>{@render categoryOptions()}</select></label>
                        <label>{workspaceMessage("widget.tasks.priority")}<select aria-label={workspaceMessage("widget.tasks.priority")} bind:value={selectedPriority}>{@render priorityOptions()}</select></label>
                        <label>{workspaceMessage("workspaces.review.sort")}<select aria-label={workspaceMessage("workspaces.review.sort")} bind:value={currentSortBy}>{@render sortOptions()}</select></label>
                        <button class="review-desktop-filter-reset" type="button" disabled={!desktopFilterCount} onclick={resetDesktopFilters}>{workspaceMessage("settings.resetToDefault")}</button>
                    {:else if panel.kind === "postpone"}
                        {@render desktopMenuItem(workspaceMessage("workspaces.review.tomorrow"), (item) => postponeReviewItem(item, "tomorrow"))}
                        {@render desktopMenuItem(workspaceMessage("workspaces.review.inThreeDays2"), (item) => postponeReviewItem(item, "three"))}
                        {@render desktopMenuItem(workspaceMessage("workspaces.review.inAWeek"), (item) => postponeReviewItem(item, "week"))}
                        {@render desktopMenuItem(workspaceMessage("workspaces.review.customDate"), (item) => postponeReviewItem(item, "custom"))}
                    {:else}
                        {@const item = panel.item}
                        {@const busy = actionTargetId === item.id}
                        {@render desktopMenuItem(workspaceMessage("workspaces.review.openDocument"), openReviewItem)}
                        {#if item.attrs.plan === "ebbinghaus"}
                            {@render desktopMenuItem(workspaceMessage("workspaces.review.forgettingCurve"), openForgettingCurveDialog)}
                        {/if}
                        {@render desktopMenuItem(workspaceMessage("workspaces.review.chooseNextReview"), handleSelectNext, busy)}
                        {@render desktopMenuItem(workspaceMessage("workspaces.review.editPlan"), openEditDialog)}
                        {@render desktopMenuItem(workspaceMessage("workspaces.review.editNote"), handleInlineNoteEdit)}
                        <button class="review-desktop-narrow-postpone" type="button" role="menuitem" tabindex="-1" disabled={busy}
                            onclick={() => toggleDesktopPanel(panel.anchor, { kind: "postpone", item })}>{workspaceMessage("workspaces.review.postpone")}</button>
                        <hr />
                        {@render desktopMenuItem(workspaceMessage("workspaces.review.endReview"), handleFinish, busy)}
                        {@render desktopMenuItem(workspaceMessage("workspaces.review.deletePlan"), handleClear, busy, true)}
                    {/if}
                </ReviewDocsPopover>
            {/key}
        {/if}
        </div>
    {/if}
</div>

<style lang="scss">
    .review-docs-widget {
        width: 100%;
        height: 100%;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px;
        box-sizing: border-box;
        color: var(--b3-theme-on-surface, #222);
        overflow: hidden;

        .review-docs-header {
            flex: 0 0 auto;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding-inline: 3rem;
            text-align: center;
        }

        .review-docs-header :global(.hp-widget-title) {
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

        .review-docs-header.mobile-titlebar {
            align-items: stretch;
            padding-inline: 0;
            text-align: left;
        }

        .review-docs-body {
            flex: 1 1 auto;
            min-width: 0;
            min-height: 0;
            display: flex;
            flex-direction: column;
            gap: 10px;
            overflow-x: hidden;
            overflow-y: auto;
            overscroll-behavior-y: contain;
            touch-action: pan-y;
            -webkit-overflow-scrolling: touch;
        }

        .action-row button,
        .title-button,
        select,
        input {
            font: inherit;
        }

        .action-row button,
        .title-button {
            border: 1px solid var(--b3-border-color, #d1d5db);
            border-radius: 6px;
            background: var(--b3-theme-surface, #fff);
            color: var(--b3-theme-on-surface, #222);
            cursor: pointer;
        }

        button:disabled,
        select:disabled {
            opacity: 0.55;
            cursor: not-allowed;
        }

        .stats-grid {
            flex: 0 0 auto;
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
            min-width: 0;
            width: 100%;
            box-sizing: border-box;
        }

        .stat-card {
            border: 1px solid var(--b3-border-color, #e5e7eb);
            border-radius: 8px;
            background: var(--b3-theme-surface, #fff);
            padding: 8px;
            min-width: 0;
            flex: 1 1 120px;
            box-sizing: border-box;
        }

        .stat-card span {
            display: block;
            font-size: 11px;
            opacity: 0.68;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .stat-card strong {
            display: block;
            margin-top: 3px;
            font-size: 18px;
            line-height: 1.1;
        }

        .stat-card.danger strong {
            color: #d14343;
        }

        .status-hint {
            flex: 0 0 auto;
            font-size: 12px;
            color: var(--b3-theme-on-surface-light, #666);
            line-height: 1.45;
        }

        .toolbar {
            flex: 0 0 auto;
            display: flex;
            flex-wrap: wrap;
            align-items: stretch;
            gap: 8px;
            width: 100%;
            height: auto;
            min-height: 0;
            min-width: 0;
            box-sizing: border-box;
            padding: 8px;
            border-radius: 8px;
            background: var(--b3-theme-surface, rgba(255, 255, 255, 0.45));
            overflow: visible;
        }

        .toolbar select {
            flex: 1 1 92px;
            width: auto;
            min-width: 0;
            max-width: none;
        }

        .toolbar input[type="search"] {
            flex: 2 1 150px;
            width: auto;
            min-width: min(100%, 132px);
            max-width: none;
        }

        .toolbar select,
        .toolbar input,
        .postpone-select {
            height: 32px;
            min-width: 0;
            box-sizing: border-box;
            border: 1px solid var(--b3-border-color, #d1d5db);
            border-radius: 6px;
            background: var(--b3-theme-background, #fff);
            color: var(--b3-theme-on-surface, #222);
            font-size: 12px;
            padding: 0 8px;
            line-height: 30px;
            overflow: visible;
        }

        .review-list {
            flex: 0 0 auto;
            min-height: auto;
            min-width: 0;
            width: 100%;
            box-sizing: border-box;
            overflow: visible;
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        .empty-state {
            display: flex;
            flex-direction: column;
            gap: 6px;
            align-items: center;
            justify-content: center;
            min-height: 120px;
            border: 1px dashed var(--b3-border-color, #d1d5db);
            border-radius: 8px;
            background: var(--b3-theme-surface, #fff);
            text-align: center;
            font-size: 13px;
            line-height: 1.6;
            padding: 16px;
        }

        .review-card {
            border: 1px solid var(--b3-border-color, #e5e7eb);
            border-left: 4px solid var(--b3-theme-primary, #3578e5);
            border-radius: 8px;
            background: var(--b3-theme-surface, #fff);
            padding: 10px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
        }

        .review-card.status-overdue {
            border-left-color: #d14343;
        }

        .review-card.status-future {
            border-left-color: #6b7280;
        }

        .card-main {
            min-width: 0;
        }

        .title-button {
            width: 100%;
            min-width: 0;
            padding: 0;
            border: none;
            background: transparent;
            display: flex;
            align-items: center;
            gap: 6px;
            text-align: left;
            font-weight: 700;
        }

        .type-icon {
            flex: 0 0 auto;
        }

        .title-text {
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .path-text,
        .note-row {
            margin-top: 4px;
            font-size: 12px;
            color: var(--b3-theme-on-surface-light, #666);
            line-height: 1.45;
            overflow-wrap: anywhere;
        }

        .meta-row {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            font-size: 12px;
            color: var(--b3-theme-on-surface-light, #666);
        }

        .meta-row span,
        .date-pill,
        .status-pill {
            border-radius: 999px;
            background: var(--b3-theme-background, #f9fafb);
            border: 1px solid var(--b3-border-color, #e5e7eb);
            padding: 2px 7px;
            line-height: 1.35;
        }

        .status-pill.today {
            color: var(--b3-theme-primary, #3578e5);
        }

        .status-pill.overdue {
            color: #d14343;
        }

        .status-pill.future {
            color: #4b5563;
        }

        .action-row {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            align-items: center;
            min-width: 0;
            width: 100%;
            box-sizing: border-box;
        }

        .action-row button {
            height: 28px;
            padding: 0 9px;
            font-size: 12px;
            min-width: 0;
            box-sizing: border-box;
        }

        .action-row button:hover:not(:disabled) {
            background: var(--b3-list-hover, #f3f4f6);
        }

        .action-row .curve-button {
            color: var(--b3-theme-primary, #3578e5);
            border-color: rgba(53, 120, 229, 0.35);
            background: rgba(53, 120, 229, 0.08);
        }

        .postpone-select {
            max-width: 100%;
        }
    }
    .review-docs-widget.mobile-review {
        gap: 6px;
        padding: 8px;

        .review-docs-header.mobile-titlebar {
            flex-direction: row;
            align-items: center;
            justify-content: flex-start;
            gap: 4px;
            width: 100%;
            min-width: 0;
        }

        .review-docs-header.mobile-titlebar > :global(.hp-widget-title.compact[data-widget-part="header"]) {
            flex: 1 1 0 !important;
            width: auto !important;
            min-width: 0;
        }

        .review-docs-body,
        .review-list {
            gap: 4px;
        }

        .stats-grid {
            display: grid;
            grid-template-columns: repeat(5, minmax(0, 1fr));
            gap: 0;
            border-radius: 8px;
            background: var(--hp-mobile-note-surface, var(--b3-theme-surface));
        }

        .stat-card {
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            min-height: 44px;
            padding: 3px 2px;
            border: 0;
            background: transparent;
            text-align: center;

            span {
                max-width: 100%;
                font-size: 10px;
                opacity: 1;
                color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
            }

            strong {
                margin-top: 2px;
                font-size: 15px;
            }

            &.danger strong {
                color: var(--hp-mobile-note-overdue, var(--b3-theme-error));
            }
        }

        .review-filter-toggle,
        .review-item-toggle {
            width: 44px;
            min-height: 44px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border: 0;
            border-radius: 6px;
            background: transparent;
            color: var(--b3-theme-on-surface);
            font: inherit;
            cursor: pointer;
        }

        .review-filter-toggle {
            flex: 0 0 44px;
        }

        .review-card {
            gap: 4px;
            padding: 0 8px;
        }

        .card-main {
            display: grid;
            grid-template-columns: minmax(0, 1fr) 44px;
            align-items: center;
        }

        .title-button {
            min-height: 44px;
            color: var(--b3-theme-on-background);
            font-size: 14px;
            font-weight: 600;
        }

        .path-text {
            grid-column: 1 / -1;
        }

        .mobile-review-heading {
            display: grid;
            min-width: 0;
            gap: 2px;
            line-height: 1.3;
        }

        .mobile-review-status {
            color: var(--hp-mobile-note-secondary, var(--b3-theme-on-surface));
            font-size: 11px;

            &.overdue {
                color: var(--hp-mobile-note-overdue, var(--b3-theme-error));
            }
        }

        :global(.local-index-empty-state button) {
            min-width: 88px;
            min-height: 44px;
            padding-inline: 16px;
            border-radius: 10px;
        }

        .action-row {
            padding-bottom: 8px;
        }

        .action-row button,
        .postpone-select,
        .toolbar select,
        .toolbar input {
            min-height: 44px;
        }
    }
</style>
