<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { untrack } from "svelte";
    import type { VirtualElement } from "@floating-ui/dom";
    import type { EnhancedDiaryWorkspaceProject } from "../enhancedDiaryWorkspaceData";
    import type { EnhancedDiaryWorkspaceTaskSettings } from "../../enhancedDiaryTypes";
    import type { EnhancedDiaryWorkspaceTask } from "../enhancedDiaryWorkspaceTaskService";
    import {
        matchesWorkspaceTaskAnalyticsSelection,
        type WorkspaceTaskAnalyticsSelection,
    } from "../enhancedDiaryWorkspaceTaskAnalytics";
    import type {
        WorkspaceTaskCompletionScope,
        WorkspaceTaskRiskFilter,
        WorkspaceTaskScheduleFilter,
        WorkspaceTaskSortKey,
        WorkspaceTaskStatusFilter,
        WorkspaceTaskViewMode,
    } from "../enhancedDiaryWorkspaceNavigation";
    import {
        buildWorkspaceTaskViewModels,
        filterWorkspaceTaskModels,
        normalizeWorkspaceTaskTag,
        sortWorkspaceTaskModels,
        type WorkspaceTaskPriorityLevel,
        type WorkspaceTaskViewModel,
    } from "../enhancedDiaryWorkspaceTaskModel";
    import WorkspaceEmptyState from "./WorkspaceEmptyState.svelte";
    import WorkspaceTaskAgendaView from "./WorkspaceTaskAgendaView.svelte";
    import WorkspaceTaskAnalyticsView from "./WorkspaceTaskAnalyticsView.svelte";
    import WorkspaceTaskCalendarView from "./WorkspaceTaskCalendarView.svelte";
    import WorkspaceTaskDetail from "./WorkspaceTaskDetail.svelte";
    import WorkspaceTaskFloatingDetail from "./WorkspaceTaskFloatingDetail.svelte";
    import WorkspaceTaskGanttView from "./WorkspaceTaskGanttView.svelte";
    import WorkspaceTaskKanbanView from "./WorkspaceTaskKanbanView.svelte";
    import WorkspaceTaskListView from "./WorkspaceTaskListView.svelte";
    import WorkspaceTaskMatrixView from "./WorkspaceTaskMatrixView.svelte";
    import WorkspaceTaskToolbar, { completionScopeKeys, quickFilterKeys } from "./WorkspaceTaskToolbar.svelte";
    import WorkspaceTaskTimelineView from "./WorkspaceTaskTimelineView.svelte";
    const { t: workspaceMessage } = useI18n();

    type RiskFilter = "all" | "risk" | "stale" | "deadline" | "relation";
    type SourceKind = EnhancedDiaryWorkspaceTask["sourceKind"];
    type PreviewSource = "pointer" | "focus" | "click" | "keyboard";
    interface FloatingDetailController {
        show: (model: WorkspaceTaskViewModel, anchor: HTMLElement | VirtualElement, source: PreviewSource) => void;
        leavePointerTrigger: (taskId: string) => void;
        leaveFocusTrigger: (taskId: string) => void;
        close: () => void;
    }
    interface Props {
        tasks: EnhancedDiaryWorkspaceTask[];
        projectTargets?: EnhancedDiaryWorkspaceProject[];
        today?: string;
        taskSettings?: EnhancedDiaryWorkspaceTaskSettings;
        onCreate: () => void;
        onToggle: (task: EnhancedDiaryWorkspaceTask) => void | Promise<void>;
        onEdit: (task: EnhancedDiaryWorkspaceTask) => void;
        onDelete: (task: EnhancedDiaryWorkspaceTask) => void;
        onMigrate: (task: EnhancedDiaryWorkspaceTask) => void;
        onPostpone: (task: EnhancedDiaryWorkspaceTask, target: "tomorrow" | "nextWeek") => void | Promise<void>;
        onBatchComplete: (tasks: EnhancedDiaryWorkspaceTask[]) => void | Promise<void>;
        onBatchPostpone: (tasks: EnhancedDiaryWorkspaceTask[], target: "tomorrow" | "nextWeek") => void | Promise<void>;
        onOpenDoc: (docId?: string) => void;
        onOpenBlock: (blockId?: string) => void;
        onOpenProject?: (targetId: string) => void;
        initialStatusFilter?: WorkspaceTaskStatusFilter;
        initialCompletionScope?: WorkspaceTaskCompletionScope;
        initialQuickFilter?: WorkspaceTaskStatusFilter;
        initialTagFilter?: string;
        initialTags?: string[];
        initialDateFilter?: string;
        initialProjectFilter?: string;
        initialSelectedTaskBlockId?: string;
        initialView?: WorkspaceTaskViewMode;
        initialScheduleFilter?: WorkspaceTaskScheduleFilter;
        filterVersion?: number;
        selectVersion?: number;
        initialRiskFilter?: WorkspaceTaskRiskFilter;
    }

    let {
        tasks, projectTargets = [], today, taskSettings, onCreate, onToggle, onEdit, onDelete, onMigrate,
        onPostpone, onBatchComplete, onBatchPostpone, onOpenDoc, onOpenBlock, onOpenProject,
        initialStatusFilter = "active", initialCompletionScope, initialQuickFilter = "active", initialTagFilter = "", initialTags = [], initialDateFilter = "",
        initialProjectFilter = "", initialSelectedTaskBlockId = "", initialView = "list",
        initialScheduleFilter = "all", filterVersion = 0, selectVersion = 0, initialRiskFilter = "all",
    }: Props = $props();

    let search = $state("");
    let completionScope = $state<WorkspaceTaskCompletionScope>("active");
    let followsDefaultScope = true;
    let view = $state<WorkspaceTaskViewMode>("list");
    let sort = $state<WorkspaceTaskSortKey>("smart");
    let quickFilter = $state<WorkspaceTaskStatusFilter>("active");
    let projectTargetId = $state("");
    let selectedTags = $state<string[]>([]);
    let priorityLevels = $state<WorkspaceTaskPriorityLevel[]>([]);
    let schedule = $state<WorkspaceTaskScheduleFilter>("all");
    let sources = $state<SourceKind[]>([]);
    let risk = $state<RiskFilter>("all");
    let dateFilter = $state("");
    let analyticsFilter = $state<WorkspaceTaskAnalyticsSelection | null>(null);
    let selectedTaskId = $state("");
    let floatingTaskId = $state("");
    let floatingDetail = $state<FloatingDetailController | null>(null);
    let selectedTaskIds = $state<string[]>([]);
    let batchSelecting = $state(false);
    let appliedFilterVersion = $state(-1);
    let appliedSelectVersion = $state(-1);
    let completionScopeBeforeCalendar = $state<WorkspaceTaskCompletionScope | null>(null);
    let calendarCompletionScopeAutoApplied = $state(false);

    const defaultCompletionScope = $derived(taskSettings?.defaultCompletionScope ?? "active");
    const defaultScopeForView = $derived(
        view === "calendar" && taskSettings?.showCompletedInCalendar && defaultCompletionScope === "active"
            ? "all"
            : defaultCompletionScope,
    );
    const projectStatuses = $derived(new Map(projectTargets.map((project) => [project.targetId, project.status] as const)));
    const allModels = $derived(buildWorkspaceTaskViewModels(tasks, {
        today,
        projectStatuses,
        weekStartDay: taskSettings?.weekStartDay ?? 1,
    }));
    const tagOptions = $derived.by(() => {
        const seen = new Set<string>();
        const result: string[] = [];
        tasks.flatMap((task) => task.tags).forEach((raw) => {
            const tag = normalizeWorkspaceTaskTag(raw); const key = tag.toLocaleLowerCase();
            if (tag && !seen.has(key)) { seen.add(key); result.push(tag); }
        });
        return result.sort((a, b) => a.localeCompare(b, "zh-CN"));
    });

    function applyStatusFilter(status: WorkspaceTaskStatusFilter): void {
        if (status === "completed") { completionScope = "completed"; quickFilter = "active"; }
        else if (status === "all") { completionScope = "all"; quickFilter = "active"; }
        else { completionScope = "active"; quickFilter = status; }
    }

    function closeFloatingTask(): void {
        floatingDetail?.close();
        floatingTaskId = "";
    }
    function showFloatingTask(model: WorkspaceTaskViewModel, anchor: HTMLElement | VirtualElement, source: PreviewSource): void {
        floatingDetail?.show(model, anchor, source);
    }
    function leaveFloatingTaskPointer(model: WorkspaceTaskViewModel): void {
        floatingDetail?.leavePointerTrigger(model.task.blockId);
    }
    function leaveFloatingTaskFocus(model: WorkspaceTaskViewModel): void {
        floatingDetail?.leaveFocusTrigger(model.task.blockId);
    }

    function initializeCalendarCompletionScope(): void {
        completionScopeBeforeCalendar = null;
        calendarCompletionScopeAutoApplied = false;
        if (view !== "calendar") return;
        completionScopeBeforeCalendar = completionScope;
        if (taskSettings?.showCompletedInCalendar && completionScope === "active") {
            completionScope = "all";
            calendarCompletionScopeAutoApplied = true;
        }
    }

    function handleViewChange(nextView: WorkspaceTaskViewMode): void {
        if (nextView === view) return;
        closeFloatingTask();
        const previousView = view;
        if (previousView === "calendar" && nextView !== "calendar") {
            if (calendarCompletionScopeAutoApplied
                && completionScope === "all"
                && completionScopeBeforeCalendar) {
                completionScope = completionScopeBeforeCalendar;
            }
            completionScopeBeforeCalendar = null;
            calendarCompletionScopeAutoApplied = false;
        }
        view = nextView;
        if (previousView !== "calendar" && nextView === "calendar") {
            completionScopeBeforeCalendar = completionScope;
            if (taskSettings?.showCompletedInCalendar && completionScope === "active") {
                completionScope = "all";
                calendarCompletionScopeAutoApplied = true;
            }
        }
    }

    function handleCompletionScopeChange(nextScope: WorkspaceTaskCompletionScope): void {
        closeFloatingTask();
        followsDefaultScope = false;
        completionScope = nextScope;
        selectedTaskIds = [];
        if (view === "calendar" && calendarCompletionScopeAutoApplied) {
            completionScopeBeforeCalendar = null;
            calendarCompletionScopeAutoApplied = false;
        }
    }

    function handleQuickFilterChange(nextFilter: WorkspaceTaskStatusFilter): void {
        closeFloatingTask();
        followsDefaultScope = false;
        quickFilter = nextFilter;
        completionScope = "active";
        if (view === "calendar" && calendarCompletionScopeAutoApplied) {
            completionScopeBeforeCalendar = null;
            calendarCompletionScopeAutoApplied = false;
        }
    }

    function applyExternalFilters(): void {
        closeFloatingTask();
        followsDefaultScope = filterVersion === 0;
        if (followsDefaultScope && taskSettings) {
            completionScope = taskSettings.defaultCompletionScope;
            quickFilter = "active";
            sort = taskSettings.defaultSort;
            view = taskSettings.defaultView;
        } else {
            if (initialCompletionScope) {
                completionScope = initialCompletionScope;
                quickFilter = initialQuickFilter;
            } else applyStatusFilter(initialStatusFilter);
            view = initialView;
        }
        initializeCalendarCompletionScope();
        selectedTags = (initialTags.length ? initialTags : initialTagFilter ? [initialTagFilter] : [])
            .map(normalizeWorkspaceTaskTag).filter(Boolean);
        projectTargetId = initialProjectFilter;
        schedule = initialScheduleFilter;
        dateFilter = initialDateFilter;
        risk = initialRiskFilter === "project" ? "relation" : initialRiskFilter;
        analyticsFilter = null;
        sources = [];
        selectedTaskIds = [];
        batchSelecting = false;
    }

    $effect(() => {
        if (filterVersion === appliedFilterVersion) return;
        appliedFilterVersion = filterVersion;
        applyExternalFilters();
    });
    $effect(() => {
        const expectedScope = defaultScopeForView;
        untrack(() => {
            if (!followsDefaultScope || completionScope === expectedScope) return;
            completionScope = defaultCompletionScope;
            initializeCalendarCompletionScope();
        });
    });
    $effect(() => {
        if (selectVersion === appliedSelectVersion) return;
        appliedSelectVersion = selectVersion;
        if (initialSelectedTaskBlockId) selectedTaskId = initialSelectedTaskBlockId;
    });

    const filteredModels = $derived.by(() => {
        let result = filterWorkspaceTaskModels(allModels, {
            completionScope, search, projectTargetId, tags: selectedTags, priorityLevels, schedule, sources, risk,
        });
        if (dateFilter) result = result.filter((model) =>
            model.task.sourceDate === dateFilter
            || model.validStartDate === dateFilter
            || model.validDeadline === dateFilter
            || (!!model.validStartDate && !!model.validDeadline && !model.hasInvalidRange
                && model.validStartDate <= dateFilter && dateFilter <= model.validDeadline)
        );
        if (quickFilter !== "active" && quickFilter !== "all") result = result.filter((model) => {
            if (quickFilter === "today") return model.task.isTodayTask;
            if (quickFilter === "overdue") return model.isOverdue;
            if (quickFilter === "migrate") return model.task.shouldMigrate;
            if (quickFilter === "high") return model.priorityLevel >= 3;
            if (quickFilter === "unscheduled") return model.isUnscheduled;
            if (quickFilter === "relation") return model.relationNeedsAttention;
            if (quickFilter === "new") return model.task.sourceKind === "new";
            if (quickFilter === "migrated") return model.task.sourceKind === "migrated";
            return true;
        });
        if (analyticsFilter) result = result.filter((model) =>
            matchesWorkspaceTaskAnalyticsSelection(model, analyticsFilter!)
        );
        return sortWorkspaceTaskModels(result, sort);
    });
    const selectedModel = $derived(filteredModels.find((model) => model.task.blockId === selectedTaskId) || null);
    const selectedBatchModels = $derived(filteredModels.filter((model) => selectedTaskIds.includes(model.task.blockId)));
    const activeCount = $derived(allModels.filter((model) => !model.task.completed).length);
    const completedCount = $derived(allModels.filter((model) => model.task.completed).length);
    const todayCount = $derived(allModels.filter((model) => !model.task.completed && model.task.isTodayTask).length);
    const overdueCount = $derived(allModels.filter((model) => model.isOverdue).length);
    const migrateCount = $derived(allModels.filter((model) => model.task.shouldMigrate).length);
    const highPriorityCount = $derived(allModels.filter((model) => !model.task.completed && model.priorityLevel >= 3).length);
    const unscheduledCount = $derived(allModels.filter((model) => !model.task.completed && model.isUnscheduled).length);
    const relationCount = $derived(allModels.filter((model) => !model.task.completed && model.relationNeedsAttention).length);
    const filterCount = $derived((projectTargetId ? 1 : 0) + selectedTags.length + priorityLevels.length + sources.length + (schedule !== "all" ? 1 : 0) + (risk !== "all" ? 1 : 0));

    const activeQuickFilterKey = $derived(quickFilterKeys[quickFilter]);
    const activeQuickFilterLabel = $derived(activeQuickFilterKey ? workspaceMessage(activeQuickFilterKey) : undefined);
    const activeFilterCount = $derived(filterCount + [
        search.trim(), activeQuickFilterLabel, completionScope !== defaultScopeForView, dateFilter, analyticsFilter,
    ].filter(Boolean).length);
    const canViewActive = $derived(activeCount > 0 && completionScope !== "active");

    $effect(() => {
        const ids = new Set(filteredModels.map((model) => model.task.blockId));
        const nextSelectedTaskIds = selectedTaskIds.filter((id) => ids.has(id));
        if (nextSelectedTaskIds.length !== selectedTaskIds.length) {
            selectedTaskIds = nextSelectedTaskIds;
        }
        if (view === "list" && (!selectedTaskId || !ids.has(selectedTaskId))) selectedTaskId = filteredModels[0]?.task.blockId || "";
        if (floatingTaskId && !ids.has(floatingTaskId)) closeFloatingTask();
    });

    function addTagFilter(tag: string): void {
        closeFloatingTask();
        const normalized = normalizeWorkspaceTaskTag(tag);
        if (normalized && !selectedTags.some((value) => value.toLocaleLowerCase() === normalized.toLocaleLowerCase())) selectedTags = [...selectedTags, normalized];
    }
    function priorityFilterLabel(level: WorkspaceTaskPriorityLevel): string {
        return [workspaceMessage("widget.tasks.none"), workspaceMessage("settings.low"), workspaceMessage("settings.medium"), workspaceMessage("settings.high"), workspaceMessage("widget.tasks.urgent")][level];
    }
    function scheduleFilterLabel(value: WorkspaceTaskScheduleFilter): string {
        return ({ range: workspaceMessage("workspaces.diary.startAndDueDates"), start_only: workspaceMessage("workspaces.diary.startDateOnly"), deadline_only: workspaceMessage("workspaces.diary.dueDateOnly"), unscheduled: workspaceMessage("workspaces.diary.unscheduled"), invalid: workspaceMessage("workspaces.diary.dateIssues") } as Record<string, string>)[value] || value;
    }
    function riskFilterLabel(value: RiskFilter): string {
        return ({ risk: workspaceMessage("workspaces.diary.highRisk"), stale: workspaceMessage("workspaces.diary.stalled"), deadline: workspaceMessage("workspaces.diary.deadlineAtRisk"), relation: workspaceMessage("workspaces.diary.checkProjectLink") } as Record<string, string>)[value] || value;
    }
    function clearAdvancedFilters(): void {
        closeFloatingTask();
        projectTargetId = ""; selectedTags = []; priorityLevels = []; schedule = "all"; sources = []; risk = "all"; analyticsFilter = null;
    }
    function resetCompletionScope(): void {
        followsDefaultScope = true;
        completionScope = defaultCompletionScope;
        selectedTaskIds = [];
        initializeCalendarCompletionScope();
    }
    function resetAllTaskFilters(): void {
        search = "";
        clearAdvancedFilters();
        dateFilter = "";
        quickFilter = "active";
        resetCompletionScope();
    }
    function toggleBatchModel(model: WorkspaceTaskViewModel): void {
        const id = model.task.blockId;
        selectedTaskIds = selectedTaskIds.includes(id) ? selectedTaskIds.filter((value) => value !== id) : [...selectedTaskIds, id];
    }
    function openProject(id: string): void { closeFloatingTask(); onOpenProject?.(id); }
    function updateTaskControls(update: () => void): void { closeFloatingTask(); update(); }
    function handleTaskToggle(model: WorkspaceTaskViewModel): void | Promise<void> { closeFloatingTask(); return onToggle(model.task); }
    function handleToggleBatch(): void { closeFloatingTask(); batchSelecting = !batchSelecting; selectedTaskIds = []; }
    function handleWindowPointerDown(event: PointerEvent): void {
        if (!floatingTaskId) return;
        const target = event.target;
        if (target instanceof Element && target.closest(".task-preview-trigger, .task-floating-detail")) return;
        closeFloatingTask();
    }
    function handleAnalyticsSelect(selection: WorkspaceTaskAnalyticsSelection): void {
        analyticsFilter = selection;
        handleViewChange("list");
    }
</script>

<svelte:window onpointerdown={handleWindowPointerDown} />

<section class="task-panel">
    <header class="page-heading">
        <h2>{workspaceMessage("widget.time.task")}</h2>
        <button type="button" class="wk-btn wk-btn-primary" onclick={onCreate}>{workspaceMessage("workspaces.diary.newTask")}</button>
    </header>
    <WorkspaceTaskToolbar
        {search} {completionScope} {view} {sort} {quickFilter} {activeCount} {completedCount}
        totalCount={allModels.length} {todayCount} {overdueCount} {migrateCount} {highPriorityCount} {unscheduledCount} {relationCount} projects={projectTargets}
        {tagOptions} {projectTargetId} {selectedTags} {priorityLevels} {schedule} {sources} {risk} {filterCount} hasActiveFilters={activeFilterCount > 0} {batchSelecting}
        onSearchChange={(value) => updateTaskControls(() => (search = value))} onCompletionScopeChange={handleCompletionScopeChange}
        onViewChange={handleViewChange} onSortChange={(value) => updateTaskControls(() => (sort = value))}
        onQuickFilterChange={handleQuickFilterChange}
        onProjectChange={(value) => updateTaskControls(() => (projectTargetId = value))} onTagsChange={(value) => updateTaskControls(() => (selectedTags = value))}
        onPrioritiesChange={(value) => updateTaskControls(() => (priorityLevels = value))} onScheduleChange={(value) => updateTaskControls(() => (schedule = value))}
        onSourcesChange={(value) => updateTaskControls(() => (sources = value))}
        onRiskChange={(value) => updateTaskControls(() => (risk = value))} onClearFilters={resetAllTaskFilters}
        onToggleBatch={handleToggleBatch}
    />

    {#if activeFilterCount}
        <div class="active-filters" role="group" aria-label={workspaceMessage("workspaces.diary.activeFilters")}>
            {#if search.trim()}
                <button type="button" title={search.trim()} aria-label={workspaceMessage("workspaces.diary.removeSearch", { value1: String(search.trim()) })}
                    onclick={() => updateTaskControls(() => (search = ""))}>{workspaceMessage("workspaces.diary.search")}{search.trim()} ×</button>
            {/if}
            {#if activeQuickFilterLabel}
                <button type="button" aria-label={workspaceMessage("workspaces.diary.removeFilter", { value1: String(activeQuickFilterLabel) })}
                    onclick={() => updateTaskControls(() => (quickFilter = "active"))}>{activeQuickFilterLabel} ×</button>
            {/if}
            {#if completionScope !== defaultScopeForView}
                <button type="button" aria-label={workspaceMessage("workspaces.diary.removeCompletionFilter", { value1: String(workspaceMessage(completionScopeKeys[completionScope])) })}
                    onclick={() => updateTaskControls(resetCompletionScope)}>{workspaceMessage(completionScopeKeys[completionScope])} ×</button>
            {/if}
            {#if projectTargetId}<button type="button" onclick={() => updateTaskControls(() => (projectTargetId = ""))}>{workspaceMessage("workspaces.diary.project")}{projectTargetId === "__none__" ? workspaceMessage("workspaces.diary.unlinked") : projectTargets.find((project) => project.targetId === projectTargetId)?.name || projectTargetId} ×</button>{/if}
            {#each selectedTags as tag}<button type="button" onclick={() => updateTaskControls(() => (selectedTags = selectedTags.filter((value) => value !== tag)))}>#{tag}# ×</button>{/each}
            {#each priorityLevels as level}<button type="button" onclick={() => updateTaskControls(() => (priorityLevels = priorityLevels.filter((value) => value !== level)))}>{workspaceMessage("workspaces.review.priority")}{priorityFilterLabel(level)} ×</button>{/each}
            {#if sources.length}<button type="button" onclick={() => updateTaskControls(() => (sources = []))}>{workspaceMessage("workspaces.diary.source")}{sources.map((source) => source === "new" ? workspaceMessage("workspaces.diary.addedToday") : source === "migrated" ? workspaceMessage("workspaces.diary.carriedOverToday") : workspaceMessage("workspaces.diary.pastTasks")).join("、")} ×</button>{/if}
            {#if schedule !== "all"}<button type="button" onclick={() => updateTaskControls(() => (schedule = "all"))}>{workspaceMessage("workspaces.diary.schedule3")}{scheduleFilterLabel(schedule)} ×</button>{/if}
            {#if risk !== "all"}<button type="button" onclick={() => updateTaskControls(() => (risk = "all"))}>{workspaceMessage("workspaces.diary.risk2")}{riskFilterLabel(risk)} ×</button>{/if}
            {#if dateFilter}<button type="button" onclick={() => updateTaskControls(() => (dateFilter = ""))}>{workspaceMessage("workspaces.diary.date")}{dateFilter} ×</button>{/if}
            {#if analyticsFilter}<button type="button" onclick={() => updateTaskControls(() => (analyticsFilter = null))}>{analyticsFilter.label || analyticsFilter.key} ×</button>{/if}
            <button type="button" class="clear-all" onclick={resetAllTaskFilters}>{workspaceMessage("workspaces.diary.clearAll")}</button>
        </div>
    {/if}

    {#if batchSelecting}
        <div class="batch-bar"><strong>{workspaceMessage("settings.selected")} {selectedBatchModels.length} {workspaceMessage("workspaces.diary.items")}</strong><button type="button" onclick={() => (selectedTaskIds = filteredModels.map((model) => model.task.blockId))}>{workspaceMessage("workspaces.diary.selectAllVisibleResults")}</button><button type="button" onclick={() => (selectedTaskIds = [])}>{workspaceMessage("settings.clear")}</button><button type="button" disabled={!selectedBatchModels.some((model) => !model.task.completed)} onclick={() => onBatchComplete(selectedBatchModels.filter((model) => !model.task.completed).map((model) => model.task))}>{workspaceMessage("workspaces.diary.completeSelected")}</button><button type="button" disabled={selectedBatchModels.length === 0} onclick={() => onBatchPostpone(selectedBatchModels.map((model) => model.task), "tomorrow")}>{workspaceMessage("workspaces.diary.postponeToTomorrow")}</button><button type="button" disabled={selectedBatchModels.length === 0} onclick={() => onBatchPostpone(selectedBatchModels.map((model) => model.task), "nextWeek")}>{workspaceMessage("workspaces.diary.postponeToNextWeek")}</button></div>
    {/if}

    {#if allModels.length === 0}
        <WorkspaceEmptyState title={workspaceMessage("widget.tasks.noTasks")} actionLabel={workspaceMessage("workspaces.diary.newTask")} onAction={onCreate} />
    {:else if filteredModels.length === 0}
        {#if activeFilterCount}
            <WorkspaceEmptyState title={workspaceMessage("widget.tasks.noTasksMatchTheFilters")} actionLabel={workspaceMessage("workspaces.diary.clearFilters")} onAction={resetAllTaskFilters} />
        {:else}
            <WorkspaceEmptyState
                title={workspaceMessage("workspaces.diary.noTasks", { value1: String(workspaceMessage(completionScopeKeys[completionScope])) })}
                actionLabel={canViewActive ? workspaceMessage("workspaces.diary.viewToDoTasks") : completionScope !== "all" ? workspaceMessage("workspaces.diary.viewAll") : undefined}
                onAction={() => handleCompletionScopeChange(canViewActive ? "active" : "all")}
                secondaryActionLabel={canViewActive && completionScope !== "all" ? workspaceMessage("workspaces.diary.viewAll") : undefined}
                onSecondaryAction={() => handleCompletionScopeChange("all")}
            />
        {/if}
    {:else if view === "list"}
        <div class="list-layout"><div class="list-master-pane"><WorkspaceTaskListView models={filteredModels} {completionScope} {selectedTaskId} {batchSelecting} {selectedTaskIds} onSelect={(model) => (selectedTaskId = model.task.blockId)} onToggle={handleTaskToggle} onBatchToggle={toggleBatchModel} onTagClick={addTagFilter} onProjectClick={openProject} /></div><div class="list-detail-pane"><WorkspaceTaskDetail model={selectedModel} onEdit={() => selectedModel && onEdit(selectedModel.task)} onToggle={() => selectedModel && onToggle(selectedModel.task)} onDelete={() => selectedModel && onDelete(selectedModel.task)} onMigrate={() => selectedModel && onMigrate(selectedModel.task)} onPostpone={(target) => selectedModel && onPostpone(selectedModel.task, target)} onOpenBlock={() => onOpenBlock(selectedModel?.task.blockId)} onOpenDoc={() => onOpenDoc(selectedModel?.task.sourceDocId)} onOpenProject={openProject} onTagClick={addTagFilter} /></div></div>
    {:else if view === "kanban"}
        <WorkspaceTaskKanbanView models={filteredModels} selectedTaskId={floatingTaskId} onSelect={() => undefined} onToggle={handleTaskToggle} onTagClick={addTagFilter} onProjectClick={openProject} onPreview={showFloatingTask} onPreviewPointerLeave={leaveFloatingTaskPointer} onPreviewFocusLeave={leaveFloatingTaskFocus} />
    {:else if view === "agenda"}
        <WorkspaceTaskAgendaView models={filteredModels} selectedTaskId={floatingTaskId} onSelect={() => undefined} onToggle={handleTaskToggle} onTagClick={addTagFilter} onProjectClick={openProject} onPreview={showFloatingTask} onPreviewPointerLeave={leaveFloatingTaskPointer} onPreviewFocusLeave={leaveFloatingTaskFocus} />
    {:else if view === "calendar"}
        <WorkspaceTaskCalendarView models={filteredModels} today={today || ""} weekStartDay={taskSettings?.weekStartDay ?? 1} onSelect={() => undefined} onToggle={handleTaskToggle} onPreview={showFloatingTask} onPreviewPointerLeave={leaveFloatingTaskPointer} onPreviewFocusLeave={leaveFloatingTaskFocus} />
    {:else if view === "timeline"}
        <WorkspaceTaskTimelineView models={filteredModels} today={today || ""} onSelect={() => undefined} onPreview={showFloatingTask} onPreviewPointerLeave={leaveFloatingTaskPointer} onPreviewFocusLeave={leaveFloatingTaskFocus} />
    {:else if view === "gantt"}
        <WorkspaceTaskGanttView models={filteredModels} today={today || ""} onSelect={() => undefined} onOpenProject={openProject} onPreview={showFloatingTask} onPreviewPointerLeave={leaveFloatingTaskPointer} onPreviewFocusLeave={leaveFloatingTaskFocus} />
    {:else if view === "matrix"}
        <WorkspaceTaskMatrixView models={filteredModels} importanceThreshold={taskSettings?.matrixImportanceThreshold || 3} urgencyDays={taskSettings?.matrixUrgencyDays || 3} selectedTaskId={floatingTaskId} onSelect={() => undefined} onToggle={handleTaskToggle} onTagClick={addTagFilter} onProjectClick={openProject} onPreview={showFloatingTask} onPreviewPointerLeave={leaveFloatingTaskPointer} onPreviewFocusLeave={leaveFloatingTaskFocus} />
    {:else}
        <WorkspaceTaskAnalyticsView models={filteredModels} onSelect={handleAnalyticsSelect} />
    {/if}
    <WorkspaceTaskFloatingDetail bind:this={floatingDetail} onActiveChange={(taskId) => (floatingTaskId = taskId)} onEdit={(model) => onEdit(model.task)} onToggle={(model) => onToggle(model.task)} onDelete={(model) => onDelete(model.task)} onMigrate={(model) => onMigrate(model.task)} onPostpone={(model, target) => onPostpone(model.task, target)} onOpenBlock={(model) => onOpenBlock(model.task.blockId)} onOpenDoc={(model) => onOpenDoc(model.task.sourceDocId)} onOpenProject={openProject} onTagClick={addTagFilter} />
</section>

<style>
    .task-panel { container-type: inline-size; display: grid; gap: 14px; min-width: 0; }
    .page-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .page-heading h2 { margin: 0; color: var(--wk-ink); font-size: 20px; }
    .page-heading .wk-btn { flex-shrink: 0; }
    .active-filters, .batch-bar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        color: var(--wk-ink-secondary);
        font-size: var(--wk-text-sm);
    }
    .batch-bar { padding: 8px 10px; border: 1px solid var(--wk-border-light); border-radius: var(--wk-radius-sm); }
    .active-filters button, .batch-bar button {
        min-height: 28px;
        max-width: 100%;
        padding: 3px 9px;
        border: 0;
        border-radius: var(--wk-radius-sm);
        background: var(--wk-surface-3);
        color: var(--wk-ink-secondary);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        cursor: pointer;
    }
    .active-filters button:hover, .batch-bar button:hover:not(:disabled) { background: var(--wk-primary-subtle); color: var(--wk-ink); }
    .active-filters .clear-all { background: transparent; color: var(--wk-primary); }
    .batch-bar button:disabled { opacity: .45; cursor: default; }
    .list-layout { display: grid; grid-template-columns: minmax(0, .94fr) minmax(360px, 1.06fr); align-items: start; gap: 12px; min-width: 0; }
    .list-master-pane, .list-detail-pane { min-width: 0; }
    .list-detail-pane { position: sticky; top: 12px; max-height: calc(100vh - 24px); overflow: auto; overscroll-behavior: contain; }
    @container (max-width: 900px) { .list-layout { grid-template-columns: 1fr; } .list-detail-pane { position: static; max-height: none; overflow: visible; } }
    @container (max-width: 520px) { .page-heading { align-items: stretch; flex-direction: column; } .page-heading .wk-btn { align-self: flex-start; } }
</style>
