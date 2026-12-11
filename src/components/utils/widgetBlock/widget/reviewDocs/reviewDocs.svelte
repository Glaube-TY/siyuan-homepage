<script lang="ts">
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
            const message = error instanceof Error ? error.message : "复习文档加载失败";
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
        { label: "今日", value: summary.today },
        { label: "逾期", value: summary.overdue, overdue: summary.overdue > 0 },
        { label: `未来 ${config.reviewDocsFutureDays} 天`, value: summary.future },
        { label: "今日已复习", value: todayReviewed ?? "--" },
        { label: "总计划", value: summary.total },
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
            result.logWarning ? `${result.message}；复习计划已完成，但本地操作日志写入失败：${result.logWarning}` : result.message,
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
            showMessage(error instanceof Error ? error.message : "操作失败", 4000);
        } finally {
            actionTargetId = "";
        }
    }

    function askNextDate(defaultDate = getDefaultManualNextDate(), dialogTitle = "选择下次复习日期"): Promise<string | null> {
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
                title: "复习间隔已完成",
                content: "已完成全部复习间隔，是否移除复习计划？取消后可以选择下一次复习日期。",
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
            title: "删除复习计划",
            content: "确定要删除这个复习计划吗？这会清空目标文档或块上的复习属性。",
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
            title: "编辑复习计划",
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
            title: "遗忘曲线",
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
            title: "编辑复习备注",
            placeholder: "备注",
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
        if (item.dueStatus === "today") return "今日到期";
        if (item.dueStatus === "overdue") return `逾期 ${item.overdueDays} 天`;
        return "未来复习";
    }

    function priorityLabel(priority: ReviewPriority): string {
        if (priority === "high") return "高";
        if (priority === "medium") return "中";
        if (priority === "low") return "低";
        return "未设";
    }

    function planLabel(plan: string): string {
        if (plan === "ebbinghaus") return "艾宾浩斯";
        if (plan === "custom") return "自定义";
        return "手动";
    }
</script>

{#snippet viewOptions()}
    <option value="due">待复习</option>
    <option value="today">今日</option>
    <option value="overdue">逾期</option>
    <option value="future">未来</option>
    <option value="all">全部</option>
{/snippet}

{#snippet categoryOptions()}
    <option value="">全部分类</option>
    {#each categories as category}
        <option value={category}>{category}</option>
    {/each}
{/snippet}

{#snippet priorityOptions()}
    <option value="all">全部优先级</option>
    <option value="high">高</option>
    <option value="medium">中</option>
    <option value="low">低</option>
{/snippet}

{#snippet sortOptions()}
    <option value="dueAsc">到期优先</option>
    <option value="priorityDesc">优先级</option>
    <option value="updatedDesc">更新</option>
    <option value="createdDesc">标记</option>
    <option value="reviewCountAsc">次数少</option>
{/snippet}

{#snippet desktopMenuItem(label: string, action: (item: ReviewItem) => void | Promise<void>, disabled = false, danger = false)}
    <button class:review-desktop-delete={danger} type="button" role="menuitem" tabindex="-1" {disabled}
        onclick={() => void runDesktopMenuAction(action)}>{label}</button>
{/snippet}

<div class="review-docs-widget" class:mobile-review={isMobilePlacement} data-widget-part="root">
    {#if !advancedEnabled}
        <AdvancedFeatureLock
            title="复习文档"
            subtitle="手动标记文档和块的复习日期，在主页集中提醒。"
            icon="review"
            features={["文档和块复习计划", "到期提醒", "操作日志"]}
            highlights={["复习计划"]}
            compact
        />
    {:else if reviewIndexStatus === "disabled"}
        <LocalIndexEmptyState title="复习索引未建立" state="unindexed" {plugin} indexFocusKey="index-review" />
    {:else}
        <div class="review-docs-header" class:mobile-titlebar={isMobilePlacement}>
            <WidgetSemanticTitle
                widgetType="reviewDocs"
                configuredTitle={config.reviewDocsTitle}
                semanticLabel="复习文档"
                fallbackIcon="iconFile"
                compact={isMobilePlacement}
                summary={isMobilePlacement ? `${summary.today + summary.overdue} 待复习` : undefined}
            />
            {#if isMobilePlacement}
                <button class="review-filter-toggle" type="button" aria-label="筛选与排序" title="筛选与排序"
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
                    <span>今日</span>
                    <strong>{summary.today}</strong>
                </div>
                <div class="stat-card danger">
                    <span>逾期</span>
                    <strong>{summary.overdue}</strong>
                </div>
                <div class="stat-card">
                    <span>未来 {config.reviewDocsFutureDays} 天</span>
                    <strong>{summary.future}</strong>
                </div>
                <div class="stat-card">
                    <span>今日已复习</span>
                    <strong>{todayReviewed === null ? "--" : todayReviewed}</strong>
                </div>
                <div class="stat-card">
                    <span>总计划</span>
                    <strong>{summary.total}</strong>
                </div>
            </div>
            {:else}
                <dl class="review-desktop-stats" aria-label="复习统计">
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
                <select bind:value={currentView} aria-label="复习视图">
                    {@render viewOptions()}
                </select>
                <input type="search" bind:value={searchText} placeholder="搜索标题、路径、备注" aria-label="搜索标题、路径、备注" />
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
                    筛选{#if desktopFilterCount > 0} · {desktopFilterCount}{/if}
                </button>
            </div>
        {:else if showMobileFilters}
        <div class="toolbar" data-widget-part="actions">
            <select bind:value={currentView} aria-label="复习视图">
                {@render viewOptions()}
            </select>

            <select bind:value={selectedCategory} aria-label="分类筛选">
                {@render categoryOptions()}
            </select>

            <select bind:value={selectedPriority} aria-label="优先级筛选">
                {@render priorityOptions()}
            </select>

            <select bind:value={currentSortBy} aria-label="排序">
                {@render sortOptions()}
            </select>

            <input type="search" bind:value={searchText} placeholder="搜索标题、路径、备注" />
        </div>
        {/if}

        <div class="review-list" class:review-desktop-list={!isMobilePlacement} data-widget-part="list" aria-busy={isLoading}>
            {#if isLoading}
                <div class="empty-state">加载复习计划...</div>
            {:else if visibleItems.length === 0}
                {#if reviewIndexStatus === "error" || reviewIndexStatus === "unsupported"}
                    <LocalIndexEmptyState title="复习索引暂不可用" message={reviewIndexMessage} state="error"
                        {plugin} indexFocusKey="index-review" onRetry={() => refreshAll(true)} />
                {:else if allItems.length}
                    <LocalIndexEmptyState title="没有匹配的复习计划" {plugin} indexFocusKey="index-review"
                        actionLabel="查看全部" onAction={() => {
                            currentView = "all";
                            selectedCategory = "";
                            selectedPriority = "all";
                            searchText = "";
                        }} />
                {:else}
                    <LocalIndexEmptyState title="暂无复习计划"
                        message={reviewIndexStatus === "limited" ? reviewIndexMessage : "可从文档或块菜单加入复习计划。"}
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
                                aria-label={mobileItemDetails === item.id ? "收起复习操作" : "展开复习操作"}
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
                            <span>分类：{item.attrs.category || "未分类"}</span>
                            <span>优先级：{priorityLabel(item.attrs.priority)}</span>
                            <span>次数：{item.attrs.reviewCount}</span>
                            <span>计划：{planLabel(item.attrs.plan)}</span>
                        </div>

                        {#if config.reviewDocsShowNote && item.attrs.note}
                            <div class="note-row">{item.attrs.note}</div>
                        {/if}

                        <div class="action-row">
                            <button type="button" onclick={() => openReviewItem(item)}>打开</button>
                            <button
                                type="button"
                                disabled={actionTargetId === item.id}
                                onclick={() => void handleComplete(item)}
                            >
                                完成本次
                            </button>
                            {#if item.attrs.plan === "ebbinghaus"}
                                <button
                                    type="button"
                                    class="curve-button"
                                    onclick={() => openForgettingCurveDialog(item)}
                                >
                                    遗忘曲线
                                </button>
                            {/if}
                            <button
                                type="button"
                                disabled={actionTargetId === item.id}
                                onclick={() => void handleFinish(item)}
                            >
                                结束复习
                            </button>
                            <select
                                class="postpone-select"
                                disabled={actionTargetId === item.id}
                                onchange={(event) => void handlePostponeSelect(item, event)}
                            >
                                <option value="">推迟</option>
                                <option value="tomorrow">明天</option>
                                <option value="three">三天后</option>
                                <option value="week">一周后</option>
                                <option value="custom">自定义日期</option>
                            </select>
                            <button
                                type="button"
                                disabled={actionTargetId === item.id}
                                onclick={() => void handleSelectNext(item)}
                            >
                                选择下次
                            </button>
                            <button type="button" onclick={() => openEditDialog(item)}>编辑</button>
                            <button type="button" onclick={() => void handleInlineNoteEdit(item)}>备注</button>
                            <button
                                type="button"
                                disabled={actionTargetId === item.id}
                                onclick={() => void handleClear(item)}
                            >
                                删除计划
                            </button>
                        </div>
                        {/if}
                    </article>
                {/each}
            {:else}
                {#each visibleItems as item (item.id)}
                    {@const titleTooltip = desktopReviewTitle(item, config.reviewDocsShowPath)}
                    {@const status = desktopReviewStatus(item, item.dueStatus === "future" ? diffDays(item.attrs.nextDate, toLocalDateString()) : 0)}
                    {@const busy = actionTargetId === item.id}
                    {@const postponeOpen = desktopPanel?.kind === "postpone" && desktopPanel.owner === "postpone" && desktopPanel.item.id === item.id}
                    {@const actionsOpen = !!desktopPanel && desktopPanel.kind !== "filters" && desktopPanel.owner === "actions" && desktopPanel.item.id === item.id}
                    {@const metadata = [
                        item.attrs.nextDate,
                        item.attrs.category || "未分类",
                        item.attrs.priority ? priorityLabel(item.attrs.priority) + "优先" : "未设优先级",
                        "第 " + item.attrs.reviewCount + " 次",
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
                            <button class="review-desktop-complete" type="button" disabled={busy} title="完成本次" aria-label="完成本次"
                                onclick={() => void handleComplete(item)}>
                                完成<span class="review-desktop-complete-detail">本次</span>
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
                            >推迟</button>
                            <button
                                class="review-desktop-more"
                                type="button"
                                title="更多操作"
                                aria-label={`更多操作：${item.title}`}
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
                    label={panel.kind === "filters" ? "筛选复习文档" : panel.kind === "postpone" ? "推迟复习" : "复习计划更多操作"}
                    onDismiss={() => closeDesktopPanel(panel)}
                >
                    {#if panel.kind === "filters"}
                        <label>分类<select aria-label="分类" bind:value={selectedCategory}>{@render categoryOptions()}</select></label>
                        <label>优先级<select aria-label="优先级" bind:value={selectedPriority}>{@render priorityOptions()}</select></label>
                        <label>排序<select aria-label="排序" bind:value={currentSortBy}>{@render sortOptions()}</select></label>
                        <button class="review-desktop-filter-reset" type="button" disabled={!desktopFilterCount} onclick={resetDesktopFilters}>恢复默认</button>
                    {:else if panel.kind === "postpone"}
                        {@render desktopMenuItem("明天", (item) => postponeReviewItem(item, "tomorrow"))}
                        {@render desktopMenuItem("三天后", (item) => postponeReviewItem(item, "three"))}
                        {@render desktopMenuItem("一周后", (item) => postponeReviewItem(item, "week"))}
                        {@render desktopMenuItem("自定义日期", (item) => postponeReviewItem(item, "custom"))}
                    {:else}
                        {@const item = panel.item}
                        {@const busy = actionTargetId === item.id}
                        {@render desktopMenuItem("打开文档", openReviewItem)}
                        {#if item.attrs.plan === "ebbinghaus"}
                            {@render desktopMenuItem("遗忘曲线", openForgettingCurveDialog)}
                        {/if}
                        {@render desktopMenuItem("选择下次复习", handleSelectNext, busy)}
                        {@render desktopMenuItem("编辑计划", openEditDialog)}
                        {@render desktopMenuItem("编辑备注", handleInlineNoteEdit)}
                        <button class="review-desktop-narrow-postpone" type="button" role="menuitem" tabindex="-1" disabled={busy}
                            onclick={() => toggleDesktopPanel(panel.anchor, { kind: "postpone", item })}>推迟</button>
                        <hr />
                        {@render desktopMenuItem("结束复习", handleFinish, busy)}
                        {@render desktopMenuItem("删除计划", handleClear, busy, true)}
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
