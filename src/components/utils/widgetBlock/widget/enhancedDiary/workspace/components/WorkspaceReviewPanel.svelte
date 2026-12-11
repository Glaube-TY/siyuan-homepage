<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { EnhancedDiaryWorkspaceReviewCard } from "../enhancedDiaryWorkspaceViewModel";
    import type { EnhancedDiaryWorkspaceReviewHistoryItem } from "../enhancedDiaryWorkspaceReviewHistory";
    import type { EnhancedDiaryPeriod, EnhancedDiaryStatus } from "../../enhancedDiaryTypes";
    import type { EnhancedDiaryReviewField } from "../enhancedDiaryWorkspaceReviewContent";
    import type { EnhancedDiaryWorkspaceRecord } from "../enhancedDiaryWorkspaceRecordService";
    import type { EnhancedDiaryWorkspaceTask } from "../enhancedDiaryWorkspaceTaskService";
    import WorkspaceEmptyState from "./WorkspaceEmptyState.svelte";
    import WorkspaceIcon from "./WorkspaceIcon.svelte";
    const { t: workspaceMessage } = useI18n();
    const statusKeys = {
        "not_due": "workspaces.diary.notDueYet",
        "not_created": "workspaces.diary.notCreated",
        "missing_template": "workspaces.diary.missingTemplate",
        "pending": "workspaces.diary.pending",
        "completed": "workspaces.diary.done",
        "overdue": "workspaces.diary.overdue",
        "skipped": "workspaces.diary.skipped"
    } as const;

    interface Props {
        cards: EnhancedDiaryWorkspaceReviewCard[];
        history?: EnhancedDiaryWorkspaceReviewHistoryItem[];
        onOpen: (card: EnhancedDiaryWorkspaceReviewCard) => void;
        onCreateOrOpen: (card: EnhancedDiaryWorkspaceReviewCard) => void | Promise<void>;
        onAppendTemplate: (card: EnhancedDiaryWorkspaceReviewCard) => void | Promise<void>;
        onComplete: (card: EnhancedDiaryWorkspaceReviewCard, completed: boolean) => void | Promise<void>;
        onSkip: (card: EnhancedDiaryWorkspaceReviewCard) => void | Promise<void>;
        onRestoreSkip: (card: EnhancedDiaryWorkspaceReviewCard) => void | Promise<void>;
        onLoadContent?: (card: EnhancedDiaryWorkspaceReviewCard) => Promise<{ fields: EnhancedDiaryReviewField[]; reason?: string }>;
        onSaveContent?: (card: EnhancedDiaryWorkspaceReviewCard, fields: EnhancedDiaryReviewField[]) => Promise<boolean>;
        onRequestHistory?: () => void | Promise<void>;
        onOpenToday?: () => void | Promise<void>;
        onOpenRecords?: (date: string) => void;
        historyLoading?: boolean;
        initialViewMode?: "current" | "history";
        initialSelectedHistoryKey?: string;
        selectVersion?: number;
        todayRecords?: EnhancedDiaryWorkspaceRecord[];
        todayTasks?: EnhancedDiaryWorkspaceTask[];
        taskManagementEnabled?: boolean;
    }

    let {
        cards,
        history = [],
        onOpen,
        onCreateOrOpen,
        onAppendTemplate,
        onComplete,
        onSkip,
        onRestoreSkip,
        onLoadContent,
        onSaveContent,
        onRequestHistory,
        onOpenToday,
        onOpenRecords,
        historyLoading = false,
        initialViewMode = "current",
        initialSelectedHistoryKey = "",
        selectVersion = 0,
        todayRecords = [],
        todayTasks = [],
        taskManagementEnabled = true,
    }: Props = $props();

    const effectiveTodayTasks = $derived(taskManagementEnabled ? todayTasks : []);

    let viewMode: "current" | "history" = $state("current");
    let selectedPeriod: EnhancedDiaryPeriod = $state("day");
    let periodFilter: "all" | EnhancedDiaryPeriod = $state("all");
    let statusFilter: "all" | EnhancedDiaryStatus = $state("all");
    let selectedHistoryKey: string | null = $state(null);
    let pendingHistoryKey: string | null = $state(null);
    let missingHistoryKey: string | null = $state(null);
    let lastReviewSelectVersion = $state(0);

    let contentLoading = $state(false);
    let contentSaving = $state(false);
    let contentFields = $state<EnhancedDiaryReviewField[]>([]);
    let contentReason = $state<string | undefined>(undefined);
    let loadedContentKey = $state<string | null>(null);
    let contentError = $state(false);
    let focusedFieldKey: string | null = $state(null);

    const todayStats = $derived.by(() => {
        const totalTasks = effectiveTodayTasks.length;
        const completedTasks = effectiveTodayTasks.filter(t => t.completed).length;
        const incompleteTasks = effectiveTodayTasks.filter(t => !t.completed).length;
        const overdueTasks = effectiveTodayTasks.filter(t => t.isOverdue).length;
        return {
            recordCount: todayRecords.length,
            totalTasks,
            completedTasks,
            incompleteTasks,
            overdueTasks,
        };
    });

    function insertMaterial(text: string) {
        if (!text.trim() || contentFields.length === 0) return;
        const target = contentFields.find((f) => f.key === focusedFieldKey) || contentFields[0];
        if (!target) return;
        const currentContent = target.content;
        const newValue = currentContent ? `${currentContent}\n\n${text}` : text;
        contentFields = contentFields.map((f) => f.key === target.key ? { ...f, content: newValue } : f);
    }

    const periodOrder: EnhancedDiaryPeriod[] = ["day", "week", "month", "year"];
    const periodTabLabels: Record<EnhancedDiaryPeriod, string> = {
        day: workspaceMessage("workspaces.diary.dailyReview"),
        week: workspaceMessage("workspaces.diary.weeklyReview"),
        month: workspaceMessage("workspaces.diary.monthlyReview"),
        year: workspaceMessage("workspaces.diary.annualReview"),
    };

    const cardByPeriod = $derived(
        new Map(cards.map((card) => [card.period, card]))
    );
    const currentCard = $derived(cardByPeriod.get(selectedPeriod) || null);

    const currentCompletedCount = $derived(cards.filter((card) => card.status === "completed").length);
    const currentPendingCount = $derived(
        cards.filter((card) => ["not_created", "missing_template", "pending", "overdue"].includes(card.status)).length
    );
    const overdueHistoryCount = $derived(history.filter((item) => item.status === "overdue").length);

    function isContentEditable(card: EnhancedDiaryWorkspaceReviewCard): boolean {
        return !!card.docId && !["not_due", "not_created", "missing_template"].includes(card.status);
    }

    function contentKeyFor(card: EnhancedDiaryWorkspaceReviewCard): string {
        return `${card.period}:${card.docId || ""}`;
    }

    async function loadContentForCard(card: EnhancedDiaryWorkspaceReviewCard): Promise<void> {
        if (!onLoadContent || !card.docId || !isContentEditable(card)) {
            contentFields = [];
            contentReason = undefined;
            contentError = false;
            loadedContentKey = contentKeyFor(card);
            return;
        }

        const key = contentKeyFor(card);
        if (loadedContentKey === key && contentFields.length > 0) return;

        contentLoading = true;
        contentError = false;
        contentReason = undefined;
        try {
            const result = await onLoadContent(card);
            contentFields = result.fields;
            contentReason = result.reason;
            loadedContentKey = key;
        } catch {
            contentError = true;
            contentFields = [];
            loadedContentKey = key;
        } finally {
            contentLoading = false;
        }
    }

    async function handleSave(): Promise<void> {
        if (!currentCard || !onSaveContent || contentSaving) return;
        if (contentReason === "read_failed") return;
        contentSaving = true;
        try {
            const ok = await onSaveContent(currentCard, contentFields);
            if (!ok) {
                // save failed, keep user input
            }
        } finally {
            contentSaving = false;
        }
    }

    $effect(() => {
        if (selectVersion <= lastReviewSelectVersion) return;
        lastReviewSelectVersion = selectVersion;
        if (initialViewMode === "history" && initialSelectedHistoryKey) {
            viewMode = "history";
            periodFilter = "day";
            statusFilter = "all";
            selectedHistoryKey = initialSelectedHistoryKey;
            pendingHistoryKey = initialSelectedHistoryKey;
            missingHistoryKey = null;
            void onRequestHistory?.();
        }
    });

    $effect(() => {
        if (viewMode !== "current") return;
        const card = currentCard;
        if (card && isContentEditable(card)) {
            void loadContentForCard(card);
        } else {
            contentFields = [];
            contentReason = undefined;
            contentError = false;
            loadedContentKey = card ? contentKeyFor(card) : null;
        }
    });

    const filteredHistory = $derived.by(() => {
        let result = history;
        if (periodFilter !== "all") {
            result = result.filter((item) => item.period === periodFilter);
        }
        if (statusFilter !== "all") {
            result = result.filter((item) => item.status === statusFilter);
        }
        return result;
    });

    const selectedHistoryItem = $derived(
        selectedHistoryKey
            ? filteredHistory.find((item) => item.key === selectedHistoryKey) || null
            : null
    );
    const missingHistoryDate = $derived(
        missingHistoryKey?.startsWith("day-") ? missingHistoryKey.slice(4) : ""
    );

    $effect(() => {
        if (filteredHistory.length === 0) {
            if (!pendingHistoryKey || !historyLoading) {
                selectedHistoryKey = null;
            }
            return;
        }
        if (pendingHistoryKey) {
            const found = filteredHistory.find((item) => item.key === pendingHistoryKey);
            if (found) {
                selectedHistoryKey = pendingHistoryKey;
                pendingHistoryKey = null;
                missingHistoryKey = null;
                return;
            }
            if (historyLoading) {
                return;
            }
            missingHistoryKey = pendingHistoryKey;
            pendingHistoryKey = null;
        }
        const found = selectedHistoryKey
            ? filteredHistory.find((item) => item.key === selectedHistoryKey)
            : null;
        if (!found) {
            selectedHistoryKey = filteredHistory[0].key;
        }
    });
</script>

<section class="review-panel">
    <div class="panel-head">
        <div class="wk-page-header-main">
            <h2 class="wk-page-title">{workspaceMessage("workspaces.diary.review")}</h2>
            <p class="wk-page-description">{workspaceMessage("workspaces.diary.reviewTodayAndPlanTheNextStep")}</p>
        </div>
        <div class="mode-tabs">
            <button
                type="button"
                class:active={viewMode === "current"}
                onclick={() => {
                    viewMode = "current";
                    missingHistoryKey = null;
                }}
            >{workspaceMessage("workspaces.diary.currentReview")}</button>
            <button
                type="button"
                class:active={viewMode === "history"}
                onclick={() => {
                    viewMode = "history";
                    missingHistoryKey = null;
                    void onRequestHistory?.();
                }}
            >{workspaceMessage("workspaces.diary.reviewHistory")}</button>
        </div>
    </div>

    <div class="review-summary-line">
        <span>{workspaceMessage("workspaces.diary.current")}{currentCompletedCount}/{cards.length} {workspaceMessage("mobile.done")}</span>
        {#if currentPendingCount > 0}<span class="summary-warn">· {currentPendingCount} {workspaceMessage("workspaces.diary.pending")}</span>{/if}
        {#if overdueHistoryCount > 0}<span class="summary-danger">· {overdueHistoryCount} {workspaceMessage("workspaces.diary.overdueReviews")}</span>{/if}
    </div>

    {#if viewMode === "current"}
        <div class="period-tabs">
            {#each periodOrder as period}
                {@const card = cardByPeriod.get(period)}
                <button
                    type="button"
                    class="period-tab"
                    class:active={selectedPeriod === period}
                    onclick={() => (selectedPeriod = period)}
                >
                    <span class="period-tab-label">{periodTabLabels[period]}</span>
                    {#if card}
                        <span class="status-badge status-{card.status}">{workspaceMessage(statusKeys[card.status])}</span>
                    {/if}
                </button>
            {/each}
        </div>

        {#if currentCard}
            <section class="setting-card">
                <div class="setting-card-title">
                    <strong>{periodTabLabels[currentCard.period]}</strong>
                    <span class="status-badge status-{currentCard.status}">{workspaceMessage(statusKeys[currentCard.status])}</span>
                </div>
                <p class="date-range">{currentCard.dateOrRange}</p>

                {#if currentCard.status === "not_due"}
                    <div class="not-due-hint">
                        <p>{workspaceMessage("workspaces.diary.thisReviewIsNotDueYetCurrent")}{currentCard.dateOrRange}</p>
                        {#if currentCard.docId}
                            <button type="button" class="btn-secondary" onclick={() => onOpen(currentCard)}>{workspaceMessage("workspaces.diary.openDocument")}</button>
                        {/if}
                    </div>
                {:else}
                    <div class="card-actions">
                        {#if currentCard.docId}
                            <button type="button" class="btn-secondary" onclick={() => onOpen(currentCard)}>{workspaceMessage("workspaces.diary.openDocument")}</button>
                        {/if}

                        {#if currentCard.status === "not_created"}
                            <button type="button" class="btn-primary" onclick={() => onCreateOrOpen(currentCard)}>{workspaceMessage("workspaces.diary.createOrOpen")}</button>
                        {:else if currentCard.status === "missing_template"}
                            <button type="button" class="btn-warning" onclick={() => onAppendTemplate(currentCard)}>{workspaceMessage("workspaces.diary.fillInTemplate2")}</button>
                        {:else if currentCard.status === "pending"}
                            <button type="button" class="btn-primary" onclick={() => onComplete(currentCard, true)}>{workspaceMessage("workspaces.diary.markAsDone")}</button>
                        {:else if currentCard.status === "completed"}
                            <button type="button" class="btn-secondary" onclick={() => onComplete(currentCard, false)}>{workspaceMessage("workspaces.diary.markAsPending")}</button>
                        {:else if currentCard.status === "overdue"}
                            <button type="button" class="btn-primary" onclick={() => onComplete(currentCard, true)}>{workspaceMessage("workspaces.diary.markAsDone")}</button>
                            <button type="button" class="btn-secondary" onclick={() => onSkip(currentCard)}>{workspaceMessage("workspaces.diary.skipThisPeriod")}</button>
                        {:else if currentCard.status === "skipped"}
                            <button type="button" class="btn-secondary" onclick={() => onRestoreSkip(currentCard)}>{workspaceMessage("workspaces.diary.undoSkip")}</button>
                        {/if}
                    </div>

                    {#if isContentEditable(currentCard) && onLoadContent}
                        <div class="content-editor">
                            <div class="content-editor-header">
                                <span>{workspaceMessage("workspaces.diary.reviewContent")}</span>
                            </div>

                            {#if (todayRecords.length > 0 || effectiveTodayTasks.length > 0)}
                                <div class="today-materials">
                                    <div class="materials-header">{workspaceMessage("workspaces.diary.todaySMaterial")}</div>
                                    <div class="materials-stats">
                                        <div class="stat-item">{workspaceMessage("workspaces.diary.entries4")} {todayStats.recordCount}</div>
                                        {#if taskManagementEnabled}
                                            <div class="stat-item">{workspaceMessage("workspaces.diary.tasks3")} {todayStats.totalTasks}</div>
                                            <div class="stat-item">{workspaceMessage("workspaces.diary.done2")} {todayStats.completedTasks}</div>
                                            <div class="stat-item">{workspaceMessage("workspaces.diary.pending2")} {todayStats.incompleteTasks}</div>
                                            <div class="stat-item">{workspaceMessage("workspaces.diary.overdue6")} {todayStats.overdueTasks}</div>
                                        {/if}
                                    </div>
                                    <div class="materials-actions">
                                        {#if taskManagementEnabled}
                                            <button
                                                type="button"
                                                class="btn-material"
                                                disabled={todayStats.totalTasks === 0}
                                                onclick={() => insertMaterial(
                                                    `今日任务：共 ${todayStats.totalTasks} 个，完成 ${todayStats.completedTasks} 个，未完成 ${todayStats.incompleteTasks} 个，逾期 ${todayStats.overdueTasks} 个。`
                                                )}
                                            >{workspaceMessage("workspaces.diary.insertTaskOverview")}</button>
                                        {/if}
                                        <button
                                            type="button"
                                            class="btn-material"
                                            disabled={todayStats.recordCount === 0}
                                            onclick={() => insertMaterial(
                                                todayRecords.map(r => `- [${r.categoryTitle}] ${r.content.split('\n').find(line => line.trim()) || r.headingTitle}`).join('\n')
                                            )}
                                        >{workspaceMessage("workspaces.diary.insertEntrySummary")}</button>
                                        {#if taskManagementEnabled}
                                            <button
                                                type="button"
                                                class="btn-material"
                                                disabled={todayStats.completedTasks === 0}
                                                onclick={() => insertMaterial(
                                                    effectiveTodayTasks.filter(t => t.completed).map(t => `- [x] ${t.taskname}`).join('\n')
                                                )}
                                            >{workspaceMessage("workspaces.diary.insertCompletedTasks")}</button>
                                            <button
                                                type="button"
                                                class="btn-material"
                                                disabled={todayStats.incompleteTasks === 0}
                                                onclick={() => insertMaterial(
                                                    effectiveTodayTasks.filter(t => !t.completed).map(t => `- [ ] ${t.taskname}`).join('\n')
                                                )}
                                            >{workspaceMessage("workspaces.diary.insertPendingTasks")}</button>
                                        {/if}
                                    </div>
                                </div>
                            {/if}

                            {#if contentLoading}
                                <div class="content-loading">{workspaceMessage("mobile.loading")}</div>
                            {:else if contentError}
                                <div class="content-error">{workspaceMessage("workspaces.diary.couldNotReadTheReviewOpenThe")}</div>
                            {:else if contentReason === "missing_review_root"}
                                <div class="content-error">{workspaceMessage("workspaces.diary.fillInTheTemplateToAddThe2")}</div>
                            {:else if contentReason === "read_failed"}
                                <div class="content-error">{workspaceMessage("workspaces.diary.theDiaryCouldNotBeReadEditing")}</div>
                            {:else if contentFields.length > 0}
                                <div class="field-list">
                                    {#each contentFields as field, i}
                                        <label class="field-item">
                                            <div class="field-header">
                                                <span class="field-label">{field.label}</span>
                                                {#if field.missing}
                                                    <span class="field-missing-hint">{workspaceMessage("workspaces.diary.savingWillAddThisMissingTemplateSection")}</span>
                                                {/if}
                                            </div>
                                            <textarea
                                                class="b3-text-field fn__block"
                                                rows={3}
                                                bind:value={contentFields[i].content}
                                                onfocus={() => (focusedFieldKey = field.key)}
                                                placeholder={workspaceMessage("workspaces.diary.enter", { value1: String(field.label) })}
                                            ></textarea>
                                        </label>
                                    {/each}
                                </div>
                                <div class="content-actions">
                                    <button
                                        type="button"
                                        class="btn-primary"
                                        onclick={handleSave}
                                        disabled={contentSaving}
                                    >{contentSaving ? workspaceMessage("workspaces.review.saving") : workspaceMessage("common.save")}</button>
                                </div>
                            {:else}
                                <div class="content-loading">{workspaceMessage("workspaces.diary.noReviewFields")}</div>
                            {/if}
                        </div>
                    {/if}
                {/if}
            </section>
        {:else}
            <WorkspaceEmptyState title={workspaceMessage("workspaces.diary.currentReviewNotFound")} description={workspaceMessage("workspaces.diary.tryAgainLater")} />
        {/if}
    {:else}
        <div class="history-toolbar">
            <select class="filter-select" bind:value={periodFilter}>
                <option value="all">{workspaceMessage("workspaces.diary.allPeriods")}</option>
                <option value="day">{workspaceMessage("workspaces.diary.diary")}</option>
                <option value="week">{workspaceMessage("workspaces.diary.weeklyDiary")}</option>
                <option value="month">{workspaceMessage("workspaces.diary.monthlyDiary")}</option>
                <option value="year">{workspaceMessage("workspaces.diary.annualDiary")}</option>
            </select>
            <select class="filter-select" bind:value={statusFilter}>
                <option value="all">{workspaceMessage("workspaces.diary.allStatuses")}</option>
                <option value="not_created">{workspaceMessage("workspaces.diary.notCreated")}</option>
                <option value="missing_template">{workspaceMessage("workspaces.diary.missingTemplate")}</option>
                <option value="pending">{workspaceMessage("workspaces.diary.toDo")}</option>
                <option value="completed">{workspaceMessage("workspaces.diary.done")}</option>
                <option value="overdue">{workspaceMessage("workspaces.diary.overdue")}</option>
                <option value="skipped">{workspaceMessage("workspaces.diary.skipped")}</option>
                <option value="not_due">{workspaceMessage("workspaces.diary.notDueYet")}</option>
            </select>
            <span class="filter-count">{workspaceMessage("workspaces.diary.current2")} {filteredHistory.length} {workspaceMessage("workspaces.diary.total2")} {history.length} {workspaceMessage("workspaces.diary.items")}</span>
        </div>

        {#if historyLoading}
            <WorkspaceEmptyState title={workspaceMessage("workspaces.diary.loadingReviewHistory")} description={workspaceMessage("workspaces.diary.preparingReviewHistoryFor30Days12")} />
        {:else if missingHistoryDate}
            <div class="history-empty-guide">
                <WorkspaceIcon name="review" size={28} />
                <div>
                    <h3>{workspaceMessage("workspaces.diary.noReviewForThisDate")}</h3>
                    <p>{missingHistoryDate} {workspaceMessage("workspaces.diary.noReadableReviewForThisDateView")}</p>
                </div>
                <div class="history-empty-actions">
                    {#if onOpenRecords}
                        <button type="button" class="btn-action" onclick={() => onOpenRecords?.(missingHistoryDate)}>{workspaceMessage("workspaces.diary.viewEntriesForThisDate2")}</button>
                    {/if}
                    {#if onOpenToday}
                        <button type="button" class="btn-action btn-primary" onclick={onOpenToday}>{workspaceMessage("workspaces.diary.returnToTodaySDiary")}</button>
                    {/if}
                    <button
                        type="button"
                        class="btn-action"
                        onclick={() => {
                            missingHistoryKey = null;
                            periodFilter = "all";
                            statusFilter = "all";
                        }}
                    >{workspaceMessage("workspaces.diary.viewHistory")}</button>
                </div>
            </div>
        {:else if filteredHistory.length === 0}
            <WorkspaceEmptyState title={workspaceMessage("workspaces.diary.noMatchingPastReviews")} description={workspaceMessage("workspaces.diary.adjustTheFilters")} />
        {:else}
            <div class="history-layout">
                <div class="history-list-col">
                    <div class="list-label">{workspaceMessage("workspaces.diary.history")} {filteredHistory.length} {workspaceMessage("workspaces.diary.items")}</div>
                    <div class="history-list-scroll">
                        {#each filteredHistory as item (item.key)}
                            <button
                                type="button"
                                class="history-list-item status-{item.status}"
                                class:selected={selectedHistoryKey === item.key}
                                onclick={() => (selectedHistoryKey = item.key)}
                            >
                                <div class="history-item-head">
                                    <span class="history-item-period">{item.periodLabel}</span>
                                    <span class="status-badge status-{item.status}">{workspaceMessage(statusKeys[item.status])}</span>
                                </div>
                                <div class="history-item-date">{item.dateOrRange}</div>
                                <div class="history-item-title">{item.title}</div>
                                {#if item.docId}
                                    <span class="has-doc-mark">
                                        <WorkspaceIcon name="diary" size={12} />
                                    </span>
                                {/if}
                            </button>
                        {/each}
                    </div>
                </div>

                <div class="history-detail-col">
                    {#if selectedHistoryItem}
                        <div class="detail-panel">
                            <div class="detail-head">
                                <h3 class="detail-title">{selectedHistoryItem.title}</h3>
                                <span class="status-badge status-{selectedHistoryItem.status}">{workspaceMessage(statusKeys[selectedHistoryItem.status])}</span>
                            </div>

                            <div class="detail-meta-grid">
                                <div class="meta-item">
                                    <span class="meta-label">{workspaceMessage("workspaces.diary.periodType")}</span>
                                    <span class="meta-value">{selectedHistoryItem.periodLabel}</span>
                                </div>
                                <div class="meta-item">
                                    <span class="meta-label">{selectedHistoryItem.period === "day" ? workspaceMessage("widget.tasks.date") : workspaceMessage("workspaces.diary.periodRange")}</span>
                                    <span class="meta-value">{selectedHistoryItem.dateOrRange}</span>
                                </div>
                                <div class="meta-item">
                                    <span class="meta-label">{workspaceMessage("workspaces.diary.targetDate")}</span>
                                    <span class="meta-value">{selectedHistoryItem.sortDate}</span>
                                </div>
                                <div class="meta-item">
                                    <span class="meta-label">{workspaceMessage("workspaces.diary.documentStatus")}</span>
                                    <span class="meta-value">{selectedHistoryItem.docId ? workspaceMessage("workspaces.diary.documentExists") : workspaceMessage("workspaces.diary.noDocument")}</span>
                                </div>
                            </div>

                            <div class="detail-actions">
                                {#if selectedHistoryItem.docId}
                                    <button type="button" class="btn-action" onclick={() => onOpen(selectedHistoryItem)}>{workspaceMessage("settings.open")}</button>
                                {/if}

                                {#if selectedHistoryItem.status === "not_created"}
                                    <span class="history-safe-hint">{workspaceMessage("workspaces.diary.missingPastReviewsAreOnlyCreatedManually")}</span>
                                {:else if selectedHistoryItem.status === "missing_template"}
                                    <button type="button" class="btn-action btn-warning" onclick={() => onAppendTemplate(selectedHistoryItem)}>{workspaceMessage("workspaces.diary.fillInTemplate2")}</button>
                                {:else if selectedHistoryItem.status === "pending"}
                                    <button type="button" class="btn-action btn-primary" onclick={() => onComplete(selectedHistoryItem, true)}>{workspaceMessage("workspaces.diary.markAsDone")}</button>
                                {:else if selectedHistoryItem.status === "completed"}
                                    <button type="button" class="btn-action" onclick={() => onComplete(selectedHistoryItem, false)}>{workspaceMessage("workspaces.diary.markAsPending")}</button>
                                {:else if selectedHistoryItem.status === "overdue"}
                                    <button type="button" class="btn-action btn-primary" onclick={() => onComplete(selectedHistoryItem, true)}>{workspaceMessage("workspaces.diary.markAsDone")}</button>
                                    <button type="button" class="btn-action" onclick={() => onSkip(selectedHistoryItem)}>{workspaceMessage("workspaces.diary.skipThisPeriod")}</button>
                                {:else if selectedHistoryItem.status === "skipped"}
                                    <button type="button" class="btn-action" onclick={() => onRestoreSkip(selectedHistoryItem)}>{workspaceMessage("workspaces.diary.undoSkip")}</button>
                                {/if}
                            </div>
                        </div>
                    {:else}
                        <WorkspaceEmptyState title={workspaceMessage("workspaces.diary.selectAnEntry")} description={workspaceMessage("workspaces.diary.selectAPastReviewOnTheLeft")} />
                    {/if}
                </div>
            </div>
        {/if}
    {/if}
</section>

<style>
    .review-panel {
        display: flex;
        flex-direction: column;
        gap: 16px;
    }

    h2 {
        margin: 0;
        font-size: 18px;
        font-weight: 700;
        color: var(--wk-ink);
        letter-spacing: -0.01em;
    }

    .review-summary-line {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 16px;
        padding: 0 2px 14px;
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-muted);
        border-bottom: 1px solid var(--wk-divider);
    }

    .summary-warn {
        color: var(--wk-primary);
        font-weight: 600;
    }

    .summary-danger {
        color: var(--wk-error);
        font-weight: 600;
    }

    /* period tabs */
    .period-tabs {
        display: inline-flex;
        width: fit-content;
        border: 1px solid var(--wk-border);
        border-radius: 8px;
        overflow: hidden;
        background: var(--wk-surface);
    }

    .period-tab {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 72px;
        border: none;
        border-right: 1px solid var(--wk-border);
        background: var(--wk-background);
        color: var(--wk-ink-secondary);
        padding: 7px 13px;
        font-size: var(--wk-text-sm);
        cursor: pointer;
        transition: background 0.12s;
    }

    .period-tab:last-child {
        border-right: none;
    }

    .period-tab:hover {
        background: color-mix(in srgb, var(--wk-primary) 6%, var(--wk-background));
    }

    .period-tab.active {
        background: var(--wk-primary);
        color: var(--b3-theme-on-primary);
    }

    .period-tab.active .status-badge {
        background: color-mix(in srgb, var(--b3-theme-on-primary) 20%, transparent);
        color: var(--b3-theme-on-primary);
        border-color: color-mix(in srgb, var(--b3-theme-on-primary) 30%, transparent);
    }

    .period-tab-label {
        font-weight: 600;
    }

    /* setting-card style */
    .setting-card {
        border: 1px solid var(--wk-border);
        border-radius: 10px;
        background: var(--wk-surface);
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .setting-card-title {
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--wk-ink);
        font-size: 14px;
        font-weight: 700;
    }

    .date-range {
        margin: 0;
        color: var(--wk-ink-muted);
        font-size: var(--wk-text-sm);
        font-variant-numeric: tabular-nums;
    }

    .not-due-hint {
        border: 1px solid var(--wk-border);
        border-radius: 8px;
        background: var(--wk-background);
        padding: 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
    }

    .not-due-hint p {
        margin: 0;
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-muted);
    }

    .card-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    .content-editor {
        border: 0;
        border-radius: 0;
        background: transparent;
        padding: 0;
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(260px, 32%);
        gap: 18px;
    }

    .content-editor-header {
        grid-column: 1 / -1;
        font-size: 13px;
        font-weight: 600;
        color: var(--wk-ink-secondary);
    }

    .content-loading {
        padding: 16px 0;
        text-align: center;
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-muted);
    }

    .content-error {
        padding: 12px 14px;
        border: 1px solid color-mix(in srgb, var(--wk-primary) 35%, transparent);
        border-radius: 7px;
        background: color-mix(in srgb, var(--wk-primary) 6%, transparent);
        font-size: 12px;
        color: var(--wk-primary);
    }

    .field-list {
        grid-column: 1;
        display: flex;
        flex-direction: column;
        gap: 12px;
        max-height: none;
        overflow: visible;
        padding: 2px 2px 6px;
    }

    .field-item {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .field-header {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .field-label {
        font-size: var(--wk-text-sm);
        font-weight: 600;
        color: var(--wk-ink-secondary);
    }

    .field-missing-hint {
        font-size: var(--wk-text-xs);
        color: var(--wk-primary);
    }

    .field-list textarea {
        resize: vertical;
        width: 100%;
        box-sizing: border-box;
        min-height: 120px;
        font-size: var(--wk-text-base);
        line-height: 1.7;
        border: 1px solid var(--wk-border-subtle);
        border-radius: var(--wk-radius-sm);
        background: var(--b3-theme-background);
        color: var(--wk-ink-secondary);
        padding: 8px 10px;
        font-family: inherit;
    }

    .field-list textarea:focus {
        border-color: var(--wk-primary);
        outline: none;
    }

    .content-actions {
        grid-column: 1;
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        padding-top: 4px;
    }

    .today-materials {
        grid-column: 2;
        grid-row: 2 / span 3;
        border: 1px solid var(--wk-border);
        border-radius: 8px;
        background: var(--wk-surface);
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .materials-header {
        font-size: 12px;
        font-weight: 600;
        color: var(--wk-ink-secondary);
    }

    .materials-stats {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    .stat-item {
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-muted);
        padding: 3px 8px;
        border-radius: 4px;
        background: var(--wk-background);
        border: 1px solid var(--wk-border);
    }

    .materials-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .btn-material {
        border: 1px solid var(--wk-border);
        border-radius: 6px;
        background: var(--wk-background);
        color: var(--wk-ink-secondary);
        padding: 5px 10px;
        font-size: 12px;
        cursor: pointer;
        transition: border-color 0.1s, color 0.1s;
    }

    .btn-material:hover {
        border-color: var(--wk-primary);
        color: var(--wk-primary);
    }

    @container (max-width: 760px) {
        .content-editor { grid-template-columns: 1fr; }
        .today-materials,
        .field-list,
        .content-actions { grid-column: 1; grid-row: auto; }
    }

    /* status badge */
    .status-badge {
        font-size: var(--wk-text-xs);
        padding: 2px 7px;
        border-radius: 999px;
        font-weight: 500;
        white-space: nowrap;
        flex-shrink: 0;
    }

    .status-badge.status-not_created    { background: color-mix(in srgb, var(--b3-theme-on-background) 6%, transparent); color: var(--wk-ink-secondary); border: 1px solid var(--wk-border); }
    .status-badge.status-missing_template { background: color-mix(in srgb, var(--wk-primary) 12%, transparent); color: var(--wk-primary); border: 1px solid color-mix(in srgb, var(--wk-primary) 35%, transparent); }
    .status-badge.status-pending        { background: color-mix(in srgb, var(--wk-primary) 12%, transparent); color: var(--wk-primary); border: 1px solid color-mix(in srgb, var(--wk-primary) 30%, transparent); }
    .status-badge.status-completed      { background: color-mix(in srgb, var(--wk-primary) 12%, transparent); color: var(--wk-primary); border: 1px solid color-mix(in srgb, var(--wk-primary) 30%, transparent); }
    .status-badge.status-overdue        { background: color-mix(in srgb, var(--wk-error) 8%, transparent); color: var(--wk-error); border: 1px solid color-mix(in srgb, var(--wk-error) 8%, transparent); }
    .status-badge.status-skipped        { background: color-mix(in srgb, var(--b3-theme-on-background) 6%, transparent); color: var(--wk-ink-secondary); border: 1px solid var(--wk-border); opacity: 0.7; }
    .status-badge.status-not_due        { background: color-mix(in srgb, var(--b3-theme-on-background) 4%, transparent); color: var(--wk-ink-secondary); border: 1px solid var(--wk-border); opacity: 0.55; }

    /* panel head + mode tabs */
    .panel-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
    }

    .mode-tabs {
        display: flex;
        gap: 0;
        border: 1px solid var(--wk-border);
        border-radius: 7px;
        overflow: hidden;
    }

    .mode-tabs button {
        border: none;
        background: var(--wk-background);
        color: var(--wk-ink-secondary);
        padding: 6px 14px;
        font-size: var(--wk-text-sm);
        cursor: pointer;
        transition: background 0.12s;
    }

    .mode-tabs button:hover {
        background: color-mix(in srgb, var(--wk-primary) 6%, var(--wk-background));
    }

    .mode-tabs button.active {
        background: var(--wk-primary);
        color: var(--b3-theme-on-primary);
    }

    /* buttons */
    button {
        border: 1px solid var(--wk-border);
        border-radius: 6px;
        background: var(--wk-background);
        color: var(--wk-ink);
        padding: 6px 10px;
        font-size: 12px;
        cursor: pointer;
        transition: border-color 0.1s, color 0.1s;
    }

    button:hover {
        border-color: var(--wk-primary);
        color: var(--wk-primary);
    }

    button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .btn-primary {
        border-color: var(--wk-primary);
        background: var(--wk-primary);
        color: var(--b3-theme-on-primary);
    }

    .btn-primary:hover:not(:disabled) {
        opacity: 0.88;
        color: var(--b3-theme-on-primary);
    }

    .btn-secondary {
        border: 1px solid var(--wk-border);
        background: var(--wk-background);
        color: var(--wk-ink);
    }

    .btn-secondary:hover:not(:disabled) {
        border-color: var(--wk-primary);
        color: var(--wk-primary);
    }

    .btn-warning {
        border-color: color-mix(in srgb, var(--wk-primary) 50%, transparent);
        color: var(--wk-primary);
    }

    .btn-warning:hover:not(:disabled) {
        border-color: var(--wk-primary);
        color: var(--wk-primary);
    }

    /* history toolbar */
    .history-toolbar {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
    }

    .filter-select {
        padding: 6px 10px;
        border: 1px solid var(--wk-border);
        border-radius: 7px;
        background: var(--wk-background);
        color: var(--wk-ink);
        font-size: var(--wk-text-sm);
        cursor: pointer;
    }

    .filter-count {
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-muted);
    }

    .history-empty-guide {
        border: 1px solid var(--wk-border);
        border-radius: 12px;
        background: var(--wk-surface);
        padding: 22px;
        display: flex;
        align-items: flex-start;
        gap: 14px;
        color: var(--wk-ink-secondary);
    }

    .history-empty-guide h3 {
        margin: 0 0 6px;
        font-size: 15px;
        font-weight: 700;
    }

    .history-empty-guide p {
        margin: 0;
        font-size: 13px;
        line-height: 1.6;
        opacity: 0.66;
    }

    .history-empty-actions {
        margin-left: auto;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: flex-end;
        flex-shrink: 0;
    }

    /* history layout */
    .history-layout {
        display: grid;
        grid-template-columns: minmax(280px, 380px) minmax(0, 1fr);
        gap: 16px;
        align-items: start;
        min-height: 400px;
    }

    .history-list-col {
        border: 1px solid var(--wk-border);
        border-radius: 10px;
        background: var(--wk-surface);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        max-height: 520px;
    }

    .list-label {
        font-size: 12px;
        font-weight: 600;
        color: var(--wk-ink-secondary);
        opacity: 0.45;
        padding: 10px 14px 8px;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        border-bottom: 1px solid var(--wk-border);
    }

    .history-list-scroll {
        overflow-y: auto;
        flex: 1;
        padding: 4px 8px 8px;
    }

    .history-list-item {
        display: flex;
        flex-direction: column;
        gap: 2px;
        width: 100%;
        border: none;
        border-radius: 8px;
        background: transparent;
        padding: 10px 12px;
        cursor: pointer;
        text-align: left;
        transition: background 0.12s;
        border-left: 3px solid transparent;
    }

    .history-list-item:hover {
        background: color-mix(in srgb, var(--wk-primary) 6%, transparent);
    }

    .history-list-item.selected {
        background: color-mix(in srgb, var(--wk-primary) 10%, transparent);
        border-left-color: var(--wk-primary);
    }

    .history-item-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }

    .history-item-period {
        font-size: var(--wk-text-sm);
        font-weight: 600;
        color: var(--wk-ink-muted);
    }

    .history-item-date {
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-muted);
    }

    .history-item-title {
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-muted);
    }

    .has-doc-mark {
        font-size: 12px;
        margin-top: 2px;
    }

    /* history list status accent */
    .history-list-item.status-overdue      { border-left-color: color-mix(in srgb, var(--wk-error) 50%, transparent); }
    .history-list-item.status-pending      { border-left-color: color-mix(in srgb, var(--wk-primary) 40%, transparent); }
    .history-list-item.status-missing_template { border-left-color: color-mix(in srgb, var(--wk-primary) 40%, transparent); }
    .history-list-item.status-overdue.selected      { border-left-color: var(--wk-primary); }
    .history-list-item.status-pending.selected      { border-left-color: var(--wk-primary); }
    .history-list-item.status-missing_template.selected { border-left-color: var(--wk-primary); }

    /* detail */
    .history-detail-col {
        border: 1px solid var(--wk-border);
        border-radius: 10px;
        background: var(--wk-surface);
        min-height: 200px;
    }

    .detail-panel {
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 16px;
    }

    .detail-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
    }

    .detail-title {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
        color: var(--wk-ink-secondary);
    }

    .detail-meta-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
    }

    .meta-item {
        border: 1px solid var(--wk-border);
        border-radius: 7px;
        background: var(--wk-background);
        padding: 6px 10px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .meta-label {
        font-size: 12px;
        color: var(--wk-ink-secondary);
        opacity: 0.5;
    }

    .meta-value {
        font-size: 12px;
        color: var(--wk-ink-secondary);
        word-break: break-all;
    }

    .detail-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        padding-top: 8px;
        border-top: 1px solid var(--wk-border);
    }

    .btn-action {
        border: 1px solid var(--wk-border);
        border-radius: 6px;
        background: var(--wk-background);
        color: var(--wk-ink);
        padding: 5px 10px;
        font-size: 12px;
        cursor: pointer;
    }

    .btn-action:hover:not(:disabled) {
        border-color: var(--wk-primary);
        color: var(--wk-primary);
    }

    .btn-action.btn-primary {
        border-color: var(--wk-primary);
        background: var(--wk-primary);
        color: var(--b3-theme-on-primary);
    }

    .btn-action.btn-primary:hover {
        opacity: 0.88;
        color: var(--b3-theme-on-primary);
    }

    .btn-action.btn-warning {
        border-color: color-mix(in srgb, var(--wk-primary) 50%, transparent);
        color: var(--wk-primary);
    }

    .btn-action.btn-warning:hover {
        border-color: var(--wk-primary);
        color: var(--wk-primary);
    }

    .history-safe-hint {
        font-size: 12px;
        color: var(--wk-ink-secondary);
        opacity: 0.55;
        align-self: center;
    }

    @container (max-width: 760px) {
        .review-summary-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .history-layout {
            grid-template-columns: 1fr;
        }

        .history-list-col {
            max-height: 300px;
        }

        .history-empty-guide {
            flex-direction: column;
        }

        .history-empty-actions {
            margin-left: 0;
            justify-content: flex-start;
        }

        .period-tabs {
            flex-wrap: wrap;
        }
    }
</style>
