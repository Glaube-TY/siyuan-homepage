<script lang="ts">
    const translate = useI18n().t;
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount, onDestroy } from "svelte";
    import { showMessage } from "siyuan";
    import { isEnhancedDiaryProjectStorageReady, type EnhancedDiaryConfig } from "../../enhancedDiaryTypes";
    import type { EnhancedDiaryProjectIndexPayload } from "../../enhancedDiaryProjectTypes";
    import {
        isEnhancedDiaryProjectActiveBranch,
        isEnhancedDiaryProjectEffectivelyActive,
        isEnhancedDiaryProjectEffectivelyArchived,
        resolveEnhancedDiaryProjectTarget,
    } from "../../enhancedDiaryProjectIndex";
    import {
        createEnhancedDiaryRootProject,
        createEnhancedDiarySubproject,
        EnhancedDiaryProjectCreatedButNotVerifiedError,
        loadEnhancedDiaryProjectIndexForWorkspace,
    } from "../enhancedDiaryWorkspaceProjectService";
    import { moveEnhancedDiarySubproject } from "../enhancedDiaryWorkspaceProjectMove";
    import { openProjectMoveDialog } from "../enhancedDiaryWorkspaceDialogs";
    import { rebuildEnhancedDiaryProjectIndex } from "../../enhancedDiaryProjectIndex";
    import {
        loadEnhancedDiaryProjectContent,
        loadEnhancedDiaryProjectOverviewSnapshot,
        saveEnhancedDiaryProjectContent,
        type EnhancedDiaryProjectContentField,
        type EnhancedDiaryProjectOverviewSnapshot,
    } from "../enhancedDiaryWorkspaceProjectContent";
    import WorkspaceProjectPicker from "./WorkspaceProjectPicker.svelte";
    import WorkspaceProjectTaskList from "./WorkspaceProjectTaskList.svelte";
    import WorkspaceProjectRecordList from "./WorkspaceProjectRecordList.svelte";
    import WorkspaceProjectOverview from "./WorkspaceProjectOverview.svelte";
    import WorkspaceProjectTimeline from "./WorkspaceProjectTimeline.svelte";
    import WorkspaceProjectIcon from "./WorkspaceProjectIcon.svelte";
    import WorkspaceEmptyState from "./WorkspaceEmptyState.svelte";
    import type { EnhancedDiaryWorkspaceTask } from "../enhancedDiaryWorkspaceTaskService";
    import { readEnhancedDiaryProjectRecordIndex, type EnhancedDiaryProjectRecordIndexItem } from "../../enhancedDiaryProjectRecordIndex";
    import {
        analyzeEnhancedDiaryProject,
        filterProjectRecords,
        filterProjectTasks,
        type ProjectRecordViewFilter,
        type ProjectTaskViewFilter,
        type ProjectTimelineRange,
        type ProjectTimelineTypeFilter,
    } from "../enhancedDiaryWorkspaceProjectAnalytics";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        config: EnhancedDiaryConfig;
        onOpenDoc?: (docId: string) => void;
        tasks?: EnhancedDiaryWorkspaceTask[];
        onOpenBlock?: (blockId: string) => void;
        initialTargetId?: string;
        selectVersion?: number;
        workspaceMutationVersion?: number;
        taskManagementEnabled?: boolean;
        onCreateTask?: (targetId: string) => void;
        onOpenTaskCenter?: (targetId: string) => void;
        onEditTask?: (task: EnhancedDiaryWorkspaceTask) => void;
        onToggleTask?: (task: EnhancedDiaryWorkspaceTask) => void | Promise<void>;
        onDeleteTask?: (task: EnhancedDiaryWorkspaceTask) => void;
        onCreateRecord?: (targetId: string) => void;
        onEditRecord?: (record: EnhancedDiaryProjectRecordIndexItem) => void | Promise<void>;
        onDeleteRecord?: (record: EnhancedDiaryProjectRecordIndexItem) => void | Promise<void>;
        onConvertRecordToTask?: (record: EnhancedDiaryProjectRecordIndexItem) => void | Promise<void>;
        onArchiveProject?: (targetId: string) => void;
        onRestoreProject?: (targetId: string) => void;
        onProjectMoved?: () => void | Promise<void>;
    }
    let {
        config, onOpenDoc, tasks = [], onOpenBlock, initialTargetId = "", selectVersion = 0,
        workspaceMutationVersion = 0, taskManagementEnabled = true,
        onCreateTask, onOpenTaskCenter, onEditTask, onToggleTask, onDeleteTask,
        onCreateRecord, onEditRecord, onDeleteRecord, onConvertRecordToTask,
        onArchiveProject, onRestoreProject, onProjectMoved,
    }: Props = $props();

    const EMPTY_INDEX: EnhancedDiaryProjectIndexPayload = {
        version: 1, updatedAt: "", containerSignature: "", complete: false, roots: {}, nodes: {},
    };
    const FIELDS: EnhancedDiaryProjectContentField[] = ["项目概览", "项目目标", "当前重点", "阶段总结", "最终总结"];
    const EMPTY_SNAPSHOT: EnhancedDiaryProjectOverviewSnapshot = { overview: "", goal: "", focus: "" };
    let index = $state<EnhancedDiaryProjectIndexPayload>(EMPTY_INDEX);
    let loading = $state(true);
    let busy = $state(false);
    let alive = true;
    let refreshGeneration = 0;
    let error = $state("");
    let selectedTargetId = $state("");
    let createMode = $state<"" | "root" | "child">("");
    let projectName = $state("");
    let overview = $state("");
    let goal = $state("");
    let focus = $state("");
    let activeField = $state<EnhancedDiaryProjectContentField>("项目概览");
    let fieldContent = $state("");
    let fieldHistory = $state("");
    let contentLoading = $state(false);
    let overviewSnapshot = $state<EnhancedDiaryProjectOverviewSnapshot>(EMPTY_SNAPSHOT);
    let recordItems = $state<EnhancedDiaryProjectRecordIndexItem[]>([]);
    let detailTab = $state<"overview" | "tasks" | "records" | "timeline" | "content">("overview");
    let taskViewFilter = $state<ProjectTaskViewFilter>("all");
    let recordViewFilter = $state<ProjectRecordViewFilter>("all");
    let timelineTypeFilter = $state<ProjectTimelineTypeFilter>("all");
    let timelineRange = $state<ProjectTimelineRange>("30");
    let timelineDateFilter = $state("");
    let aggregateMode: "all" | "direct" = $state("all");
    let relatedTagFilter = $state("");
    let appliedSelectVersion = $state(0);
    let appliedMutationVersion = $state(0);
    let filterPopoverOpen = $state(false);
    let filterButtonRef = $state<HTMLButtonElement | null>(null);
    let filterPopoverRef = $state<HTMLDivElement | null>(null);
    let projectLifecycleFilter = $state<"active" | "archived" | "all">("active");

    const selectedTarget = $derived(resolveEnhancedDiaryProjectTarget(index, selectedTargetId));
    const selectedRootId = $derived(selectedTarget?.rootProjectId || "");
    const selectedArchived = $derived(isEnhancedDiaryProjectEffectivelyArchived(index, selectedTargetId));
    const selectedUnderArchivedAncestor = $derived(selectedArchived && selectedTarget?.status === "active");
    const canMoveSelected = $derived(selectedTarget?.kind === "node" && selectedTarget.valid &&
        isEnhancedDiaryProjectEffectivelyActive(index, selectedTarget.id));
    const storageReady = $derived(isEnhancedDiaryProjectStorageReady(config.projectStorage));
    function directTargetMatchesSelectedLifecycle(projectTargetId: string | undefined): boolean {
        if (!projectTargetId || !selectedTarget) return false;
        if (selectedTarget.status === "archived") return true;
        return isEnhancedDiaryProjectActiveBranch(index, projectTargetId, selectedTarget.id);
    }
    const relatedTasksBase = $derived(tasks.filter((task) => selectedTargetId &&
        directTargetMatchesSelectedLifecycle(task.projectTargetId) &&
        (aggregateMode === "direct" ? task.projectTargetId === selectedTargetId : task.projectTargetId === selectedTargetId || task.projectAncestorTargetIds?.includes(selectedTargetId))));
    const relatedRecordsBase = $derived(recordItems.filter((record) => selectedTargetId &&
        directTargetMatchesSelectedLifecycle(record.projectTargetId) &&
        (aggregateMode === "direct" ? record.projectTargetId === selectedTargetId : record.projectTargetId === selectedTargetId || index.nodes[record.projectTargetId]?.ancestorTargetIds.includes(selectedTargetId))));
    const relatedTasks = $derived(relatedTasksBase.filter((task) => !relatedTagFilter || task.tags.includes(relatedTagFilter)));
    const relatedRecords = $derived(relatedRecordsBase.filter((record) => !relatedTagFilter || record.tags.includes(relatedTagFilter)));
    const visibleTasks = $derived(filterProjectTasks(relatedTasks, taskViewFilter));
    const visibleRecords = $derived(filterProjectRecords(relatedRecords, recordViewFilter));
    const analytics = $derived.by(() => {
        const value = analyzeEnhancedDiaryProject({ tasks: relatedTasks, records: relatedRecords, index, selectedTargetId });
        return selectedArchived ? { ...value, overdueTasks: 0, nextTasks: [] } : value;
    });
    const tagDistribution = $derived.by(() => {
        const counts = new Map<string, number>();
        relatedTasksBase.flatMap((task) => task.tags).concat(relatedRecordsBase.flatMap((record) => record.tags)).forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 1));
        return Array.from(counts, ([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
    });
    const activeFilterCount = $derived(
        (aggregateMode !== "all" ? 1 : 0) + (relatedTagFilter ? 1 : 0)
    );

    function orderedProjectTargetIds(source: EnhancedDiaryProjectIndexPayload = index): string[] {
        const children = new Map<string, typeof source.nodes[string][]>();
        for (const node of Object.values(source.nodes)) {
            const list = children.get(node.parentTargetId) || [];
            list.push(node);
            children.set(node.parentTargetId, list);
        }
        for (const list of children.values()) list.sort((a, b) => a.order - b.order);
        const result: string[] = [];
        const appendChildren = (parentId: string) => {
            for (const child of children.get(parentId) || []) {
                result.push(child.id);
                appendChildren(child.id);
            }
        };
        for (const root of Object.values(source.roots).sort((a, b) => a.order - b.order)) {
            result.push(root.id);
            appendChildren(root.id);
        }
        return result;
    }

    function targetMatchesLifecycleFilter(
        targetId: string,
        filter: "active" | "archived" | "all" = projectLifecycleFilter,
        source: EnhancedDiaryProjectIndexPayload = index,
    ): boolean {
        if (filter === "all") return Boolean(resolveEnhancedDiaryProjectTarget(source, targetId));
        return filter === "active"
            ? isEnhancedDiaryProjectEffectivelyActive(source, targetId)
            : isEnhancedDiaryProjectEffectivelyArchived(source, targetId);
    }

    function firstTargetForLifecycleFilter(
        filter: "active" | "archived" | "all",
        source: EnhancedDiaryProjectIndexPayload = index,
    ): string {
        return orderedProjectTargetIds(source).find((id) => targetMatchesLifecycleFilter(id, filter, source)) || "";
    }

    async function switchProjectLifecycleFilter(filter: "active" | "archived" | "all"): Promise<void> {
        projectLifecycleFilter = filter;
        const nextId = targetMatchesLifecycleFilter(selectedTargetId, filter)
            ? selectedTargetId
            : firstTargetForLifecycleFilter(filter);
        await selectTarget(nextId);
    }

    async function refresh(selectId = selectedTargetId, forceRebuild = false): Promise<boolean> {
        if (!alive) return false;
        const generation = ++refreshGeneration;
        appliedMutationVersion = workspaceMutationVersion;
        const current = () => alive && generation === refreshGeneration;
        if (!storageReady) {
            index = EMPTY_INDEX; loading = false; return false;
        }
        loading = true; error = "";
        try {
            const previousStatus = resolveEnhancedDiaryProjectTarget(index, selectId)?.status;
            if (forceRebuild) {
                const status = await rebuildEnhancedDiaryProjectIndex(config.projectStorage);
                if (status.lastStatus !== "success") throw new Error(status.lastMessage || workspaceMessage("workspaces.diary.couldNotRebuildTheProjectIndex"));
            }
            if (!current()) return false;
            const nextIndex = await loadEnhancedDiaryProjectIndexForWorkspace(config.projectStorage);
            if (!current()) return false;
            let nextRecords = recordItems;
            if (config.dailyNotebookId) {
                const recordIndex = await readEnhancedDiaryProjectRecordIndex(config.dailyNotebookId);
                nextRecords = Object.values(recordIndex.items);
            }
            if (!current()) return false;
            index = nextIndex;
            recordItems = nextRecords;
            const refreshedTarget = resolveEnhancedDiaryProjectTarget(index, selectId);
            if (refreshedTarget && previousStatus && refreshedTarget.status !== previousStatus) {
                projectLifecycleFilter = refreshedTarget.status;
                selectedTargetId = refreshedTarget.id;
            } else if (refreshedTarget && targetMatchesLifecycleFilter(refreshedTarget.id)) {
                selectedTargetId = refreshedTarget.id;
            } else {
                selectedTargetId = firstTargetForLifecycleFilter(projectLifecycleFilter);
            }
            const detailLoaded = await loadOverviewSnapshot();
            if (!current()) return false;
            if (detailTab === "content") await loadField();
            return detailLoaded;
        } catch (reason) {
            if (current()) error = reason instanceof Error ? reason.message : workspaceMessage("workspaces.diary.couldNotLoadTheProjectIndex");
            return false;
        } finally { if (current()) loading = false; }
    }

    async function loadField(): Promise<void> {
        if (!alive) return;
        const generation = refreshGeneration;
        const target = selectedTargetId;
        const field = activeField;
        const current = () => alive && generation === refreshGeneration && target === selectedTargetId && field === activeField;
        if (!selectedTargetId) { fieldContent = ""; return; }
        contentLoading = true;
        try {
            const loadedContent = await loadEnhancedDiaryProjectContent({
                storage: config.projectStorage, targetId: selectedTargetId, field: activeField,
            });
            if (!current()) return;
            if (activeField === "阶段总结") { fieldHistory = loadedContent; fieldContent = ""; }
            else { fieldHistory = ""; fieldContent = loadedContent; }
        } catch (reason) {
            if (current()) showMessage(reason instanceof Error ? reason.message : workspaceMessage("workspaces.diary.couldNotReadProjectContent"), 3500);
        } finally { if (current()) contentLoading = false; }
    }

    async function loadOverviewSnapshot(): Promise<boolean> {
        if (!alive) return false;
        const generation = refreshGeneration;
        const targetId = selectedTargetId;
        if (!targetId) { if (alive) overviewSnapshot = EMPTY_SNAPSHOT; return true; }
        overviewSnapshot = EMPTY_SNAPSHOT;
        try {
            const snapshot = await loadEnhancedDiaryProjectOverviewSnapshot({ storage: config.projectStorage, targetId });
            if (alive && generation === refreshGeneration && selectedTargetId === targetId) overviewSnapshot = snapshot;
            return true;
        } catch (reason) {
            console.warn("[WorkspaceFormalProjectPanel] project overview snapshot failed", reason);
            return false;
        }
    }

    async function selectTarget(id: string): Promise<void> {
        selectedTargetId = id;
        await loadOverviewSnapshot();
        if (detailTab === "content") await loadField();
    }

    async function selectField(field: EnhancedDiaryProjectContentField): Promise<void> {
        activeField = field;
        await loadField();
    }

    function openProjectMove(): void {
        if (!canMoveSelected || !selectedTarget) return;
        const sourceTargetId = selectedTarget.id;
        openProjectMoveDialog({
            index,
            sourceTargetId,
            onConfirm: async (destinationParentTargetId) => {
                if (busy) return false;
                busy = true;
                try {
                    const result = await moveEnhancedDiarySubproject({
                        storage: config.projectStorage,
                        sourceTargetId,
                        destinationParentTargetId,
                    });
                    if (result.status !== "success") {
                        showMessage(result.message, result.status === "partial" ? 6000 : 4500);
                        if (result.status === "partial") await refresh(sourceTargetId);
                        return false;
                    }
                    await refresh(sourceTargetId);
                    await onProjectMoved?.();
                    showMessage(workspaceMessage("workspaces.diary.projectMoved"), 2500);
                    return true;
                } catch (reason) {
                    showMessage(reason instanceof Error ? reason.message : workspaceMessage("workspaces.diary.couldNotMoveTheProject"), 5000);
                    return false;
                } finally {
                    busy = false;
                }
            },
        });
    }

    function clearCreateFields(): void {
        projectName = "";
        overview = "";
        goal = "";
        focus = "";
    }

    function openCreateRoot(): void {
        clearCreateFields();
        createMode = "root";
    }

    function openCreateChild(): void {
        if (selectedArchived) return;
        clearCreateFields();
        createMode = "child";
    }

    function closeCreateForm(): void {
        createMode = "";
        clearCreateFields();
    }

    async function submitCreate(): Promise<void> {
        if (!alive || busy || !createMode) return;
        busy = true;
        try {
            const id = createMode === "root"
                ? await createEnhancedDiaryRootProject({
                    storage: config.projectStorage,
                    name: projectName,
                    overview,
                    goal,
                    focus,
                })
                : await createEnhancedDiarySubproject({ storage: config.projectStorage, parentTargetId: selectedTargetId, name: projectName });
            if (!alive) return;
            closeCreateForm();
            projectLifecycleFilter = "active";
            showMessage(workspaceMessage("workspaces.diary.projectCreated"), 2500);
            refreshCreatedProject(id);
        } catch (reason) {
            if (!alive) return;
            if (reason instanceof EnhancedDiaryProjectCreatedButNotVerifiedError) {
                closeCreateForm();
                projectLifecycleFilter = "active";
                showMessage(reason.message, 4500);
                refreshCreatedProject(reason.docId);
            } else {
                showMessage(reason instanceof Error ? reason.message : workspaceMessage("workspaces.diary.couldNotCreateTheProject"), 4500);
            }
        } finally { if (alive) busy = false; }
    }

    function refreshCreatedProject(id: string): void {
        void refresh(id).then((loaded) => {
            if (alive && !loaded) showMessage(workspaceMessage("workspaces.diary.theProjectExistsButDetailsCouldNot"), 5000);
        }).catch((reason) => {
            if (alive) showMessage(workspaceMessage("workspaces.diary.theProjectExistsButTheViewCould"), 5000);
            console.warn("[WorkspaceFormalProjectPanel] created project refresh failed", reason);
        });
    }

    async function saveField(): Promise<void> {
        if (!selectedTargetId || busy) return;
        busy = true;
        try {
            const result = await saveEnhancedDiaryProjectContent({
                storage: config.projectStorage, targetId: selectedTargetId, field: activeField, content: fieldContent,
            });
            await Promise.all([loadField(), loadOverviewSnapshot()]);
            if (result.status === "partial") {
                showMessage(workspaceMessage("workspaces.diary.savedTheContentOpenTheProjectDocument"), 4500);
            } else {
                showMessage(activeField === translate("shell.feedback.phaseSummary") ? workspaceMessage("workspaces.diary.progressSummaryAdded") : workspaceMessage("workspaces.diary.saved", { value1: String(activeField) }), 2500);
            }
        } catch (reason) {
            showMessage(reason instanceof Error ? reason.message : workspaceMessage("workspaces.diary.couldNotSaveProjectContent"), 4500);
        } finally { busy = false; }
    }

    function closeFilterPopover(): void { filterPopoverOpen = false; }
    function toggleFilterPopover(event?: MouseEvent): void {
        event?.stopPropagation();
        filterPopoverOpen = !filterPopoverOpen;
    }
    function resetFilters(): void {
        aggregateMode = "all";
        relatedTagFilter = "";
    }
    function showTasks(filter: ProjectTaskViewFilter): void { taskViewFilter = filter; detailTab = "tasks"; }
    function showRecords(filter: ProjectRecordViewFilter): void { recordViewFilter = filter; detailTab = "records"; }
    function showTimeline(date = ""): void { timelineDateFilter = date; detailTab = "timeline"; }
    function editOverviewField(field: EnhancedDiaryProjectContentField): void { activeField = field; detailTab = "content"; void loadField(); }
    function showProjectContent(): void { detailTab = "content"; void loadField(); }
    function formatArchivedAt(value: string): string {
        if (!value) return workspaceMessage("workspaces.diary.noDateRecorded");
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
    }
    function handleFilterPopoverClick(event: MouseEvent): void {
        const target = event.target as Node | null;
        if (!target) return;
        if (filterPopoverRef?.contains(target) || filterButtonRef?.contains(target)) return;
        closeFilterPopover();
    }
    function handleFilterKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape" && filterPopoverOpen) {
            event.preventDefault();
            closeFilterPopover();
        }
    }

    onMount(() => {
        appliedMutationVersion = workspaceMutationVersion;
        void refresh();
        document.addEventListener("click", handleFilterPopoverClick);
        document.addEventListener("keydown", handleFilterKeydown);
    });
    onDestroy(() => {
        alive = false;
        refreshGeneration += 1;
        document.removeEventListener("click", handleFilterPopoverClick);
        document.removeEventListener("keydown", handleFilterKeydown);
    });

    $effect(() => {
        if (selectVersion <= appliedSelectVersion || !initialTargetId) return;
        if (loading) return;
        if (!index.updatedAt) return;
        const target = resolveEnhancedDiaryProjectTarget(index, initialTargetId);
        if (target) {
            appliedSelectVersion = selectVersion;
            projectLifecycleFilter = isEnhancedDiaryProjectEffectivelyArchived(index, target.id) ? "archived" : "active";
            void selectTarget(initialTargetId);
            return;
        }
        if (index.complete && Object.keys(index.roots).length > 0) {
            const fallbackId = firstTargetForLifecycleFilter(projectLifecycleFilter);
            appliedSelectVersion = selectVersion;
            void selectTarget(fallbackId);
            if (fallbackId) {
                showMessage(workspaceMessage("workspaces.diary.thePreviousProjectIsUnavailableShowingThe"), 4000);
            } else {
                showMessage(workspaceMessage("workspaces.diary.thePreviousProjectIsUnavailableNoProjects"), 4000);
            }
        }
    });

    $effect(() => {
        if (workspaceMutationVersion <= appliedMutationVersion || loading) return;
        appliedMutationVersion = workspaceMutationVersion;
        void refresh(selectedTargetId);
    });

    $effect(() => {
        if (!taskManagementEnabled && detailTab === "tasks") detailTab = "overview";
    });
</script>

<section class="formal-project-panel">
    <header class="wk-page-header project-header">
        <div><h2 class="wk-page-title">{workspaceMessage("widget.time.project")}</h2><p class="wk-page-description">{workspaceMessage("workspaces.diary.useTheProjectDocumentForStructureTasks")}</p></div>
        <div class="header-actions">
            <button type="button" class="wk-btn wk-btn-primary" onclick={openCreateRoot} disabled={!storageReady || busy || loading}><WorkspaceProjectIcon name="projectAdd" />{workspaceMessage("workspaces.diary.newProject")}</button>
            <button type="button" class="wk-btn wk-btn-secondary" onclick={() => refresh(selectedTargetId, true)} disabled={!storageReady || busy || loading}><WorkspaceProjectIcon name="activity" />{workspaceMessage("workspaces.diary.refreshIndex")}</button>
        </div>
    </header>

    {#if !storageReady}
        <WorkspaceEmptyState title={workspaceMessage("workspaces.diary.projectLocationIsNotSet")} description={workspaceMessage("workspaces.diary.chooseAProjectNotebookOrParentDocument")} />
    {:else if loading}
        <p class="state-text">{workspaceMessage("workspaces.diary.loadingTheProjectIndex")}</p>
    {:else if error}
        <WorkspaceEmptyState title={workspaceMessage("workspaces.diary.projectIndexUnavailable")} description={error} />
    {:else}
        {#if createMode}
            <form class="create-card" onsubmit={(event) => { event.preventDefault(); void submitCreate(); }}>
                <div><strong>{createMode === "root" ? workspaceMessage("workspaces.diary.newRootProject") : workspaceMessage("workspaces.diary.newSubprojectIn", { value1: String(selectedTarget?.title || "当前项目") })}</strong><small>{createMode === "root" ? workspaceMessage("workspaces.diary.createAProjectDocumentWithoutEmptyHeadings") : workspaceMessage("workspaces.diary.thePluginAddsTheHeadingLevelAnd")}</small></div>
                <input class="b3-text-field" bind:value={projectName} maxlength="100" required placeholder={workspaceMessage("workspaces.diary.enterADescriptiveProjectName")} />
                {#if createMode === "root"}
                    <textarea class="b3-text-field" bind:value={overview} rows="3" placeholder={workspaceMessage("workspaces.diary.projectBackgroundScopeOrProblemOptional")}></textarea>
                    <textarea class="b3-text-field" bind:value={goal} rows="3" placeholder={workspaceMessage("workspaces.diary.desiredOutcomeOrCompletionCriteriaOptional")}></textarea>
                    <textarea class="b3-text-field" bind:value={focus} rows="3" placeholder={workspaceMessage("workspaces.diary.currentFocusOptional")}></textarea>
                {/if}
                <div class="form-actions">
                    <button type="button" class="wk-btn wk-btn-secondary" onclick={closeCreateForm}>{workspaceMessage("common.cancel")}</button>
                    <button type="submit" class="wk-btn wk-btn-primary" disabled={busy}>{busy ? workspaceMessage("workspaces.diary.creating") : workspaceMessage("widget.docs.created4")}</button>
                </div>
            </form>
        {/if}

        {#if Object.keys(index.roots).length === 0}
            {#if !index.complete}
                <WorkspaceEmptyState title={workspaceMessage("workspaces.diary.projectIndexIsMissingOrIncomplete")} description={workspaceMessage("workspaces.diary.refreshOrRebuildTheProjectIndexFirst")} />
                <div class="empty-actions">
                    <button type="button" class="wk-btn wk-btn-secondary" onclick={() => refresh(selectedTargetId, true)} disabled={busy}>{workspaceMessage("workspaces.diary.noProjectsYet")}</button>
                </div>
            {:else}
                <WorkspaceEmptyState title={workspaceMessage("workspaces.diary.createTheFirstRootProjectInThis")} />
            {/if}
        {:else}
            <div class="project-layout">
                <aside class="tree-card">
                    <div class="tree-head">
                        <h3>{workspaceMessage("workspaces.diary.projectTree")}</h3>
                        <div class="tree-filters" aria-label={workspaceMessage("workspaces.diary.projectStatusFilter")}>
                            <button type="button" class:active={projectLifecycleFilter === "active"} onclick={() => void switchProjectLifecycleFilter("active")}>{workspaceMessage("workspaces.diary.active")}</button>
                            <button type="button" class:active={projectLifecycleFilter === "archived"} onclick={() => void switchProjectLifecycleFilter("archived")}>{workspaceMessage("workspaces.diary.archived")}</button>
                            <button type="button" class:active={projectLifecycleFilter === "all"} onclick={() => void switchProjectLifecycleFilter("all")}>{workspaceMessage("mobile.all")}</button>
                        </div>
                    </div>
                    <WorkspaceProjectPicker {index} value={selectedTargetId} allowClear={false} statusFilter={projectLifecycleFilter} preserveSelected={false} expandTree={true} onChange={(id) => void selectTarget(id)} />
                </aside>
                <article class="detail-card">
                    {#if selectedTarget}
                        <div class="target-head">
                            <div><div class="target-title"><h3>{selectedTarget.title}</h3>{#if selectedArchived}<span class="archive-badge"><WorkspaceProjectIcon name="archive" size={14} />{selectedUnderArchivedAncestor ? workspaceMessage("workspaces.diary.archivedBranch") : workspaceMessage("workspaces.diary.archived")}</span>{/if}</div><p>{selectedTarget.pathTitles.join(" / ")}</p><small><WorkspaceProjectIcon name="clock" size={15} />{selectedUnderArchivedAncestor ? workspaceMessage("workspaces.diary.thisProjectHasAnArchivedParentNew") : selectedArchived ? workspaceMessage("workspaces.diary.archived2", { value1: String(formatArchivedAt(selectedTarget.archivedAt)) }) : workspaceMessage("workspaces.diary.lastActivity", { value1: String(analytics.lastActivityDate || workspaceMessage("workspaces.diary.noneYet")) })}</small></div>
                        </div>
                        <div class="project-quick-actions" aria-label={workspaceMessage("workspaces.diary.projectQuickActions")}>
                            {#if taskManagementEnabled}<button type="button" class="wk-btn wk-btn-secondary" onclick={() => onOpenTaskCenter?.(selectedTargetId)}><WorkspaceProjectIcon name="tasks" />{workspaceMessage("workspaces.diary.openTaskCenter")}</button>{/if}
                            {#if !selectedArchived && taskManagementEnabled}<button type="button" class="wk-btn wk-btn-secondary" onclick={() => onCreateTask?.(selectedTargetId)}><WorkspaceProjectIcon name="taskAdd" />{workspaceMessage("workspaces.diary.newTask")}</button>{/if}
                            {#if !selectedArchived}<button type="button" class="wk-btn wk-btn-secondary" onclick={() => onCreateRecord?.(selectedTargetId)}><WorkspaceProjectIcon name="recordAdd" />{workspaceMessage("widget.tasks.quickCapture")}</button>{/if}
                            {#if !selectedArchived}<button type="button" class="wk-btn wk-btn-secondary" onclick={openCreateChild} disabled={busy}><WorkspaceProjectIcon name="projectAdd" />{workspaceMessage("workspaces.diary.newSubproject")}</button>{/if}
                            {#if canMoveSelected}<button type="button" class="wk-btn wk-btn-secondary" onclick={openProjectMove} disabled={busy}><WorkspaceProjectIcon name="tree" />{workspaceMessage("workspaces.diary.moveProject")}</button>{/if}
                            <button type="button" class="wk-btn wk-btn-secondary" onclick={() => selectedTarget.kind === "node" ? onOpenBlock?.(selectedTarget.id) : onOpenDoc?.(selectedRootId)}><WorkspaceProjectIcon name="open" />{selectedTarget.kind === "node" ? workspaceMessage("workspaces.diary.locateSubproject") : workspaceMessage("workspaces.diary.openProjectDocument")}</button>
                            {#if selectedArchived}
                                <button type="button" class="wk-btn wk-btn-secondary" onclick={() => onRestoreProject?.(selectedTargetId)} disabled={busy}><WorkspaceProjectIcon name="restore" />{workspaceMessage("workspaces.diary.restoreProject")}</button>
                            {:else}
                                <button type="button" class="wk-btn wk-btn-secondary" onclick={() => onArchiveProject?.(selectedTargetId)} disabled={busy}><WorkspaceProjectIcon name="archive" />{workspaceMessage("workspaces.diary.archiveProject")}</button>
                            {/if}
                        </div>
                        <nav class="field-tabs workspace-tabs">
                            <button type="button" class:active={detailTab === "overview"} onclick={() => (detailTab = "overview")}>{workspaceMessage("workspaces.money.overview")}</button>
                            {#if taskManagementEnabled}<button type="button" class:active={detailTab === "tasks"} onclick={() => (detailTab = "tasks")}>{workspaceMessage("widget.time.task")} {relatedTasks.length}</button>{/if}
                            <button type="button" class:active={detailTab === "records"} onclick={() => (detailTab = "records")}>{workspaceMessage("workspaces.diary.entries")} {relatedRecords.length}</button>
                            <button type="button" class:active={detailTab === "timeline"} onclick={() => (detailTab = "timeline")}>{workspaceMessage("workspaces.countdown.timeline")}</button>
                            <button type="button" class:active={detailTab === "content"} onclick={showProjectContent}>{workspaceMessage("workspaces.diary.projectContent")}</button>
                        </nav>
                        <div class="aggregation-controls">
                            <div class="filter-popover-wrap">
                                <button
                                    type="button"
                                    class="wk-btn wk-btn-secondary filter-popover-btn"
                                    bind:this={filterButtonRef}
                                    onclick={(e) => toggleFilterPopover(e)}
                                    aria-expanded={filterPopoverOpen}
                                >
                                    {workspaceMessage("workspaces.diary.filter")}{activeFilterCount > 0 ? ` ${activeFilterCount}` : ""}
                                </button>
                                {#if filterPopoverOpen}
                                    <div class="filter-popover" bind:this={filterPopoverRef}>
                                        <div class="filter-popover-head">
                                            <strong>{workspaceMessage("workspaces.diary.projectFilters")}</strong>
                                            <div class="filter-popover-actions">
                                                <button type="button" class="wk-btn wk-btn-ghost wk-btn-sm" onclick={resetFilters}>{workspaceMessage("settings.reset")}</button>
                                                <button type="button" class="wk-btn wk-btn-secondary wk-btn-sm" onclick={closeFilterPopover}>{workspaceMessage("common.close")}</button>
                                            </div>
                                        </div>
                                        <label class="filter-field">
                                            <span>{workspaceMessage("workspaces.diary.scope")}</span>
                                            <select class="filter-select" bind:value={aggregateMode} aria-label={workspaceMessage("workspaces.diary.scope")}>
                                                <option value="all">{workspaceMessage("workspaces.diary.includeAllDescendants")}</option>
                                                <option value="direct">{workspaceMessage("workspaces.diary.thisNodeOnly")}</option>
                                            </select>
                                        </label>
                                        <label class="filter-field">
                                            <span>{workspaceMessage("widget.docs.tag")}</span>
                                            <select class="filter-select" bind:value={relatedTagFilter} aria-label={workspaceMessage("workspaces.diary.filterByTag")}>
                                                <option value="">{workspaceMessage("workspaces.diary.allTags")}</option>
                                                {#each tagDistribution as item}<option value={item.tag}>{item.tag}</option>{/each}
                                            </select>
                                        </label>
                                    </div>
                                {/if}
                            </div>
                        </div>
                        {#if detailTab === "overview"}
                            <WorkspaceProjectOverview
                                {analytics}
                                snapshot={overviewSnapshot}
                                {taskManagementEnabled}
                                tags={tagDistribution}
                                activeTag={relatedTagFilter}
                                onShowTasks={showTasks}
                                onShowRecords={showRecords}
                                onShowTimeline={showTimeline}
                                onOpenTask={(task) => onOpenBlock?.(task.blockId)}
                                onOpenRecord={(record) => onOpenBlock?.(record.headingBlockId)}
                                onOpenBlock={(blockId) => onOpenBlock?.(blockId)}
                                onSelectChild={(id) => void selectTarget(id)}
                                onEditField={editOverviewField}
                                onSelectTag={(tag) => (relatedTagFilter = tag)}
                            />
                        {:else if detailTab === "content"}
                            <nav class="field-tabs">
                                {#each FIELDS as field}<button type="button" class:active={activeField === field} onclick={() => void selectField(field)}>{field}</button>{/each}
                            </nav>
                            <div class="field-editor">
                            {#if activeField === "阶段总结"}<p>{workspaceMessage("workspaces.diary.eachSaveAppendsADatedSummaryAnd")}</p>{/if}
                            {#if activeField === "阶段总结" && fieldHistory}<pre class="stage-history">{fieldHistory}</pre>{/if}
                            <textarea class="b3-text-field" bind:value={fieldContent} rows="10" disabled={contentLoading} placeholder={contentLoading ? workspaceMessage("widget.common.loading") : workspaceMessage("workspaces.diary.add", { value1: String(activeField) })}></textarea>
                            <button type="button" class="wk-btn wk-btn-primary save-field" onclick={() => void saveField()} disabled={busy || contentLoading}>{activeField === "阶段总结" ? workspaceMessage("workspaces.diary.addProgressSummary") : workspaceMessage("workspaces.diary.save", { value1: String(activeField) })}</button>
                            </div>
                        {:else if detailTab === "tasks"}
                            <WorkspaceProjectTaskList
                                tasks={visibleTasks}
                                projectTitle={selectedTarget.title}
                                currentTargetId={selectedTargetId}
                                currentTargetPath={selectedTarget.pathTitles}
                                {taskManagementEnabled}
                                viewFilter={taskViewFilter}
                                onFilterChange={(filter) => (taskViewFilter = filter)}
                                onCreate={selectedArchived ? undefined : () => onCreateTask?.(selectedTargetId)}
                                onToggle={(task) => onToggleTask?.(task)}
                                onEdit={(task) => onEditTask?.(task)}
                                onDelete={(task) => onDeleteTask?.(task)}
                                onOpen={(task) => onOpenBlock?.(task.blockId)}
                                onOpenProject={(id) => selectTarget(id)}
                            />
                        {:else if detailTab === "records"}
                            <WorkspaceProjectRecordList
                                records={visibleRecords}
                                projectTitle={selectedTarget.title}
                                currentTargetId={selectedTargetId}
                                currentTargetPath={selectedTarget.pathTitles}
                                viewFilter={recordViewFilter}
                                onFilterChange={(filter) => (recordViewFilter = filter)}
                                {taskManagementEnabled}
                                allowCreateTask={!selectedArchived}
                                onCreate={selectedArchived ? undefined : () => onCreateRecord?.(selectedTargetId)}
                                onEdit={(record) => onEditRecord?.(record)}
                                onDelete={(record) => onDeleteRecord?.(record)}
                                onConvertToTask={(record) => onConvertRecordToTask?.(record)}
                                onOpen={(record) => onOpenBlock?.(record.headingBlockId)}
                                onOpenProject={(id) => selectTarget(id)}
                            />
                        {:else if detailTab === "timeline"}
                            <WorkspaceProjectTimeline
                                events={analytics.timeline}
                                typeFilter={timelineTypeFilter}
                                range={timelineRange}
                                dateFilter={timelineDateFilter}
                                onTypeFilterChange={(filter) => (timelineTypeFilter = filter)}
                                onRangeChange={(range) => (timelineRange = range)}
                                onClearDate={() => (timelineDateFilter = "")}
                                onOpen={(blockId) => onOpenBlock?.(blockId)}
                            />
                        {/if}
                    {/if}
                </article>
            </div>
        {/if}
    {/if}
</section>

<style>
    .formal-project-panel { display: grid; gap: 16px; }
    .project-header, .target-head, .header-actions, .form-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    button:not(.wk-btn) { border: 1px solid var(--wk-border); border-radius: 7px; padding: 7px 11px; background: var(--wk-surface); color: var(--wk-ink-secondary); cursor: pointer; }
    button:not(.wk-btn):disabled { opacity: .55; cursor: not-allowed; }
    .create-card, .tree-card, .detail-card { border: 1px solid var(--wk-border); border-radius: 12px; background: var(--wk-surface); padding: 16px; }
    .create-card { display: grid; gap: 10px; }
    .create-card > div:first-child { display: grid; gap: 3px; }
    .create-card small, .target-head p, .target-head small, .field-editor p, .state-text { color: var(--wk-ink-muted); }
    .project-layout { min-width: 0; display: grid; grid-template-columns: minmax(240px, 320px) minmax(0, 1fr); gap: 14px; }
    h3 { margin: 0; color: var(--wk-ink-secondary); }
    .tree-card { min-width: 0; max-width: 100%; box-sizing: border-box; display: grid; align-content: start; gap: 12px; }
    .tree-head, .tree-filters, .target-title, .archive-badge { display: flex; align-items: center; gap: 6px; }
    .tree-head { min-width: 0; max-width: 100%; justify-content: space-between; flex-wrap: wrap; }
    .tree-filters { min-width: 0; max-width: 100%; flex-wrap: wrap; justify-content: flex-end; }
    .tree-filters button { min-height: 28px; padding: 4px 7px; font-size: 12px; }
    .tree-filters button.active { color: var(--wk-primary); border-color: var(--wk-primary); background: color-mix(in srgb, var(--wk-primary) 9%, transparent); }
    .target-title { flex-wrap: wrap; }
    .archive-badge { border: 1px solid var(--wk-border); border-radius: 999px; padding: 2px 7px; color: var(--wk-ink-muted); font-size: 12px; font-weight: 500; }
    .detail-card { min-width: 0; display: grid; align-content: start; gap: 14px; }
    .target-head p { margin: 4px 0 0; overflow-wrap: anywhere; }
    .target-head small { display: inline-flex; align-items: center; gap: 5px; margin-top: 5px; }
    .project-quick-actions { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
    .project-quick-actions .wk-btn, .header-actions .wk-btn { min-height: 32px; gap: 5px; }
    .field-tabs { display: flex; flex-wrap: wrap; gap: 6px; border-bottom: 1px solid var(--wk-divider); padding-bottom: 10px; }
    .field-tabs button.active { color: var(--wk-primary); border-color: var(--wk-primary); background: color-mix(in srgb, var(--wk-primary) 9%, transparent); }
    .field-editor { display: grid; gap: 10px; }
    .field-editor p { margin: 0; font-size: 12px; }
    .stage-history { margin: 0; max-height: 220px; overflow: auto; white-space: pre-wrap; padding: 10px; border-radius: 8px; background: var(--wk-background); color: var(--wk-ink-muted); font-family: inherit; }
    .save-field { justify-self: end; }
    .workspace-tabs { border-bottom: 0; padding-bottom: 0; }
    .aggregation-controls { display: flex; gap: 8px; flex-wrap: wrap; }
    .aggregation-controls select { border: 1px solid var(--wk-border); border-radius: 7px; background: var(--wk-surface); color: var(--wk-ink-secondary); padding: 6px 8px; }
    .empty-actions { display: flex; justify-content: center; margin-top: 10px; }
    .filter-popover-wrap { position: relative; }
    .filter-popover { position: absolute; top: calc(100% + 6px); right: 0; z-index: 40; min-width: 220px; max-width: min(320px, calc(100vw - 40px)); border: 1px solid var(--wk-border); border-radius: 12px; background: var(--wk-surface); padding: 12px; box-shadow: var(--wk-shadow-md); display: grid; gap: 10px; }
    .filter-popover-head { display: flex; align-items: center; justify-content: space-between; }
    .filter-popover-actions { display: flex; align-items: center; gap: 6px; }
    .filter-field { display: grid; gap: 5px; }
    .filter-field span { font-size: var(--wk-text-sm); color: var(--wk-ink-muted); }
    .filter-select { border: 1px solid var(--wk-border); border-radius: 7px; background: var(--wk-surface); color: var(--wk-ink-secondary); padding: 6px 8px; }
    @container (max-width: 760px) { .project-layout { grid-template-columns: 1fr; } .project-header { align-items: flex-start; flex-direction: column; } }
</style>
