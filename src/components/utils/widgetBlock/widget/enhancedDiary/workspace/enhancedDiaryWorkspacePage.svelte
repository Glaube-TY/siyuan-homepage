<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { showMessage } from "siyuan";
    import { simpleDialog } from "@/libs/dialog";
    import WorkspaceHeader from "./components/WorkspaceHeader.svelte";
    import WorkspaceSidebar, { type WorkspaceTab } from "./components/WorkspaceSidebar.svelte";
    import { getWorkspaceReviewFields, isEnhancedDiaryTaskManagementEnabled } from "../enhancedDiaryTemplateFieldMapping";
        import WorkspaceOverview from "./components/WorkspaceOverview.svelte";
    import WorkspaceTaskPanel from "./components/WorkspaceTaskPanel.svelte";
    import WorkspaceRecordPanel from "./components/WorkspaceRecordPanel.svelte";
    import GlobalCalendarDetailDialog from "../../globalCalendar/GlobalCalendarDetailDialog.svelte";
    import { DEFAULT_GLOBAL_CALENDAR_CONFIG } from "@/features/global-calendar/global-calendar-types";
    import WorkspaceCalendarPanel from "./components/WorkspaceCalendarPanel.svelte";
    import WorkspaceNotificationPanel from "./components/WorkspaceNotificationPanel.svelte";
    import WorkspaceReviewPanel from "./components/WorkspaceReviewPanel.svelte";
    import WorkspaceProjectPanel from "./components/WorkspaceProjectPanel.svelte";
    import WorkspacePlanPanel from "./components/WorkspacePlanPanel.svelte";
    import WorkspaceCommandPalette from "./components/WorkspaceCommandPalette.svelte";
    import WorkspaceQuickCreateFab, { getWorkspaceQuickCreateActions } from "./components/WorkspaceQuickCreateFab.svelte";
    import WorkspaceEmptyState from "./components/WorkspaceEmptyState.svelte";
    import WorkspaceSettingsPage from "./components/WorkspaceSettingsPage.svelte";
    import { searchWorkspaceContent, type WorkspaceCommand } from "./enhancedDiaryWorkspaceSearch";
    import AdvancedFeatureLock from "../../common/AdvancedFeatureLock.svelte";
    import {
        openTaskEditorSvelteDialog,
        openQuickRecordSvelteDialog,
        openDeleteTaskSvelteDialog,
        openDeleteRecordSvelteDialog,
        openMigrateTaskSvelteDialog,
        openProjectRelationRepairDialog,
        openArchiveProjectDialog,
    } from "./enhancedDiaryWorkspaceDialogs";
    import "./workspaceDesignTokens.css";
    import "./workspaceMobile.css";
    import {
        loadReviewContent,
        saveReviewContent,
        type EnhancedDiaryReviewField,
    } from "./enhancedDiaryWorkspaceReviewContent";
    import {
        loadEnhancedDiaryWorkspaceState,
        loadWorkspaceHistoryRecords,
        loadWorkspaceReviewHistory,
        type EnhancedDiaryWorkspaceState,
    } from "./enhancedDiaryWorkspaceData";
    import {
        deleteWorkspaceTask,
        migrateWorkspaceTaskToToday,
        postponeWorkspaceTask,
        toggleWorkspaceTaskComplete,
        completeWorkspaceTasksSequentially,
        queryWorkspaceTasks,
        updateWorkspaceTask,
        type EnhancedDiaryWorkspaceTask,
    } from "./enhancedDiaryWorkspaceTaskService";
    import {
        addWorkspaceQuickRecord,
        deleteQuickRecord,
        queryQuickRecordsInDateRange,
        updateQuickRecord,
        type EnhancedDiaryWorkspaceRecord,
        type QuickRecordDialogSubmitInput,
    } from "./enhancedDiaryWorkspaceRecordService";
    import {
        buildWorkspaceCalendarMonth,
        type EnhancedDiaryCalendarDay,
    } from "./enhancedDiaryWorkspaceCalendar";
    import WorkspaceCalendarDayDetail from "./components/WorkspaceCalendarDayDetail.svelte";
    import {
        loadWorkspaceDayDetail,
        type EnhancedDiaryWorkspaceDayDetail,
    } from "./enhancedDiaryWorkspaceDayDetail";
    import { parseLocalDate } from "./enhancedDiaryWorkspaceDate";
    import { formatDiaryDate } from "../enhancedDiaryUtils";
    import { loadEnhancedDiaryConfigStrict, saveEnhancedDiaryConfig } from "../enhancedDiaryConfig";
    import { ENHANCED_DIARY_INDEXES_UPDATED_EVENT } from "../enhancedDiaryIndex";
    import { TASK_DATA_UPDATED_EVENT } from "@/features/task-data/task-data-runtime";
    import type { GenerateTasksPlusTaskInput } from "@/features/task-data/task-parser";
    import {
        addNewTaskToDiary,
        getOrCreateTodayDiaryDocument,
    } from "../enhancedDiaryActions";
    import {
        appendTemplateToDiary,
        openDiaryDocument,
        openOrCreateDiaryForDate,
        restoreSkippedPeriod,
        skipPeriod,
        toggleCompletionMarker,
        validateEnhancedDiaryWriteTarget,
        formatDiaryAttrDate,
    } from "../enhancedDiaryDoc";
    import type { EnhancedDiaryWorkspaceReviewCard } from "./enhancedDiaryWorkspaceViewModel";
    import type { WorkspaceTaskStatusFilter, WorkspaceRecordViewMode, WorkspaceRecordCategoryFilter, GoRecordsOptions, GoTasksOptions, WorkspaceProjectStatusFilter, WorkspaceTaskRiskFilter, WorkspaceTaskViewMode, WorkspaceTaskScheduleFilter, WorkspaceTaskCompletionScope } from "./enhancedDiaryWorkspaceNavigation";
    import { getUnhandledNotificationCount } from "./enhancedDiaryWorkspaceNotificationState";
    import { readEnhancedDiaryProjectIndex, rebuildEnhancedDiaryProjectIndex } from "../enhancedDiaryProjectIndex";
    import type { EnhancedDiaryProjectRecordIndexItem } from "../enhancedDiaryProjectRecordIndex";
    import { repairEnhancedDiaryProjectRelation, type ProjectRelationRepairMode } from "./enhancedDiaryWorkspaceProjectRelation";
    import {
        archiveEnhancedDiaryProject,
        getEnhancedDiaryProjectLifecycleContext,
        restoreEnhancedDiaryProject,
    } from "./enhancedDiaryWorkspaceProjectLifecycle";
    import type { EnhancedDiaryWorkspaceNotification } from "./enhancedDiaryWorkspaceNotifications";
    const { t: workspaceMessage } = useI18n();

    type WorkspaceStartupAction = "create-task" | "create-record";

    interface Props {
        plugin: any;
        initialTab?: WorkspaceTab | string;
        initialAction?: WorkspaceStartupAction;
        mobile?: boolean;
        onClose?: () => void;
    }

    let { plugin, initialTab = "overview", initialAction, mobile = false, onClose }: Props = $props();

    let state = $state<EnhancedDiaryWorkspaceState | null>(null);
    let recoveryConfig = $state<EnhancedDiaryWorkspaceState["config"] | null>(null);
    let loadError = $state("");
    let activeTab = $state<WorkspaceTab>("overview");
    let previousDiaryTab: WorkspaceTab = "overview";
    let loading = $state(true);
    let actionBusy = $state(false);
    let settingsSaving = $state(false);
    let calendarLoading = $state(false);
    let historyRecordsLoading = $state(false);
    let historyRecordsLoaded = $state(false);
    let reviewHistoryLoading = $state(false);
    let reviewHistoryLoaded = $state(false);
    let calendarDate = $state(new Date());
    let calendarDays = $state<EnhancedDiaryCalendarDay[]>([]);
    let selectedCalendarDate = $state(formatDiaryDate(new Date()));
    let selectedDayDetail = $state<EnhancedDiaryWorkspaceDayDetail | null>(null);
    let dayDetailLoading = $state(false);
    let dayDetailError = $state("");
    let editingTask = $state<EnhancedDiaryWorkspaceTask | null>(null);
    let deletingTask = $state<EnhancedDiaryWorkspaceTask | null>(null);
    let editingRecord = $state<EnhancedDiaryWorkspaceRecord | null>(null);
    let deletingRecord = $state<EnhancedDiaryWorkspaceRecord | null>(null);
    let migratingTask = $state<EnhancedDiaryWorkspaceTask | null>(null);
    let commandPaletteOpen = $state(false);
    let quickCreateMenuOpen = $state(false);
    const quickCreateActions = $derived(state ? getWorkspaceQuickCreateActions(
        workspaceMessage,
        taskManagementEnabled,
        () => openCreateTaskDialog(),
        openQuickRecordDialogForWorkspace,
        openTodayAndAppendTemplate,
    ) : []);
    let mainScrollElement = $state<HTMLElement | null>(null);
    let taskStatusFilter = $state<WorkspaceTaskStatusFilter>("active");
    let taskCompletionScopeFilter = $state<WorkspaceTaskCompletionScope>("active");
    let taskQuickFilter = $state<WorkspaceTaskStatusFilter>("active");
    let taskTagFilter = $state("");
    let taskTagsFilter = $state<string[]>([]);
    let taskDateFilter = $state("");
    let taskProjectFilter = $state("");
    let taskViewFilter = $state<WorkspaceTaskViewMode>("list");
    let taskScheduleFilter = $state<WorkspaceTaskScheduleFilter>("all");
    let taskRiskFilter: WorkspaceTaskRiskFilter = $state("all");
    let taskSelectBlockId = $state("");
    let taskFilterVersion = $state(0);
    let taskSelectVersion = $state(0);
    let recordViewMode = $state<WorkspaceRecordViewMode>("today");
    let recordDateFilter = $state("");
    let recordCategoryFilter = $state<WorkspaceRecordCategoryFilter>("all");
    let recordSelectId = $state("");
    let recordFilterVersion = $state(0);
    let recordSelectVersion = $state(0);
    let projectStatusFilter: WorkspaceProjectStatusFilter = $state("all");
    let projectFilterVersion = $state(0);
    let projectSelectTargetId = $state("");
    let projectSelectVersion = $state(0);
    let workspaceMutationVersion = $state(0);
    let archivePrecheckActive = $state(false);
    let notificationSelectId = $state("");
    let notificationSelectVersion = $state(0);
    let notificationCountVersion = $state(0);
    let reviewViewMode: "current" | "history" = $state("current");
    let reviewSelectedHistoryKey = $state("");
    let reviewSelectVersion = $state(0);
    let calendarMonthCache = new Map<string, EnhancedDiaryCalendarDay[]>();
    let dayDetailCache = new Map<string, EnhancedDiaryWorkspaceDayDetail | null>();
    let advancedEnabled = $state(false);
    let pendingStartupAction = $state<WorkspaceStartupAction | null>(null);
    let componentAlive = false;

    function isWorkspaceStartupAction(value: unknown): value is WorkspaceStartupAction {
        return value === "create-task" || value === "create-record";
    }

    function runPendingStartupAction(): void {
        if (!pendingStartupAction || !componentAlive) return;
        if (!advancedEnabled || loading) return;
        if (!state) {
            pendingStartupAction = null;
            return;
        }

        const action = pendingStartupAction;
        pendingStartupAction = null;
        if (action === "create-task") {
            selectTab("tasks");
            openCreateTaskDialog();
        } else {
            selectTab("records");
            openQuickRecordDialogForWorkspace();
        }
    }

    function goTasks(
        statusOrOptions: WorkspaceTaskStatusFilter | GoTasksOptions = "active",
        tagFilter = "",
        dateFilter = "",
        riskFilter: WorkspaceTaskRiskFilter = "all"
    ): void {
        if (typeof statusOrOptions === "object") {
            const options = statusOrOptions;
            const status = options.status || "active";
            taskCompletionScopeFilter = options.completionScope
                || (status === "completed" ? "completed" : status === "all" ? "all" : "active");
            taskQuickFilter = options.quickFilter
                || (status !== "active" && status !== "completed" && status !== "all" ? status : "active");
            taskStatusFilter = status;
            taskTagsFilter = options.tags || (options.tag ? [options.tag] : []);
            taskTagFilter = taskTagsFilter[0] || "";
            taskDateFilter = options.date || "";
            taskProjectFilter = options.projectTargetId || "";
            taskRiskFilter = options.risk || "all";
            taskViewFilter = options.view || "list";
            taskScheduleFilter = options.schedule || "all";
            taskSelectBlockId = options.taskBlockId || "";
            if (options.taskBlockId) taskSelectVersion += 1;
        } else {
            taskStatusFilter = statusOrOptions;
            taskCompletionScopeFilter = statusOrOptions === "completed" ? "completed" : statusOrOptions === "all" ? "all" : "active";
            taskQuickFilter = statusOrOptions !== "active" && statusOrOptions !== "completed" && statusOrOptions !== "all" ? statusOrOptions : "active";
            taskTagFilter = tagFilter;
            taskTagsFilter = tagFilter ? [tagFilter] : [];
            taskDateFilter = dateFilter;
            taskProjectFilter = "";
            taskRiskFilter = riskFilter;
            taskViewFilter = "list";
            taskScheduleFilter = "all";
            taskSelectBlockId = "";
        }
        taskFilterVersion += 1;
        selectTab("tasks");
    }

    function goTasksByDate(date: string): void {
        goTasks({ status: "active", date });
    }

    function getTaskTagSuggestions(): string[] {
        const seen = new Set<string>();
        return (state?.tasks || []).flatMap((task) => task.tags).filter((tag) => {
            const key = tag.trim().toLocaleLowerCase();
            if (!key || seen.has(key)) return false;
            seen.add(key); return true;
        });
    }

    function goRecords(options: GoRecordsOptions = {}): void {
        recordViewMode = options.mode || "today";
        recordDateFilter = options.date || "";
        recordCategoryFilter = options.category || "all";
        recordSelectId = options.recordId || "";
        recordFilterVersion += 1;
        recordSelectVersion += 1;
        selectTab("records");
        if (recordViewMode === "history") {
            void ensureHistoryRecordsLoaded();
        }
    }

    function goRecordsByDate(date: string): void {
        if (state && date === state.today) {
            goRecords({ mode: "today" });
        } else {
            goRecords({ mode: "history", date });
        }
    }

    function goReviewByDate(date: string): void {
        reviewViewMode = "history";
        reviewSelectedHistoryKey = `day-${date}`;
        reviewSelectVersion += 1;
        selectTab("review");
        void ensureReviewHistoryLoaded();
    }

    function goProjects(statusFilter: WorkspaceProjectStatusFilter = "all"): void {
        projectStatusFilter = statusFilter;
        projectFilterVersion += 1;
        selectTab("projects");
    }

    const taskManagementEnabled = $derived(state ? isEnhancedDiaryTaskManagementEnabled(state.config) : true);

    const todayTaskCount = $derived(taskManagementEnabled && state ? state.tasks.filter((task) => task.isTodayTask).length : 0);
    const activeTaskCount = $derived(taskManagementEnabled && state ? state.tasks.filter((task) => !task.completed).length : 0);
    const overdueTaskCount = $derived(taskManagementEnabled && state ? state.tasks.filter((task) => task.isOverdue).length : 0);
    const migrateTaskCount = $derived(taskManagementEnabled && state ? state.tasks.filter((task) => task.shouldMigrate).length : 0);
    const riskyProjectCount = $derived(
        state ? state.projects.filter((project) => project.healthTone === "danger" || project.healthTone === "warning").length : 0
    );
    const reviewStatusText = $derived(
        state
            ? `${state.reviewCards.filter((card) => card.status === "completed").length}/${state.reviewCards.length}`
            : "0/0"
    );
    const unhandledNotificationCount = $derived(
        state ? getUnhandledNotificationCount(state.notifications) + notificationCountVersion * 0 : 0
    );

    const selectedCalendarMetadata = $derived(
        calendarDays.find((day) => day.date === selectedCalendarDate)?.metadata || null
    );

    $effect(() => {
        if (!taskManagementEnabled && activeTab === "tasks") {
            selectTab("overview");
        }
    });

    const commandItems = $derived.by((): WorkspaceCommand[] => {
        const notificationCount = unhandledNotificationCount;
        const baseCommands: WorkspaceCommand[] = [
            {
                id: "create-record",
                group: workspaceMessage("workspaces.diary.create2"),
                title: workspaceMessage("widget.tasks.quickCapture"),
                description: workspaceMessage("workspaces.diary.addToTheQuickEntriesSectionOf"),
                keywords: ["record", "note", "记录"],
                run: () => openQuickRecordDialogForWorkspace(),
            },
            {
                id: "open-today",
                group: workspaceMessage("workspaces.diary.diary"),
                title: workspaceMessage("workspaces.diary.openTodaySDiary"),
                description: state?.today ? workspaceMessage("workspaces.calendar.open", { value1: String(state.today) }) : workspaceMessage("workspaces.diary.openOrCreateTodaySDiary"),
                keywords: ["today", "diary", "日记"],
                run: openToday,
            },
            {
                id: "append-template",
                group: workspaceMessage("workspaces.diary.diary"),
                title: workspaceMessage("workspaces.diary.fillInTodaySTemplate"),
                description: workspaceMessage("workspaces.diary.checkTodaySDiaryAndAddMissing"),
                keywords: ["template", "模板"],
                run: appendTodayTemplate,
            },
            {
                id: "overview",
                group: workspaceMessage("workspaces.diary.navigation"),
                title: workspaceMessage("workspaces.diary.backToOverview"),
                description: workspaceMessage("workspaces.diary.openTheWorkspaceOverview"),
                keywords: ["dashboard", "总览"],
                run: () => selectTab("overview"),
            },
            {
                id: "records-today",
                group: workspaceMessage("workspaces.diary.entries"),
                title: workspaceMessage("workspaces.diary.todaySEntries3", { value1: String(state?.records.length || 0) }),
                description: workspaceMessage("workspaces.diary.openTodaySEntriesInEntryCenter"),
                keywords: ["records", "今日记录"],
                run: () => goRecords({ mode: "today" }),
            },
            {
                id: "records-history",
                group: workspaceMessage("workspaces.diary.entries"),
                title: workspaceMessage("workspaces.diary.pastEntries"),
                description: workspaceMessage("workspaces.diary.openEntryCenterAndLoadTheLast"),
                keywords: ["history", "历史记录"],
                run: () => goRecords({ mode: "history" }),
            },
            {
                id: "review",
                group: workspaceMessage("workspaces.diary.review"),
                title: workspaceMessage("workspaces.diary.reviewCenter", { value1: String(reviewStatusText) }),
                description: workspaceMessage("workspaces.diary.viewTheCurrentReviewAndHistory"),
                keywords: ["review", "复盘", "今日复盘", "day review"],
                run: () => selectTab("review"),
            },
            {
                id: "calendar",
                group: workspaceMessage("workspaces.diary.calendar"),
                title: workspaceMessage("workspaces.diary.calendarDetails"),
                description: workspaceMessage("workspaces.diary.viewTheMonthlyCalendarHeatmapAndDaily"),
                keywords: ["calendar", "日历"],
                run: () => selectTab("calendar"),
            },
            {
                id: "calendar-today",
                group: workspaceMessage("workspaces.diary.calendar"),
                title: workspaceMessage("workspaces.diary.jumpToToday"),
                description: workspaceMessage("workspaces.diary.openTheCalendarAtTodaySDate"),
                keywords: ["calendar", "today", "日历", "今天"],
                run: () => {
                    selectTab("calendar");
                    void jumpCalendarToToday();
                },
            },
            {
                id: "projects",
                group: workspaceMessage("workspaces.diary.projects"),
                title: workspaceMessage("workspaces.diary.projectCenter2", { value1: String(state?.projects.length || 0) }),
                description: workspaceMessage("workspaces.diary.viewTheProjectTreeGoalsAndEntries"),
                keywords: ["project", "项目"],
                run: () => goProjects("all"),
            },
            {
                id: "plans",
                group: workspaceMessage("workspaces.diary.navigation"),
                title: workspaceMessage("workspaces.diary.planningCenter"),
                description: workspaceMessage("workspaces.diary.viewDailyWeeklyMonthlyAndAnnualPlans"),
                keywords: ["计划", "周期计划", "明日关注", "下周计划", "下月计划", "年度方向"],
                run: () => selectTab("plans"),
            },
            {
                id: "settings",
                group: workspaceMessage("mobile.action.settings.label"),
                title: workspaceMessage("workspaces.diary.workspaceSettings"),
                description: workspaceMessage("workspaces.diary.setTheCalendarReminderThresholdsAndTemplate"),
                keywords: ["settings", "config", "设置", "配置"],
                run: () => selectTab("settings"),
            },
            {
                id: "notifications",
                group: workspaceMessage("workspaces.diary.notifications"),
                title: workspaceMessage("workspaces.diary.notificationCenter2", { value1: String(notificationCount) }),
                description: workspaceMessage("workspaces.diary.viewRemindersRisksAndDeferredItems"),
                keywords: ["notification", "通知", "提醒"],
                run: () => selectTab("notifications"),
            },
            {
                id: "projects-risk",
                group: workspaceMessage("workspaces.diary.projects"),
                title: workspaceMessage("workspaces.diary.atRiskProjects", { value1: String(riskyProjectCount) }),
                description: workspaceMessage("workspaces.diary.viewOverdueBackloggedOrStalledProjects"),
                keywords: ["project", "risk", "health", "项目", "风险", "健康度"],
                run: () => goProjects("risk"),
            },
        ];

        if (!taskManagementEnabled) {
            return baseCommands;
        }

        return [
            {
                id: "create-task",
                group: workspaceMessage("workspaces.diary.create2"),
                title: workspaceMessage("workspaces.diary.newTask"),
                description: workspaceMessage("workspaces.diary.addToTheNewTasksSectionOf"),
                keywords: ["task", "todo", "任务"],
                run: () => openCreateTaskDialog(),
            },
            ...baseCommands,
            {
                id: "tasks-today",
                group: workspaceMessage("workspaces.diary.tasks5"),
                title: workspaceMessage("workspaces.diary.todaySTasks2", { value1: String(todayTaskCount) }),
                description: workspaceMessage("workspaces.diary.filterTaskCenterToTodaySTasks"),
                keywords: ["today", "task", "todo", "任务", "今天"],
                run: () => goTasks("today"),
            },
            {
                id: "tasks-active",
                group: workspaceMessage("workspaces.diary.tasks5"),
                title: workspaceMessage("workspaces.diary.pendingTasks2", { value1: String(activeTaskCount) }),
                description: workspaceMessage("workspaces.diary.filterTaskCenterToOpenTasks"),
                keywords: ["active", "todo", "待办", "未完成"],
                run: () => goTasks("active"),
            },
            {
                id: "tasks-overdue",
                group: workspaceMessage("workspaces.diary.tasks5"),
                title: workspaceMessage("workspaces.diary.overdueTasks3", { value1: String(overdueTaskCount) }),
                description: workspaceMessage("workspaces.diary.filterTaskCenterToOverdueTasks"),
                keywords: ["overdue", "risk", "风险", "逾期"],
                run: () => goTasks("overdue"),
            },
            {
                id: "tasks-migrate",
                group: workspaceMessage("workspaces.diary.tasks5"),
                title: workspaceMessage("workspaces.diary.suggestedRollovers2", { value1: String(migrateTaskCount) }),
                description: workspaceMessage("workspaces.diary.filterTaskCenterToTasksToCarry"),
                keywords: ["migrate", "迁移"],
                run: () => goTasks("migrate"),
            },
            {
                id: "tasks-risk",
                group: workspaceMessage("workspaces.diary.tasks5"),
                title: workspaceMessage("workspaces.diary.highRiskTasks"),
                description: workspaceMessage("workspaces.diary.filterTaskCenterToHighRiskTasks"),
                keywords: ["risk", "高风险", "风险任务", "停滞", "截止"],
                run: () => goTasks("all", "", "", "risk"),
            },
        ];
    });

    let refreshFlight: Promise<boolean> | null = null;
    let refreshFlightForce = false;
    let workspaceRefreshVersion = 0;
    let workspaceStateVersion = 0;
    let projectRefreshVersion = 0;
    let workspaceLifetime = 0;
    let pendingTask = $state<EnhancedDiaryWorkspaceTask | null>(null);
    let pendingTaskVersion = $state(0);
    let failedRefreshVersion = -1;

    function refreshFromControl(): void {
        void refresh({ forceTaskIndexRefresh: true });
    }

    function refresh(options: { forceTaskIndexRefresh?: boolean } = {}): Promise<boolean> {
        if (!componentAlive || !advancedEnabled) return Promise.resolve(false);
        const forceTaskIndexRefresh = options.forceTaskIndexRefresh === true;
        if (refreshFlight) {
            if (!forceTaskIndexRefresh || refreshFlightForce) return refreshFlight;
            return refreshFlight.then(() => refresh({ forceTaskIndexRefresh: true }));
        }
        const version = workspaceRefreshVersion;
        const lifetime = workspaceLifetime;
        const current = () => componentAlive && advancedEnabled && lifetime === workspaceLifetime && version === workspaceRefreshVersion;
        const run = Promise.resolve().then(async () => {
            let loadSucceeded = false;
            try {
                if (!current()) return false;
                loading = true;
                const nextState = await loadEnhancedDiaryWorkspaceState(plugin, { forceTaskIndexRefresh, translate: workspaceMessage });
                if (!current()) return false;
                state = nextState;
                recoveryConfig = nextState.config;
                loadError = "";
                workspaceStateVersion += 1;
                calendarMonthCache = new Map();
                dayDetailCache = new Map();
                externalWorkspaceRefreshPending = false;
                failedRefreshVersion = -1;
                if (projectRefreshVersion && projectRefreshVersion <= version) {
                    projectRefreshVersion = 0;
                    workspaceMutationVersion += 1;
                }
                if (pendingTask && pendingTaskVersion && pendingTaskVersion <= version) {
                    pendingTask = null;
                    pendingTaskVersion = 0;
                }
                historyRecordsLoaded = false;
                reviewHistoryLoaded = false;
                // Optional panels handle their own errors and must not delay core publication.
                void loadCalendar();
                void loadSelectedDayDetail(selectedCalendarDate);
                if (activeTab === "records" && recordViewMode === "history") {
                    void ensureHistoryRecordsLoaded();
                }
                if (activeTab === "review") {
                    void ensureReviewHistoryLoaded();
                }
                loadSucceeded = true;
                return true;
            } catch (err) {
                if (!current()) return false;
                console.warn("[enhancedDiaryWorkspacePage] load failed", err);
                loadError = err instanceof Error ? err.message : workspaceMessage("workspaces.diary.couldNotReadWorkspaceData");
                if (!state) {
                    try {
                        const config = await loadEnhancedDiaryConfigStrict(plugin);
                        if (current()) recoveryConfig = config;
                    } catch {
                        if (current()) {
                            recoveryConfig = null;
                            loadError += workspaceMessage("workspaces.diary.DiarySettingsAreAlsoUnavailableRestoreFileAccessAndTryAgain");
                        }
                    }
                }
                if (!current()) return false;
                showMessage(workspaceMessage("workspaces.diary.couldNotRefreshTheWorkspaceKeptIts"), 5000);
                return false;
            } finally {
                if (componentAlive && advancedEnabled && lifetime === workspaceLifetime) loading = false;
                if (refreshFlight === run) {
                    refreshFlight = null;
                    refreshFlightForce = false;
                }
                if (loadSucceeded && current()) runPendingStartupAction();
            }
        });
        refreshFlight = run;
        refreshFlightForce = forceTaskIndexRefresh;
        return run;
    }

    let indexRefreshTimer: number | null = null;
    let refreshMutationTail: Promise<void> = Promise.resolve();
    let refreshMutationQueued = false;
    let externalWorkspaceRefreshPending = false;

    function scheduleExternalWorkspaceRefresh(): void {
        if (!componentAlive || !advancedEnabled) return;
        workspaceRefreshVersion += 1;
        externalWorkspaceRefreshPending = true;
        if (actionBusy) return;
        if (indexRefreshTimer) window.clearTimeout(indexRefreshTimer);
        indexRefreshTimer = window.setTimeout(() => {
            indexRefreshTimer = null;
            if (!actionBusy) void drainWorkspaceRefresh();
        }, 120);
    }

    function finishWorkspaceAction(): void {
        if (!componentAlive || !advancedEnabled) return;
        actionBusy = false;
        if (externalWorkspaceRefreshPending) void drainWorkspaceRefresh();
    }

    function beginWorkspaceAction(): void {
        actionBusy = true;
        // A read started before the write must not publish after it.
        workspaceRefreshVersion += 1;
    }

    function handleEnhancedDiaryIndexesUpdated(): void {
        scheduleExternalWorkspaceRefresh();
    }

    function handleTaskDataUpdated(): void {
        scheduleExternalWorkspaceRefresh();
    }

    function drainWorkspaceRefresh(allowWhileBusy = false): Promise<void> {
        if (refreshMutationQueued || !componentAlive || !advancedEnabled) return refreshMutationTail;
        if (failedRefreshVersion === workspaceRefreshVersion) return refreshMutationTail;
        if (indexRefreshTimer) window.clearTimeout(indexRefreshTimer);
        indexRefreshTimer = null;
        refreshMutationQueued = true;
        const lifetime = workspaceLifetime;
        let attemptedVersion = -1;
        const queued = refreshMutationTail.then(async () => {
            while (componentAlive && advancedEnabled && lifetime === workspaceLifetime && externalWorkspaceRefreshPending) {
                if (actionBusy && !allowWhileBusy) break;
                if (refreshFlight) await refreshFlight;
                if (!componentAlive || !advancedEnabled || lifetime !== workspaceLifetime) break;
                if (actionBusy && !allowWhileBusy) break;
                if (!externalWorkspaceRefreshPending) break;
                const version = workspaceRefreshVersion;
                attemptedVersion = version;
                const succeeded = await refresh();
                // A newer event needs another read; a real failure waits for an event or manual retry.
                if (!succeeded && version === workspaceRefreshVersion) {
                    failedRefreshVersion = version;
                    break;
                }
            }
        }).catch((err) => {
            console.warn("[enhancedDiaryWorkspacePage] coordinated refresh failed", err);
        }).finally(() => {
            refreshMutationQueued = false;
            if (componentAlive && advancedEnabled && !actionBusy && externalWorkspaceRefreshPending &&
                (lifetime !== workspaceLifetime || attemptedVersion !== workspaceRefreshVersion)) void drainWorkspaceRefresh();
        });
        refreshMutationTail = queued;
        return queued;
    }

    function refreshAfterWorkspaceMutation(notifyProjectData = false, deferRefresh = false): Promise<void> {
        if (!componentAlive || !advancedEnabled) return Promise.resolve();
        workspaceRefreshVersion += 1;
        externalWorkspaceRefreshPending = true;
        if (notifyProjectData) projectRefreshVersion = workspaceRefreshVersion;
        return deferRefresh ? Promise.resolve() : drainWorkspaceRefresh(true);
    }

    async function saveWorkspaceSettings(config: EnhancedDiaryWorkspaceState["config"]): Promise<boolean> {
        if (settingsSaving || actionBusy) return false;
        const lifetime = workspaceLifetime;
        const current = () => componentAlive && advancedEnabled && lifetime === workspaceLifetime;
        settingsSaving = true;
        try {
            const previousConfig = state?.config || recoveryConfig;
            const previousStorage = previousConfig?.projectStorage;
            const storageChanged = JSON.stringify(previousStorage || {}) !== JSON.stringify(config.projectStorage);
            const notebookChanged = previousConfig?.dailyNotebookId !== config.dailyNotebookId;
            await saveEnhancedDiaryConfig(plugin, config);
            if (!current()) return false;
            recoveryConfig = config;
            if (notebookChanged) {
                workspaceRefreshVersion += 1;
                state = null;
                calendarDays = [];
                selectedDayDetail = null;
                pendingTask = null;
                pendingTaskVersion = 0;
            }
            if (state) {
                state = { ...state, config };
            }
            calendarMonthCache = new Map();
            await loadCalendar();
            let indexMessage = "";
            if (storageChanged) {
                const storageReady = config.projectStorage.mode === "notebook"
                    ? Boolean(config.projectStorage.notebookId)
                    : Boolean(config.projectStorage.parentDocId);
                if (storageReady) {
                    try {
                        const status = await rebuildEnhancedDiaryProjectIndex(config.projectStorage);
                        if (status.lastStatus !== "success") {
                            indexMessage = workspaceMessage("workspaces.diary.settingsSavedRefreshTheProjectIndexFromProjects");
                        }
                    } catch {
                        indexMessage = workspaceMessage("workspaces.diary.settingsSavedRefreshTheProjectIndexFromProjects");
                    }
                }
            }
            if (!current()) return false;
            await refreshAfterWorkspaceMutation(notebookChanged);
            if (!current()) return false;
            showMessage(indexMessage || (storageChanged ? workspaceMessage("workspaces.diary.settingsSavedTheProjectIndexUsesThe") : workspaceMessage("workspaces.diary.workspaceSettingsSaved")), 3500);
            return true;
        } catch (err) {
            if (!current()) return false;
            console.warn("[enhancedDiaryWorkspacePage] save settings failed", err);
            showMessage(err instanceof Error ? err.message : workspaceMessage("workspaces.diary.couldNotSaveWorkspaceSettingsTryAgain"), 4000);
            return false;
        } finally {
            if (current()) settingsSaving = false;
        }
    }

    async function ensureHistoryRecordsLoaded(): Promise<void> {
        if (!componentAlive || !advancedEnabled || !state || historyRecordsLoading || historyRecordsLoaded) return;
        historyRecordsLoading = true;
        const version = workspaceStateVersion;
        const mutation = workspaceRefreshVersion;
        const lifetime = workspaceLifetime;
        const current = () => componentAlive && advancedEnabled && lifetime === workspaceLifetime && version === workspaceStateVersion && mutation === workspaceRefreshVersion;
        try {
            const historyRecords = await loadWorkspaceHistoryRecords(state.date, state.config);
            if (current()) {
                state = { ...state, historyRecords };
                historyRecordsLoaded = true;
            }
        } catch (err) {
            console.warn("[enhancedDiaryWorkspacePage] history records load failed", err);
            if (current()) showMessage(workspaceMessage("workspaces.diary.couldNotLoadPastEntriesTryAgain"), 3000);
        } finally {
            if (componentAlive && advancedEnabled && lifetime === workspaceLifetime) {
                historyRecordsLoading = false;
                if (!current() && activeTab === "records" && recordViewMode === "history" && !historyRecordsLoaded) void ensureHistoryRecordsLoaded();
            }
        }
    }

    async function ensureReviewHistoryLoaded(): Promise<void> {
        if (!componentAlive || !advancedEnabled || !state || reviewHistoryLoading || reviewHistoryLoaded) return;
        reviewHistoryLoading = true;
        const version = workspaceStateVersion;
        const mutation = workspaceRefreshVersion;
        const lifetime = workspaceLifetime;
        const current = () => componentAlive && advancedEnabled && lifetime === workspaceLifetime && version === workspaceStateVersion && mutation === workspaceRefreshVersion;
        try {
            const reviewHistory = await loadWorkspaceReviewHistory(state.config, state.date);
            if (current()) {
                state = { ...state, reviewHistory };
                reviewHistoryLoaded = true;
            }
        } catch (err) {
            console.warn("[enhancedDiaryWorkspacePage] review history load failed", err);
            if (current()) showMessage(workspaceMessage("workspaces.diary.couldNotLoadReviewHistoryTryAgain"), 3000);
        } finally {
            if (componentAlive && advancedEnabled && lifetime === workspaceLifetime) {
                reviewHistoryLoading = false;
                if (!current() && activeTab === "review" && !reviewHistoryLoaded) void ensureReviewHistoryLoaded();
            }
        }
    }

    function selectTab(tab: WorkspaceTab): void {
        quickCreateMenuOpen = false;
        const tabChanged = activeTab !== tab;
        if (tab === "globalCalendar" && tabChanged) previousDiaryTab = activeTab;
        activeTab = tab;
        if (tab === "review") {
            void ensureReviewHistoryLoaded();
        }
        if (mobile && tabChanged) {
            window.requestAnimationFrame(() => mainScrollElement?.scrollTo({ top: 0, behavior: "auto" }));
        }
    }

    function isWorkspaceTab(value: unknown): value is WorkspaceTab {
        return typeof value === "string" && [
            "overview",
            "tasks",
            "projects",
            "records",
            "plans",
            "review",
            "calendar",
            "globalCalendar",
            "notifications",
            "settings",
        ].includes(value);
    }

    function handleWorkspaceTabRequest(event: Event): void {
        const detail = (event as CustomEvent<{ tab?: unknown; action?: unknown }>).detail;
        const tab = detail?.tab;
        if (isWorkspaceTab(tab)) {
            selectTab(tab);
        }
        if (isWorkspaceStartupAction(detail?.action)) {
            pendingStartupAction = detail.action;
            runPendingStartupAction();
        }
    }

    function openCommandPalette(): void {
        quickCreateMenuOpen = false;
        commandPaletteOpen = true;
    }

    function handleWorkspaceKeydown(event: KeyboardEvent): void {
        if (event.defaultPrevented || commandPaletteOpen) return;
        if (editingTask || editingRecord || deletingTask || deletingRecord || migratingTask) return;

        const target = event.target as HTMLElement | null;
        if (target) {
            const tagName = target.tagName.toLowerCase();
            if (["input", "textarea", "select"].includes(tagName)) return;
            if (target.isContentEditable || target.closest('[contenteditable="true"]')) return;
            if (target.closest(".b3-dialog") && !target.closest(".workspace-page")) return;
        }

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            openCommandPalette();
        }
    }

    async function loadSelectedDayDetail(dateStr: string): Promise<void> {
        if (!componentAlive || !advancedEnabled || !state) return;
        const request = ++dayDetailRequestVersion;
        const lifetime = workspaceLifetime;
        const version = workspaceRefreshVersion;
        const active = () => componentAlive && advancedEnabled && lifetime === workspaceLifetime && request === dayDetailRequestVersion;
        const current = () => active() && version === workspaceRefreshVersion && dateStr === selectedCalendarDate;
        selectedCalendarDate = dateStr;
        dayDetailError = "";
        if (dayDetailCache.has(dateStr)) {
            selectedDayDetail = dayDetailCache.get(dateStr) || null;
            dayDetailLoading = false;
            return;
        }
        selectedDayDetail = null;
        dayDetailLoading = true;
        try {
            const detail = await loadWorkspaceDayDetail(parseLocalDate(dateStr), state.config);
            if (!current()) return;
            selectedDayDetail = detail;
            dayDetailCache.set(dateStr, selectedDayDetail);
        } catch (err) {
            if (!current()) return;
            console.warn("[enhancedDiaryWorkspace] load day detail failed", err);
            dayDetailError = workspaceMessage("workspaces.diary.couldNotReadDateDetails");
            showMessage(workspaceMessage("workspaces.diary.couldNotReadDateDetailsTryAgain"), 3000);
        } finally {
            if (active()) dayDetailLoading = false;
        }
    }

    let calendarRequestVersion = 0;
    let dayDetailRequestVersion = 0;

    async function loadCalendar(): Promise<void> {
        if (!componentAlive || !advancedEnabled || !state) return;
        const request = ++calendarRequestVersion;
        const lifetime = workspaceLifetime;
        const version = workspaceRefreshVersion;
        const active = () => componentAlive && advancedEnabled && lifetime === workspaceLifetime && request === calendarRequestVersion;
        const current = () => active() && version === workspaceRefreshVersion;
        const cacheKey = `${calendarDate.getFullYear()}-${calendarDate.getMonth()}`;
        if (calendarMonthCache.has(cacheKey)) {
            calendarDays = calendarMonthCache.get(cacheKey) || [];
            calendarLoading = false;
            return;
        }
        calendarLoading = true;
        try {
            const days = await buildWorkspaceCalendarMonth(
                plugin,
                calendarDate.getFullYear(),
                calendarDate.getMonth(),
                state.config
            );
            if (!current()) return;
            calendarDays = days;
            calendarMonthCache.set(cacheKey, calendarDays);
        } catch (err) {
            console.warn("[enhancedDiaryWorkspacePage] calendar load failed", err);
            if (current()) showMessage(workspaceMessage("workspaces.diary.couldNotLoadTheCalendarTryAgain"), 3000);
        } finally {
            if (active()) calendarLoading = false;
        }
    }

    function openDoc(docId?: string): void {
        if (!docId) {
            showMessage(workspaceMessage("workspaces.diary.relatedDocumentNotFound"), 3000);
            return;
        }
        openDiaryDocument(plugin, docId);
    }

    async function openToday(): Promise<void> {
        await ensureTodayDiaryAndAppendTemplate({ openDoc: true });
    }

    async function ensureTodayDiaryAndAppendTemplate(options: { openDoc: boolean } = { openDoc: false }): Promise<void> {
        if (!state) {
            showMessage(workspaceMessage("workspaces.diary.saveDiarySettingsAndReloadTheWorkspace"), 4000);
            return;
        }
        if (actionBusy) return;
        const lifetime = workspaceLifetime;
        beginWorkspaceAction();
        try {
            const result = await getOrCreateTodayDiaryDocument(plugin, state.config, { ensureTemplate: true });
            if (!componentAlive || !advancedEnabled || lifetime !== workspaceLifetime) return;
            if (!result.ok || !result.docId) {
                const messages: Record<string, string> = {
                    missing_notebook: "请先在强化日记设置中选择日记笔记本。",
                    index_not_ready: workspaceMessage("workspaces.diary.theDiaryIndexIsNotReadyTryAgainLater"),
                    existing_doc_unreadable: workspaceMessage("workspaces.diary.todaySDiaryExistsItsContentIsUnavailableTryLater"),
                    create_failed: workspaceMessage("workspaces.diary.couldNotCreateTodaySDiaryCheckTheNotebookSettings"),
                    read_failed: workspaceMessage("workspaces.diary.todaySDiaryExistsRefreshToReadItsContent"),
                    metadata_pending: workspaceMessage("workspaces.diary.todaySDiaryExistsButItsMetadataIsUnavailableDoNotCreateItAgain"),
                    creation_unknown: workspaceMessage("workspaces.diary.couldNotVerifyDiaryCreationConfirmThatItExistsBeforeTryingAgain"),
                    out_of_scope: workspaceMessage("workspaces.diary.theDiaryLocationIsInvalidTheActionStopped"), date_mismatch: workspaceMessage("workspaces.diary.theDiaryDateIsInvalidTheActionStopped"),
                };
                showMessage(result.message || messages[result.reason || ""] || workspaceMessage("workspaces.review.actionFailed"), 5000);
                return;
            }
            if (options.openDoc) openDiaryDocument(plugin, result.docId);
            showMessage(result.created ? workspaceMessage("workspaces.diary.todaySDiaryWasCreatedWithThe") : result.templateChanged ? workspaceMessage("workspaces.diary.todaySTemplateIsNowComplete") : workspaceMessage("workspaces.diary.todaySTemplateWasAlreadyComplete"), 3000);
            await refreshAfterWorkspaceMutation();
        } finally {
            if (lifetime === workspaceLifetime) finishWorkspaceAction();
        }
    }

    async function appendTodayTemplate(): Promise<void> {
        await ensureTodayDiaryAndAppendTemplate({ openDoc: false });
    }

    async function openTodayAndAppendTemplate(): Promise<void> {
        await ensureTodayDiaryAndAppendTemplate({ openDoc: true });
    }

    function openCreateTaskDialog(input: Partial<GenerateTasksPlusTaskInput> = {}): void {
        if (!taskManagementEnabled) {
            showMessage(workspaceMessage("workspaces.diary.taskManagementIsDisabled"), 3000);
            return;
        }
        openTaskEditorSvelteDialog({
            mode: "create",
            initialInput: input,
            projectStorage: state?.config.projectStorage,
            tagSuggestions: getTaskTagSuggestions(),
            onSubmit: async (taskInput) => {
                return await submitNewTaskForWorkspace(taskInput);
            },
        });
    }

    async function submitNewTaskForWorkspace(input: GenerateTasksPlusTaskInput): Promise<boolean> {
        if (!componentAlive || !advancedEnabled || !state) return false;
        if (!taskManagementEnabled) {
            showMessage(workspaceMessage("workspaces.diary.taskManagementIsDisabled"), 3000);
            return false;
        }
        if (actionBusy) return false;
        const lifetime = workspaceLifetime;
        beginWorkspaceAction();
        try {
            const todayDoc = await getOrCreateTodayDiaryDocument(plugin, state.config, { ensureTemplate: true });
            if (!componentAlive || !advancedEnabled || lifetime !== workspaceLifetime) return false;
            if (!todayDoc.ok || !todayDoc.docId) {
                const reasonHints: Record<string, string> = {
                    metadata_pending: workspaceMessage("workspaces.diary.documentMetadataIsNotReady"), index_not_ready: workspaceMessage("workspaces.diary.couldNotVerifyTheDiaryIndex"),
                    read_failed: workspaceMessage("workspaces.diary.diaryContentUnavailable"), out_of_scope: workspaceMessage("workspaces.diary.unexpectedDiaryLocation"), date_mismatch: workspaceMessage("workspaces.diary.unexpectedDiaryDate"),
                };
                showMessage(todayDoc.message || (todayDoc.created
                    ? workspaceMessage("workspaces.diary.todaySDiaryExistsButTaskWritingIsUnavailableNoTaskWasSaved")
                    : todayDoc.reason === "creation_unknown" ? workspaceMessage("workspaces.diary.couldNotVerifyDiaryCreationNoTaskWasSaved")
                    : todayDoc.reason === "existing_doc_unreadable" ? workspaceMessage("workspaces.diary.todaySDiaryExistsButIsUnavailableNoTaskWasSaved")
                        : workspaceMessage("workspaces.diary.noTaskWasSavedCheckTheDiaryLocationDateAndIndex")) + (reasonHints[todayDoc.reason || ""] || ""), 5000);
                return false;
            }
            const result = await addNewTaskToDiary({
                docId: todayDoc.docId,
                task: input,
                dailyNotebookId: state.config.dailyNotebookId!,
                expectedDate: formatDiaryAttrDate(new Date()),
                headingStructure: state.config.headingStructure,
                mapping: state.config.templateFieldMapping,
                projectStorage: state.config.projectStorage,
            });
            if (!componentAlive || !advancedEnabled || lifetime !== workspaceLifetime) return result.ok;
            if (result.ok) {
                showMessage(result.message || (result.partial ? workspaceMessage("workspaces.diary.taskSavedSomeIndexOrLinkChanges") : workspaceMessage("workspaces.diary.taskAddedToTheNewTasksSection2")), result.partial || result.message ? 5000 : 3000);
                void refreshAfterWorkspaceMutation(true, true);
                return true;
            } else {
                showMessage(result.message || workspaceMessage("workspaces.diary.couldNotAddTheTask"), 4000);
                return false;
            }
        } catch (err) {
            if (componentAlive && advancedEnabled && lifetime === workspaceLifetime) showMessage(err instanceof Error ? err.message : workspaceMessage("workspaces.diary.couldNotAddTheTask"), 4000);
            return false;
        } finally {
            if (lifetime === workspaceLifetime) finishWorkspaceAction();
        }
    }

    function convertRecordToTask(record: EnhancedDiaryWorkspaceRecord): void {
        if (!taskManagementEnabled) {
            showMessage(workspaceMessage("workspaces.diary.taskManagementIsDisabled"), 3000);
            return;
        }
        const firstContentLine = record.content
            .split("\n")
            .map((line) => line.trim())
            .find(Boolean);
        openTaskEditorSvelteDialog({
            mode: "create",
            initialInput: {
                taskname: firstContentLine || record.headingTitle,
                tags: record.tags || [record.categoryTitle].filter(Boolean),
                projectTargetId: record.projectTargetId,
            },
            projectStorage: state?.config.projectStorage,
            tagSuggestions: getTaskTagSuggestions(),
            onSubmit: async (input) => {
                const result = await submitNewTaskForWorkspace(input);
                if (result) {
                    showMessage(workspaceMessage("workspaces.diary.taskCreated"), 3000);
                    if (!record.headingBlockId) {
                        showMessage(workspaceMessage("workspaces.diary.taskCreatedOpenTheDiaryToRemove"), 4000);
                        return true;
                    }
                    openDeleteRecordSvelteDialog({
                        record,
                        title: workspaceMessage("workspaces.diary.deleteSourceEntry"),
                        message: workspaceMessage("workspaces.diary.taskCreatedDeleteTheSourceEntry"),
                        onConfirm: async () => {
                            const expectedDate = record.date ? record.date.replace(/-/g, "") : "";
                            if (!expectedDate || expectedDate.length !== 8) {
                                showMessage(workspaceMessage("workspaces.diary.invalidEntryDateRefreshTheWorkspaceAnd"), 4000);
                                return false;
                            }
                            const deleteResult = await deleteQuickRecord(record, {
                                dailyNotebookId: state.config.dailyNotebookId!,
                                expectedDate,
                            });
                            if (deleteResult.ok) {
                                await refreshAfterWorkspaceMutation(true);
                                return true;
                            }
                            return false;
                        }
                    });
                    return true;
                }
                return false;
            }
        });
    }

    function openEditTaskDialog(task: EnhancedDiaryWorkspaceTask): void {
        if (pendingTask?.blockId === task.blockId) return;
        editingTask = task;
        openTaskEditorSvelteDialog({
            mode: "edit",
            task,
            initialInput: {
                taskname: task.taskname,
                priority: task.priority,
                startDate: task.startDate,
                deadline: task.deadline,
                recurrence: task.recurrence,
                reminder: task.reminder,
                location: task.location,
                tags: task.tags,
                projectTargetId: task.projectTargetId,
            },
            projectStorage: state?.config.projectStorage,
            tagSuggestions: getTaskTagSuggestions(),
            onSubmit: async (input) => {
                return await editTask(input);
            },
            onClose: () => {
                editingTask = null;
            },
        });
    }

    async function editTask(input: GenerateTasksPlusTaskInput): Promise<boolean> {
        if (!editingTask || actionBusy || pendingTask?.blockId === editingTask.blockId) return false;
        beginWorkspaceAction();
        try {
            const result = await updateWorkspaceTask(editingTask, input, state.config.projectStorage);
            if (result.ok) {
                showMessage(result.partial ? result.message || workspaceMessage("workspaces.diary.taskUpdatedSomeProjectLinksCouldNot") : workspaceMessage("workspaces.diary.taskUpdated"), result.partial ? 5000 : 3000);
                editingTask = null;
                await refreshAfterWorkspaceMutation(true);
                return true;
            } else {
                showMessage(result.message || workspaceMessage("workspaces.diary.couldNotUpdateTheTask"), 4000);
                return false;
            }
        } finally {
            finishWorkspaceAction();
        }
    }

    async function toggleTask(task: EnhancedDiaryWorkspaceTask): Promise<void> {
        if (!componentAlive || !advancedEnabled || actionBusy || pendingTask) return;
        const lifetime = workspaceLifetime;
        beginWorkspaceAction();
        pendingTask = task;
        pendingTaskVersion = 0;
        try {
            const result = await toggleWorkspaceTaskComplete(task, !task.completed);
            if (!componentAlive || !advancedEnabled || lifetime !== workspaceLifetime) return;
            if (result.ok) {
                showMessage(result.partial ? result.message || workspaceMessage("workspaces.diary.taskStatusUpdatedSomeProjectLinksCould") : workspaceMessage("workspaces.diary.taskStatusUpdated"), result.partial ? 5000 : 3000);
                void refreshAfterWorkspaceMutation(true, true);
                pendingTaskVersion = workspaceRefreshVersion;
            } else {
                pendingTask = null;
                showMessage(result.message || workspaceMessage("workspaces.diary.couldNotUpdateTaskStatus"), 3000);
            }
        } catch (err) {
            if (componentAlive && advancedEnabled && lifetime === workspaceLifetime) {
                pendingTask = null;
                showMessage(err instanceof Error ? err.message : workspaceMessage("workspaces.diary.couldNotUpdateTaskStatus"), 4000);
            }
        } finally {
            if (lifetime === workspaceLifetime) finishWorkspaceAction();
        }
    }

    async function confirmDeleteTask(task: EnhancedDiaryWorkspaceTask | null, mode: "log" | "delete"): Promise<boolean> {
        if (!state || !task || actionBusy || pendingTask?.blockId === task.blockId) return false;
        beginWorkspaceAction();
        try {
            const result = await deleteWorkspaceTask(plugin, state.config, task, mode);
            if (result.ok) {
                showMessage(workspaceMessage("workspaces.diary.taskDeleted"), 3000);
                deletingTask = null;
                await refreshAfterWorkspaceMutation(true);
                return true;
            } else {
                showMessage(result.message || workspaceMessage("workspaces.diary.couldNotDeleteTheTask"), 4000);
                return false;
            }
        } finally {
            finishWorkspaceAction();
        }
    }

    async function confirmMigrateTask(task = migratingTask): Promise<boolean> {
        if (!state || !task || actionBusy || pendingTask?.blockId === task.blockId) return false;
        if (task.isTodayTask || task.sourceKind === "migrated") {
            showMessage(workspaceMessage("workspaces.diary.theTaskIsAlreadyInTodayS"), 3000);
            return false;
        }
        beginWorkspaceAction();
        try {
            const result = await migrateWorkspaceTaskToToday(plugin, state.config, task);
            if (result.ok) {
                showMessage(workspaceMessage("workspaces.diary.taskCarriedOverToTodaySDiary"), 3000);
                migratingTask = null;
                await refreshAfterWorkspaceMutation(true);
                return true;
            } else if (result.changed) {
                showMessage(result.message || workspaceMessage("workspaces.diary.taskMovedAFollowUpStepFailed"), 4000);
                migratingTask = null;
                await refreshAfterWorkspaceMutation(true);
                return true;
            } else {
                showMessage(result.message || workspaceMessage("workspaces.diary.couldNotCarryOverTheTask"), 4000);
                return false;
            }
        } finally {
            finishWorkspaceAction();
        }
    }

    async function postponeTask(task: EnhancedDiaryWorkspaceTask, target: "tomorrow" | "nextWeek"): Promise<void> {
        if (actionBusy || pendingTask?.blockId === task.blockId) return;
        beginWorkspaceAction();
        try {
            const result = await postponeWorkspaceTask(task, target);
            if (result.ok) {
                const message = result.partial
                    ? (result.message || workspaceMessage("workspaces.diary.taskPostponedSomeProjectLinksCouldNotSync"))
                    : (target === "tomorrow" ? workspaceMessage("workspaces.diary.taskPostponedToTomorrow") : workspaceMessage("workspaces.diary.taskPostponedToNextWeek"));
                showMessage(message, result.partial ? 5000 : 3000);
                await refreshAfterWorkspaceMutation(true);
            } else {
                showMessage(result.message || workspaceMessage("workspaces.diary.couldNotPostponeTheTask"), 4000);
            }
        } finally {
            finishWorkspaceAction();
        }
    }

    async function batchCompleteTasks(tasks: EnhancedDiaryWorkspaceTask[]): Promise<void> {
        if (actionBusy || pendingTask || tasks.length === 0) return;
        beginWorkspaceAction();
        try {
            const result = await completeWorkspaceTasksSequentially(tasks);
            const message = result.partialCount > 0
                ? `已完成 ${result.successCount}/${result.total} 个任务，其中 ${result.partialCount} 个项目关系同步不完整`
                : `已完成 ${result.successCount}/${result.total} 个任务`;
            showMessage(message, result.partialCount > 0 ? 5000 : 3000);
            await refreshAfterWorkspaceMutation(result.successCount > 0);
        } finally {
            finishWorkspaceAction();
        }
    }

    async function batchPostponeTasks(tasks: EnhancedDiaryWorkspaceTask[], target: "tomorrow" | "nextWeek"): Promise<void> {
        if (actionBusy || pendingTask || tasks.length === 0) return;
        beginWorkspaceAction();
        try {
            const targets = tasks.filter((task) => !task.completed);
            let successCount = 0;
            let partialCount = 0;
            let failedCount = 0;
            for (const task of targets) {
                try {
                    const result = await postponeWorkspaceTask(task, target);
                    if (result.ok) {
                        successCount += 1;
                        if (result.partial) partialCount += 1;
                    } else {
                        failedCount += 1;
                    }
                } catch {
                    failedCount += 1;
                }
            }
            const baseMessage = target === "tomorrow"
                ? `已推迟 ${successCount}/${targets.length} 个任务到明天`
                : `已推迟 ${successCount}/${targets.length} 个任务到下周`;
            const message = partialCount > 0 || failedCount > 0
                ? `${baseMessage}（${partialCount > 0 ? `${partialCount} 个项目关系同步不完整` : ""}${partialCount > 0 && failedCount > 0 ? "、" : ""}${failedCount > 0 ? `${failedCount} 个失败` : ""}）`
                : baseMessage;
            const hasChange = successCount > 0 || partialCount > 0;
            showMessage(message, hasChange ? 5000 : 3000);
            await refreshAfterWorkspaceMutation(hasChange);
        } finally {
            finishWorkspaceAction();
        }
    }

    async function createRecord(
        input: QuickRecordDialogSubmitInput
    ): Promise<boolean> {
        if (!componentAlive || !advancedEnabled || !state || actionBusy) return false;
        const lifetime = workspaceLifetime;
        beginWorkspaceAction();
        try {
            const result = await addWorkspaceQuickRecord(plugin, state.config, input.categoryTitle, input.content, input);
            if (!componentAlive || !advancedEnabled || lifetime !== workspaceLifetime) return result.ok;
            if (result.ok) {
                showMessage(result.message || (result.partial ? workspaceMessage("workspaces.diary.entrySavedSomeIndexOrLinkChanges") : workspaceMessage("workspaces.diary.entryAddedToTheQuickEntriesSection2")), result.partial || result.message ? 5000 : 3000);
                void refreshAfterWorkspaceMutation(true, true);
                return true;
            } else {
                showMessage(result.message || workspaceMessage("workspaces.diary.couldNotAddTheEntry"), 4000);
                return false;
            }
        } catch (err) {
            if (componentAlive && advancedEnabled && lifetime === workspaceLifetime) showMessage(err instanceof Error ? err.message : workspaceMessage("workspaces.diary.couldNotAddTheEntry"), 4000);
            return false;
        } finally {
            if (lifetime === workspaceLifetime) finishWorkspaceAction();
        }
    }

    function openQuickRecordDialogForWorkspace(initialProjectTargetId?: string | Event): void {
        const projectTargetId = typeof initialProjectTargetId === "string" ? initialProjectTargetId : "";
        openQuickRecordSvelteDialog({
            mode: "create",
            suggestedCategories: state?.config?.recordCategorySuggestions || ["未分类", "想法", "问题", "决策", "日志"],
            projectStorage: state?.config.projectStorage,
            initialProjectTargetId: projectTargetId,
            onSubmit: async (input) => {
                return await createRecord(input);
            },
        });
    }

    async function openArchiveProjectForWorkspace(targetId: string): Promise<void> {
        if (!state || actionBusy || archivePrecheckActive) return;
        archivePrecheckActive = true;
        let dialogOpened = false;
        try {
            const context = await getEnhancedDiaryProjectLifecycleContext(state.config.projectStorage, targetId);
            let latestTasks: EnhancedDiaryWorkspaceTask[];
            try {
                latestTasks = await queryWorkspaceTasks(state.config, state.date, plugin, {
                    forceIndexRefresh: true,
                    requireFreshIndex: true,
                });
            } catch (reason) {
                const detail = reason instanceof Error ? reason.message : String(reason);
                showMessage(workspaceMessage("workspaces.diary.couldNotVerifyOpenProjectTasksThe", { value1: String(detail) }), 5000);
                return;
            }
            const affectedIds = new Set(context.affectedTargetIds);
            const pendingTasks = latestTasks.filter((task) =>
                !task.completed && Boolean(task.projectTargetId) && affectedIds.has(task.projectTargetId!),
            );
            openArchiveProjectDialog({
                projectName: context.target.title,
                projectPath: context.target.pathTitles,
                descendantCount: context.descendantCount,
                pendingTaskCount: pendingTasks.length,
                onSelect: async (mode) => {
                    if (!state || actionBusy) return { accepted: false };
                    beginWorkspaceAction();
                    try {
                        if (mode === "verify_and_archive" || mode === "complete_and_archive") {
                            let currentPendingTasks: EnhancedDiaryWorkspaceTask[];
                            try {
                                const currentContext = await getEnhancedDiaryProjectLifecycleContext(state.config.projectStorage, targetId);
                                const currentTasks = await queryWorkspaceTasks(state.config, state.date, plugin, {
                                    forceIndexRefresh: true,
                                    requireFreshIndex: true,
                                });
                                const currentAffectedIds = new Set(currentContext.affectedTargetIds);
                                currentPendingTasks = currentTasks.filter((task) =>
                                    !task.completed && Boolean(task.projectTargetId) && currentAffectedIds.has(task.projectTargetId!),
                                );
                            } catch (reason) {
                                const detail = reason instanceof Error ? reason.message : String(reason);
                                showMessage(workspaceMessage("workspaces.diary.couldNotVerifyOpenProjectTasksThe", { value1: String(detail) }), 5000);
                                return { accepted: false };
                            }
                            if (mode === "verify_and_archive" && currentPendingTasks.length > 0) {
                                return {
                                    accepted: false,
                                    pendingTaskCount: currentPendingTasks.length,
                                    message: `检测到项目中新出现 ${currentPendingTasks.length} 条未完成任务，请重新选择归档方式。`,
                                };
                            }
                            if (mode === "complete_and_archive") {
                                const relationSnapshots = currentPendingTasks.map((task) => ({
                                    blockId: task.blockId,
                                    projectTargetId: task.projectTargetId,
                                    hiddenProjectTargetId: task.hiddenProjectTargetId,
                                    visibleProjectTargetId: task.visibleProjectTargetId,
                                    projectRelationStatus: task.projectRelationStatus,
                                }));
                                const batchResult = await completeWorkspaceTasksSequentially(currentPendingTasks);
                                await refreshAfterWorkspaceMutation(batchResult.successCount > 0);
                                if (batchResult.failedCount > 0) {
                                    showMessage(workspaceMessage("workspaces.diary.taskResultsCompletedFailedTheProjectWas", { value1: String(batchResult.successCount), value2: String(batchResult.failedCount) }), 5000);
                                    return { accepted: false };
                                }
                                try {
                                    const finalContext = await getEnhancedDiaryProjectLifecycleContext(state.config.projectStorage, targetId);
                                    const finalTasks = await queryWorkspaceTasks(state.config, state.date, plugin, {
                                        forceIndexRefresh: true,
                                        requireFreshIndex: true,
                                    });
                                    const finalTaskMap = new Map(finalTasks.map((t) => [t.blockId, t]));
                                    const invalidTasks = relationSnapshots.filter((snapshot) => {
                                        const finalTask = finalTaskMap.get(snapshot.blockId);
                                        if (!finalTask) return true;
                                        if (!finalTask.completed) return true;
                                        if (finalTask.projectTargetId !== snapshot.projectTargetId) return true;
                                        if (finalTask.hiddenProjectTargetId !== snapshot.hiddenProjectTargetId) return true;
                                        if (finalTask.visibleProjectTargetId !== snapshot.visibleProjectTargetId) return true;
                                        if (snapshot.projectRelationStatus === "normal" && finalTask.projectRelationStatus !== "normal") return true;
                                        return false;
                                    });
                                    if (invalidTasks.length > 0) {
                                        return {
                                            accepted: false,
                                            message: `已完成 ${batchResult.successCount} 条任务，但有 ${invalidTasks.length} 条任务的项目关系未通过校验，项目尚未归档，请刷新或检查关系。`,
                                        };
                                    }
                                    const finalAffectedIds = new Set(finalContext.affectedTargetIds);
                                    const finalPendingTasks = finalTasks.filter((task) =>
                                        !task.completed && Boolean(task.projectTargetId) && finalAffectedIds.has(task.projectTargetId!),
                                    );
                                    if (finalPendingTasks.length > 0) {
                                        return {
                                            accepted: false,
                                            pendingTaskCount: finalPendingTasks.length,
                                            message: `完成过程中又检测到 ${finalPendingTasks.length} 条新的未完成任务，已完成的任务保持完成，请再次确认。`,
                                        };
                                    }
                                } catch (reason) {
                                    const detail = reason instanceof Error ? reason.message : String(reason);
                                    const message = `已完成 ${batchResult.successCount} 条任务，但无法确认最新任务状态，项目未归档：${detail}`;
                                    showMessage(message, 5500);
                                    return { accepted: false, message };
                                }
                            }
                        }
                        const result = await archiveEnhancedDiaryProject(state.config.projectStorage, targetId);
                        if (result.status === "blocked") {
                            showMessage(result.message, 4500);
                            return { accepted: false };
                        }
                        await refreshAfterWorkspaceMutation(true);
                        if (result.status === "partial" && result.unverifiedTargetIds.length > 0) {
                            showMessage(workspaceMessage("workspaces.diary.archivingIsIncompleteCouldNotVerifyProject", { value1: String(result.unverifiedTargetIds.length) }), 5500);
                            return { accepted: false };
                        }
                        if (result.status === "partial") {
                            showMessage(workspaceMessage("workspaces.diary.projectArchivedRefreshTheIndexToUpdate"), 5000);
                            return { accepted: true };
                        }
                        showMessage(workspaceMessage("workspaces.diary.projectArchivedItsDocumentsAndDiaryContent"), 3000);
                        return { accepted: true };
                    } catch (reason) {
                        showMessage(reason instanceof Error ? reason.message : workspaceMessage("workspaces.diary.couldNotArchiveTheProject"), 4500);
                        return { accepted: false };
                    } finally {
                        finishWorkspaceAction();
                    }
                },
                onClose: () => {
                    archivePrecheckActive = false;
                },
            });
            dialogOpened = true;
        } catch (reason) {
            const detail = reason instanceof Error ? reason.message : String(reason);
            showMessage(workspaceMessage("workspaces.diary.couldNotVerifyTheProjectScopeThe", { value1: String(detail) }), 5000);
        } finally {
            if (!dialogOpened) archivePrecheckActive = false;
        }
    }

    async function restoreProjectForWorkspace(targetId: string): Promise<void> {
        if (!state || actionBusy) return;
        beginWorkspaceAction();
        try {
            const result = await restoreEnhancedDiaryProject(state.config.projectStorage, targetId);
            if (result.status === "blocked") {
                showMessage(result.message, 4000);
                return;
            }
            await refreshAfterWorkspaceMutation(true);
            if (result.status === "partial" && result.unverifiedTargetIds.length > 0) {
                showMessage(workspaceMessage("workspaces.diary.restoreIsIncompleteCouldNotVerifyProject", { value1: String(result.unverifiedTargetIds.length) }), 5500);
                return;
            }
            if (result.status === "partial") {
                showMessage(workspaceMessage("workspaces.diary.projectRestoredRefreshTheIndexToUpdate"), 5000);
                return;
            }
            showMessage(workspaceMessage("workspaces.diary.projectRestored"), 3000);
        } catch (reason) {
            showMessage(reason instanceof Error ? reason.message : workspaceMessage("workspaces.diary.couldNotRestoreTheProject"), 4500);
        } finally {
            finishWorkspaceAction();
        }
    }

    async function resolveProjectRecord(
        item: EnhancedDiaryProjectRecordIndexItem,
    ): Promise<EnhancedDiaryWorkspaceRecord | null> {
        if (!state) return null;
        const loaded = [...state.records, ...state.historyRecords].find((record) =>
            record.headingBlockId === item.headingBlockId || record.id === item.id
        );
        if (loaded) return loaded;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return null;
        const date = parseLocalDate(item.date);
        const records = await queryQuickRecordsInDateRange({
            startDate: date,
            endDate: date,
            includeToday: true,
            config: state.config,
        });
        return records.find((record) => record.headingBlockId === item.headingBlockId || record.id === item.id) || null;
    }

    async function openProjectRecordAction(
        item: EnhancedDiaryProjectRecordIndexItem,
        action: (record: EnhancedDiaryWorkspaceRecord) => void,
    ): Promise<void> {
        try {
            const record = await resolveProjectRecord(item);
            if (!record) {
                showMessage(workspaceMessage("workspaces.diary.couldNotReadTheFullEntryBlock"), 4000);
                return;
            }
            action(record);
        } catch (error) {
            console.warn("[enhancedDiaryWorkspacePage] load project record failed", error);
            showMessage(workspaceMessage("workspaces.diary.couldNotReadProjectEntriesTryAgain"), 4000);
        }
    }

    async function confirmDeleteRecord(record: EnhancedDiaryWorkspaceRecord | null): Promise<boolean> {
        if (!record || actionBusy) return false;
        beginWorkspaceAction();
        try {
            const expectedDate = record.date ? record.date.replace(/-/g, "") : "";
            if (!expectedDate || expectedDate.length !== 8) {
                showMessage(workspaceMessage("workspaces.diary.invalidEntryDateRefreshTheWorkspaceAnd"), 4000);
                return false;
            }
            const result = await deleteQuickRecord(record, {
                dailyNotebookId: state.config.dailyNotebookId!,
                expectedDate,
            });
            if (result.ok) {
                showMessage(workspaceMessage("workspaces.diary.entryDeleted"), 3000);
                deletingRecord = null;
                await refreshAfterWorkspaceMutation(true);
                return true;
            } else {
                showMessage(result.message || workspaceMessage("workspaces.diary.couldNotDeleteTheEntry"), 4000);
                return false;
            }
        } finally {
            finishWorkspaceAction();
        }
    }

    function openEditRecordDialog(record: EnhancedDiaryWorkspaceRecord): void {
        editingRecord = record;
        openQuickRecordSvelteDialog({
            mode: "edit",
            initialCategoryTitle: record.categoryTitle,
            initialContent: record.content,
            initialTags: record.tags,
            initialProjectTargetId: record.projectTargetId,
            initialIsKeyRecord: record.isKeyRecord,
            projectStorage: state?.config.projectStorage,
            suggestedCategories: state?.config?.recordCategorySuggestions || [],
            onSubmit: async (input) => {
                return await editRecord(input);
            },
            onClose: () => {
                editingRecord = null;
            },
        });
    }

    function openDeleteTaskDialog(task: EnhancedDiaryWorkspaceTask): void {
        deletingTask = task;
        openDeleteTaskSvelteDialog({
            task,
            onSelect: async (mode) => {
                return confirmDeleteTask(task, mode);
            },
            onClose: () => {
                deletingTask = null;
            },
        });
    }

    function openDeleteRecordDialog(record: EnhancedDiaryWorkspaceRecord): void {
        deletingRecord = record;
        openDeleteRecordSvelteDialog({
            record,
            onConfirm: async () => {
                return confirmDeleteRecord(record);
            },
            onClose: () => {
                deletingRecord = null;
            },
        });
    }

    function openMigrateTaskDialog(task: EnhancedDiaryWorkspaceTask): void {
        if (!state) return;
        openMigrateTaskSvelteDialog({
            task,
            today: state.today,
            onConfirm: async () => {
                return confirmMigrateTask(task);
            },
            onClose: () => {
                migratingTask = null;
            },
        });
    }

    async function editRecord(
        input: QuickRecordDialogSubmitInput
    ): Promise<boolean> {
        if (!editingRecord || actionBusy) return false;
        beginWorkspaceAction();
        try {
            const expectedDate = editingRecord.date ? editingRecord.date.replace(/-/g, "") : "";
            if (!expectedDate || expectedDate.length !== 8) {
                showMessage(workspaceMessage("workspaces.diary.invalidEntryDateRefreshTheWorkspaceAnd"), 4000);
                return false;
            }
            const result = await updateQuickRecord(editingRecord, input.content, {
                dailyNotebookId: state.config.dailyNotebookId!,
                expectedDate,
                projectStorage: state.config.projectStorage,
            }, input);
            if (result.ok) {
                showMessage(result.message || workspaceMessage("workspaces.diary.entryUpdated"), result.message ? 5000 : 3000);
                editingRecord = null;
                await refreshAfterWorkspaceMutation(true);
                return true;
            } else {
                showMessage(result.message || workspaceMessage("workspaces.diary.couldNotUpdateTheEntry"), 4000);
                return false;
            }
        } finally {
            finishWorkspaceAction();
        }
    }

    function searchWorkspaceCommands(query: string): WorkspaceCommand[] {
        if (!state) return [];
        return searchWorkspaceContent(query, state, taskManagementEnabled, workspaceMessage, {
            onOpenTask: openTaskSearchResult,
            onOpenRecord: goRecords,
            onOpenProject: openProjectSearchResult,
            onOpenNotification: openNotificationSearchResult,
            onGoReview: () => selectTab("review"),
            onOpenDoc: openDoc,
        });
    }

    function openTaskSearchResult(task: EnhancedDiaryWorkspaceTask): void {
        goTasks({
            completionScope: task.completed ? "completed" : "active",
            taskBlockId: task.blockId,
            view: "list",
        });
    }

    function openProjectSearchResult(targetId: string): void {
        projectSelectTargetId = targetId; projectSelectVersion += 1; selectTab("projects");
    }

    function openNotificationSearchResult(notificationId: string): void {
        notificationSelectId = notificationId; notificationSelectVersion += 1; selectTab("notifications");
    }

    async function openProjectRelationRepair(item: EnhancedDiaryWorkspaceNotification): Promise<void> {
        if (!state) return;
        const task = item.relationEntityKind === "task" ? state.tasks.find((value) => value.blockId === item.relatedTaskId) : undefined;
        const record = item.relationEntityKind === "record"
            ? [...state.records, ...state.historyRecords].find((value) => value.headingBlockId === item.relatedRecordId)
            : undefined;
        if (!task && !record) { showMessage(workspaceMessage("workspaces.diary.thisContentHasChangedRefreshTheWorkspace"), 3500); return; }
        const index = await readEnhancedDiaryProjectIndex(state.config.projectStorage);
        const status = task?.projectRelationStatus || record?.projectRelationStatus || "invalid_target";
        openProjectRelationRepairDialog({
            index, status,
            contentLabel: task?.taskname || record?.content?.trim().replace(/\s+/g, " ").slice(0, 120) || record?.headingTitle || workspaceMessage("workspaces.diary.untitledContent"),
            hiddenProjectTargetId: task?.hiddenProjectTargetId || record?.hiddenProjectTargetId,
            visibleProjectTargetId: task?.visibleProjectTargetId || record?.visibleProjectTargetId,
            projectTargetId: task?.projectTargetId || record?.projectTargetId,
            onSelect: async (mode: ProjectRelationRepairMode, replacementTargetId?: string) => {
                try {
                    await repairEnhancedDiaryProjectRelation({
                        index, mode, replacementTargetId,
                        target: task ? {
                            kind: "task", relationBlockId: task.blockId,
                            hiddenTargetId: task.hiddenProjectTargetId, visibleTargetId: task.visibleProjectTargetId,
                        } : {
                            kind: "record", relationBlockId: record!.headingBlockId!,
                            contentBlockIds: record!.contentBlockIds || [],
                            hiddenTargetId: record!.hiddenProjectTargetId, visibleTargetId: record!.visibleProjectTargetId,
                        },
                    });
                    await refreshAfterWorkspaceMutation(true);
                    showMessage(workspaceMessage("workspaces.diary.projectLinkRepaired"), 2500);
                    return true;
                } catch (reason) {
                    showMessage(reason instanceof Error ? reason.message : workspaceMessage("workspaces.diary.couldNotRepairTheLink"), 4500);
                    return false;
                }
            },
        });
    }

    async function validateReviewWriteTarget(card: EnhancedDiaryWorkspaceReviewCard): Promise<boolean> {
        if (!state || !card.docId) return false;
        const check = await validateEnhancedDiaryWriteTarget(
            card.docId,
            state.config.dailyNotebookId!,
            formatDiaryAttrDate(card.targetDate)
        );
        if (check.status !== "valid") {
            showMessage(workspaceMessage("workspaces.diary.theDiaryLocationOrDateHasChanged2"), 4000);
            await refreshAfterWorkspaceMutation();
            return false;
        }
        return true;
    }

    async function appendReviewTemplate(card: EnhancedDiaryWorkspaceReviewCard): Promise<void> {
        if (!state || !card.docId) {
            showMessage(workspaceMessage("workspaces.diary.createTheDiaryBeforeAddingItsTemplate"), 3000);
            return;
        }
        if (!await validateReviewWriteTarget(card)) return;
        const result = await appendTemplateToDiary({
            docId: card.docId,
            period: card.period,
            template: state.config.templates[card.period],
            context: card.templateContext,
            headingStructure: state.config.headingStructure,
            mapping: state.config.templateFieldMapping,
            taskManagementEnabled,
        });
        if (result.ok && result.skipped) {
            showMessage(workspaceMessage("workspaces.diary.theTemplateIsAlreadyComplete"), 3000);
        } else if (result.ok) {
            showMessage(workspaceMessage("workspaces.diary.templateUpdated"), 3000);
        } else if (result.reason && result.reason.startsWith("template_incomplete:")) {
            const missingList = result.reason.slice("template_incomplete:".length).trim();
            showMessage(workspaceMessage("workspaces.diary.templateSectionsStillMissingCheckTheDocument", { value1: String(missingList) }), 5000);
        } else if (result.reason === "verify_read_failed" || (result.writeAttempted && result.reason === "append_failed")) {
            showMessage(workspaceMessage("workspaces.diary.couldNotConfirmTheTemplateResultReload"), 5000);
        } else if (result.reason?.startsWith("template_invalid:")) {
            showMessage(workspaceMessage("workspaces.diary.theTemplateHasNoRecognizedTopLevel", { value1: String(result.reason.slice("template_invalid:".length)) }), 5000);
        } else if (result.reason === "read_failed") {
            showMessage(workspaceMessage("workspaces.diary.theDiaryContentIsUnavailableNoTemplate"), 4000);
        } else {
            showMessage(workspaceMessage("workspaces.diary.couldNotFillInTheTemplate"), 3000);
        }
        await refreshAfterWorkspaceMutation();
    }

    async function createOrOpenReview(card: EnhancedDiaryWorkspaceReviewCard): Promise<void> {
        if (!state) return;
        if (card.period === "day" && formatDiaryAttrDate(card.targetDate) === formatDiaryAttrDate(new Date())) {
            await ensureTodayDiaryAndAppendTemplate({ openDoc: true });
            return;
        }
        const result = await openOrCreateDiaryForDate(
            plugin,
            card.targetDate,
            state.config.dailyNotebookId
        );
        if (result.id) {
            await refreshAfterWorkspaceMutation();
        } else if (result.reason === "existing_doc_unreadable") {
            showMessage(workspaceMessage("workspaces.diary.theDiaryExistsButItsContentIs"), 4000);
        } else if (result.reason === "only_today_create_supported") {
            showMessage(workspaceMessage("workspaces.diary.createTheDiaryForThatDateIn2"), 4000);
        } else if (result.reason === "missing_notebook") {
            showMessage(workspaceMessage("workspaces.diary.selectADiaryNotebookInEnhancedDiary2"), 4000);
        } else {
            showMessage(workspaceMessage("workspaces.diary.couldNotCreateTheDiaryTryAgain"), 4000);
        }
    }

    async function completeReview(
        card: EnhancedDiaryWorkspaceReviewCard,
        completed: boolean
    ): Promise<void> {
        if (!card.docId) {
            showMessage(workspaceMessage("workspaces.diary.diaryNotFound"), 3000);
            return;
        }
        if (!await validateReviewWriteTarget(card)) return;
        const result = await toggleCompletionMarker({
            docId: card.docId,
            period: card.period,
            completed,
            mapping: state.config.templateFieldMapping,
        });
        showMessage(result.ok ? workspaceMessage("workspaces.diary.reviewStatusUpdated") : workspaceMessage("workspaces.diary.couldNotUpdateReviewStatus"), 3000);
        await refreshAfterWorkspaceMutation();
    }

    async function skipReview(card: EnhancedDiaryWorkspaceReviewCard): Promise<void> {
        if (!card.docId) {
            showMessage(workspaceMessage("workspaces.diary.diaryNotFound"), 3000);
            return;
        }
        if (!await validateReviewWriteTarget(card)) return;
        const result = await skipPeriod({ docId: card.docId, period: card.period, mapping: state.config.templateFieldMapping });
        showMessage(result.ok ? workspaceMessage("workspaces.diary.periodSkipped") : workspaceMessage("workspaces.diary.couldNotSkip"), 3000);
        await refreshAfterWorkspaceMutation();
    }

    function selectRestoreSkipMode(): Promise<"pending" | "completed" | null> {
        return new Promise((resolve) => {
            let settled = false;
            function finish(value: "pending" | "completed" | null) {
                if (settled) return;
                settled = true;
                resolve(value);
            }

            const content = document.createElement("div");
            content.innerHTML = `<div style="padding:12px 0;">${workspaceMessage("workspaces.diary.chooseTheStatusToRestore")}</div>
                    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
                        <button class="b3-button b3-button--outline" data-mode="pending">${workspaceMessage("workspaces.diary.restoreAsPending")}</button>
                        <button class="b3-button b3-button--outline" data-mode="completed">${workspaceMessage("workspaces.diary.markAsDoneNow")}</button>
                        <button class="b3-button b3-button--outline" data-mode="cancel">${workspaceMessage("common.cancel")}</button>
                    </div>`;
            const result = simpleDialog({
                title: workspaceMessage("workspaces.diary.undoSkip"),
                ele: content,
                width: "420px",
                callback: () => finish(null),
                mobilePresentation: "prompt",
            });
            const { dialog } = result;
            dialog.element.classList.add("enhanced-diary-workspace-child-dialog", "enhanced-diary-workspace-child-dialog--compact");
            if (result.mobile) dialog.element.classList.add("enhanced-diary-workspace-child-dialog--mobile");

            content.querySelectorAll("button[data-mode]").forEach((button) => {
                button.addEventListener("click", () => {
                    const mode = (button as HTMLButtonElement).getAttribute("data-mode");
                    if (mode === "pending") finish("pending");
                    else if (mode === "completed") finish("completed");
                    else finish(null);
                    dialog.destroy();
                });
            });
        });
    }

    async function restoreSkipReview(card: EnhancedDiaryWorkspaceReviewCard): Promise<void> {
        if (!card.docId) {
            showMessage(workspaceMessage("workspaces.diary.diaryNotFound"), 3000);
            return;
        }
        if (!await validateReviewWriteTarget(card)) return;
        const mode = await selectRestoreSkipMode();
        if (!mode) return;

        const result = await restoreSkippedPeriod({
            docId: card.docId,
            period: card.period,
            mode,
            mapping: state.config.templateFieldMapping,
        });
        showMessage(result.ok ? workspaceMessage("workspaces.diary.skipUndone") : workspaceMessage("workspaces.diary.couldNotUndoSkip"), 3000);
        await refreshAfterWorkspaceMutation();
    }

    async function loadReviewContentForPanel(
        card: EnhancedDiaryWorkspaceReviewCard
    ): Promise<{ fields: EnhancedDiaryReviewField[]; reason?: string }> {
        if (!card.docId) {
            return { fields: [], reason: "no_doc" };
        }
        const result = await loadReviewContent(card.docId, card.period, state.config.headingStructure, state.config.templateFieldMapping);
        const visibleFieldLabels = new Set(
            getWorkspaceReviewFields(state.config.templateFieldMapping, card.period, taskManagementEnabled)
        );
        return {
            ...result,
            fields: result.fields.filter((field) => visibleFieldLabels.has(field.label)),
        };
    }

    async function saveReviewContentFromPanel(
        card: EnhancedDiaryWorkspaceReviewCard,
        fields: EnhancedDiaryReviewField[]
    ): Promise<boolean> {
        if (!card.docId) return false;
        if (!await validateReviewWriteTarget(card)) return false;
        const visibleFieldLabels = new Set(
            getWorkspaceReviewFields(state.config.templateFieldMapping, card.period, taskManagementEnabled)
        );
        const visibleFields = fields.filter((field) => visibleFieldLabels.has(field.label));
        const result = await saveReviewContent(card.docId, card.period, visibleFields, state.config.headingStructure, state.config.templateFieldMapping);
        if (result.ok) {
            showMessage(workspaceMessage("workspaces.diary.reviewSaved"), 2500);
            await refreshAfterWorkspaceMutation();
            return true;
        }
        if (result.reason === "missing_review_root") {
            showMessage(workspaceMessage("workspaces.diary.reviewSectionMissingFillInTheTemplate"), 3000);
        } else if (result.reason === "read_failed") {
            showMessage(workspaceMessage("workspaces.diary.theDiaryCouldNotBeReadSo"), 4000);
        } else if (result.reason === "cleanup_failed") {
            showMessage(workspaceMessage("workspaces.diary.newContentSavedOpenTheDiaryTo"), 5000);
            // Document was modified — reload to prevent re-saving stale editing state
            await refreshAfterWorkspaceMutation();
        } else if (result.reason === "partial_write") {
            showMessage(workspaceMessage("workspaces.diary.someFieldsCouldNotBeSavedExisting"), 4000);
            // Part of the document was modified — reload to prevent re-saving stale editing state
            await refreshAfterWorkspaceMutation();
        } else if (result.reason === "write_failed") {
            showMessage(workspaceMessage("workspaces.diary.couldNotSaveTheReviewTryAgain"), 3000);
        } else {
            showMessage(workspaceMessage("workspaces.diary.couldNotSaveTryAgainLater"), 3000);
        }
        return false;
    }

    async function previousMonth(): Promise<void> {
        calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1);
        selectedCalendarDate = formatDiaryDate(calendarDate);
        await Promise.all([loadCalendar(), loadSelectedDayDetail(selectedCalendarDate)]);
    }

    async function nextMonth(): Promise<void> {
        calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1);
        selectedCalendarDate = formatDiaryDate(calendarDate);
        await Promise.all([loadCalendar(), loadSelectedDayDetail(selectedCalendarDate)]);
    }

    async function jumpCalendarToToday(): Promise<void> {
        const todayStr = state?.today || formatDiaryDate(new Date());
        const todayDate = parseLocalDate(todayStr);
        calendarDate = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
        selectedCalendarDate = todayStr;
        await Promise.all([loadCalendar(), loadSelectedDayDetail(todayStr)]);
    }

    onMount(() => {
        componentAlive = true;
        activeTab = isWorkspaceTab(initialTab) ? initialTab : "overview";
        pendingStartupAction = isWorkspaceStartupAction(initialAction) ? initialAction : null;
        advancedEnabled = Boolean(plugin?.ADVANCED);
        window.addEventListener("keydown", handleWorkspaceKeydown);
        window.addEventListener("siyuan-homepage:enhanced-diary-workspace-tab", handleWorkspaceTabRequest);
        window.addEventListener(ENHANCED_DIARY_INDEXES_UPDATED_EVENT, handleEnhancedDiaryIndexesUpdated);
        window.addEventListener(TASK_DATA_UPDATED_EVENT, handleTaskDataUpdated);

        const onReady = () => {
            advancedEnabled = true;
            void refreshAfterWorkspaceMutation();
        };
        const onUnavailable = () => {
            workspaceLifetime += 1;
            if (indexRefreshTimer) window.clearTimeout(indexRefreshTimer);
            indexRefreshTimer = null;
            advancedEnabled = false;
            actionBusy = false;
            pendingTask = null;
            pendingTaskVersion = 0;
            pendingStartupAction = null;
            state = null;
            recoveryConfig = null;
            loadError = "";
            settingsSaving = false;
            loading = false;
            editingTask = null;
            editingRecord = null;
            deletingTask = null;
            deletingRecord = null;
            migratingTask = null;
            commandPaletteOpen = false;
        };
        window.addEventListener("homepage-advanced-ready", onReady);
        window.addEventListener("homepage-advanced-unavailable", onUnavailable);

        if (advancedEnabled) {
            refresh();
        } else {
            pendingStartupAction = null;
            loading = false;
        }

        return () => {
            componentAlive = false;
            workspaceLifetime += 1;
            pendingStartupAction = null;
            window.removeEventListener("keydown", handleWorkspaceKeydown);
            window.removeEventListener("siyuan-homepage:enhanced-diary-workspace-tab", handleWorkspaceTabRequest);
            window.removeEventListener(ENHANCED_DIARY_INDEXES_UPDATED_EVENT, handleEnhancedDiaryIndexesUpdated);
            window.removeEventListener(TASK_DATA_UPDATED_EVENT, handleTaskDataUpdated);
            window.removeEventListener("homepage-advanced-ready", onReady);
            window.removeEventListener("homepage-advanced-unavailable", onUnavailable);
            if (indexRefreshTimer) window.clearTimeout(indexRefreshTimer);
            indexRefreshTimer = null;
            externalWorkspaceRefreshPending = false;
        };
    });
</script>

{#if advancedEnabled}
<div class="workspace-page" class:workspace-page--mobile={mobile}>
        <WorkspaceHeader
            today={state?.today || ""}
            {loading}
            onRefresh={refreshFromControl}
            onOpenAndAppendTemplate={openTodayAndAppendTemplate}
            onOpenCommandPalette={openCommandPalette}
            {quickCreateActions}
            bind:quickCreateMenuOpen
            todayTaskCount={todayTaskCount}
            overdueTaskCount={overdueTaskCount}
            recordCount={state?.records?.length || 0}
            projectCount={state?.projects?.length || 0}
            reviewStatusText={reviewStatusText}
            {taskManagementEnabled}
            showPulse={activeTab !== "overview"}
            onGoTasks={(f) => goTasks(f as WorkspaceTaskStatusFilter)}
            onGoRecords={() => goRecords({ mode: "today" })}
            onGoProjects={() => selectTab("projects")}
            onGoReview={() => selectTab("review")}
            {mobile}
            {onClose}
        />

    {#if state}
        <div class="workspace-layout">
            <WorkspaceSidebar
                {activeTab}
                {mobile}
                notificationCount={unhandledNotificationCount}
                taskManagementEnabled={taskManagementEnabled}
                onSelect={selectTab}
                onRefresh={refreshFromControl}
                refreshing={loading}
                onOpenMore={() => (quickCreateMenuOpen = false)}
            />
            <main bind:this={mainScrollElement}>
                {#if pendingTask}
                    <p role="status" aria-live="polite">{workspaceMessage("workspaces.diary.task")}{pendingTask.taskname}」：{pendingTaskVersion ? workspaceMessage("workspaces.diary.changesSavedTheViewIsRefreshingRefresh") : workspaceMessage("workspaces.diary.updatingStatus")}</p>
                {/if}
                {#if activeTab === "overview"}
                    <WorkspaceOverview
                        {state}
                        {taskManagementEnabled}
                        onOpenTodayAndAppendTemplate={openTodayAndAppendTemplate}
                        onGoTasks={goTasks}
                        onGoRecords={goRecords}
                        onGoReview={() => selectTab("review")}
                        onGoProjects={() => goProjects()}
                        onGoNotifications={() => selectTab("notifications")}
                        onGoPlans={() => selectTab("plans")}
                        onCreateTask={openCreateTaskDialog}
                        onCreateRecord={openQuickRecordDialogForWorkspace}
                        onToggleTask={toggleTask}
                        onOpenTask={openTaskSearchResult}
                        onOpenProject={openProjectSearchResult}
                        onOpenDoc={openDoc}
                    />
                {:else if activeTab === "tasks" && taskManagementEnabled}
                    <WorkspaceTaskPanel
                        tasks={state.tasks}
                        projectTargets={state.projectTargets}
                        today={state.today}
                        taskSettings={state.config.workspaceSettings.tasks}
                        onCreate={openCreateTaskDialog}
                        onToggle={toggleTask}
                        onEdit={openEditTaskDialog}
                        onDelete={openDeleteTaskDialog}
                        onMigrate={openMigrateTaskDialog}
                        onPostpone={postponeTask}
                        onBatchComplete={batchCompleteTasks}
                        onBatchPostpone={batchPostponeTasks}
                        onOpenDoc={openDoc}
                        onOpenBlock={openDoc}
                        onOpenProject={openProjectSearchResult}
                        initialStatusFilter={taskStatusFilter}
                        initialCompletionScope={taskCompletionScopeFilter}
                        initialQuickFilter={taskQuickFilter}
                        initialTagFilter={taskTagFilter}
                        initialTags={taskTagsFilter}
                        initialDateFilter={taskDateFilter}
                        initialProjectFilter={taskProjectFilter}
                        initialView={taskViewFilter}
                        initialScheduleFilter={taskScheduleFilter}
                        initialSelectedTaskBlockId={taskSelectBlockId}
                        filterVersion={taskFilterVersion}
                        selectVersion={taskSelectVersion}
                        initialRiskFilter={taskRiskFilter}
                    />
                {:else if activeTab === "records"}
                    <WorkspaceRecordPanel
                        records={state.records}
                        historyRecords={state.historyRecords}
                        historyLoading={historyRecordsLoading}
                        onRequestHistory={ensureHistoryRecordsLoaded}
                        onCreate={openQuickRecordDialogForWorkspace}
                        onOpenDoc={openDoc}
                        onEdit={openEditRecordDialog}
                        onDelete={openDeleteRecordDialog}
                        onConvertToTask={convertRecordToTask}
                        taskManagementEnabled={taskManagementEnabled}
                        initialViewMode={recordViewMode}
                        initialDateFilter={recordDateFilter}
                        initialCategoryFilter={recordCategoryFilter}
                        initialSelectedRecordId={recordSelectId}
                        filterVersion={recordFilterVersion}
                        selectVersion={recordSelectVersion}
                    />
                {:else if activeTab === "globalCalendar"}
                    <div class="workspace-global-calendar" class:global-calendar-dialog-host--mobile={mobile}>
                        <GlobalCalendarDetailDialog {plugin} config={DEFAULT_GLOBAL_CALENDAR_CONFIG}
                            closeLabel={workspaceMessage("workspaces.diary.backToDiary")}
                            onClose={() => selectTab(previousDiaryTab === "tasks" && !taskManagementEnabled ? "overview" : previousDiaryTab)} />
                    </div>
                {:else if activeTab === "calendar"}
                    <div class="calendar-with-detail">
                        <WorkspaceCalendarPanel
                            days={calendarDays}
                            year={calendarDate.getFullYear()}
                            month={calendarDate.getMonth()}
                            loading={calendarLoading}
                            selectedDate={selectedCalendarDate}
                            onSelectDate={(day) => loadSelectedDayDetail(day.date)}
                            onOpenDoc={openDoc}
                            onPrev={previousMonth}
                            onNext={nextMonth}
                            onToday={jumpCalendarToToday}
                            displaySettings={state.config.workspaceSettings.calendar}
                            taskManagementEnabled={taskManagementEnabled}
                        />
                        <WorkspaceCalendarDayDetail
                            detail={selectedDayDetail}
                            loading={dayDetailLoading}
                            error={dayDetailError}
                            selectedDate={selectedCalendarDate}
                            onRetry={() => loadSelectedDayDetail(selectedCalendarDate)}
                            onOpenDoc={openDoc}
                            onOpenRecords={goRecordsByDate}
                            onOpenReview={goReviewByDate}
                            onOpenTasks={goTasksByDate}
                            taskManagementEnabled={taskManagementEnabled}
                            calendarMetadata={selectedCalendarMetadata}
                            displaySettings={state?.config.workspaceSettings.calendar}
                        />
                    </div>
                {:else if activeTab === "notifications"}
                    <WorkspaceNotificationPanel
                        notifications={state.notifications}
                        tasks={state.tasks}
                        reviewCards={state.reviewCards}
                        onOpenDoc={openDoc}
                        onMigrate={openMigrateTaskDialog}
                        onAppendTemplate={appendTodayTemplate}
                        onCreateOrOpenReview={createOrOpenReview}
                        onAppendReviewTemplate={appendReviewTemplate}
                        onCompleteReview={(card) => completeReview(card, true)}
                        onCompleteTask={toggleTask}
                        onPostponeTask={postponeTask}
                        onSnoozedChange={() => (notificationCountVersion += 1)}
                        onRepairProjectRelation={openProjectRelationRepair}
                        onOpenIndexManagement={() => showMessage(workspaceMessage("workspaces.diary.rebuildTheProjectIndexesInHomepageSettingsSearch"), 4500)}
                        initialSelectedNotificationId={notificationSelectId}
                        selectVersion={notificationSelectVersion}
                        {taskManagementEnabled}
                    />
                {:else if activeTab === "review"}
                    <WorkspaceReviewPanel
                        cards={state.reviewCards}
                        history={state.reviewHistory}
                        historyLoading={reviewHistoryLoading}
                        onRequestHistory={ensureReviewHistoryLoaded}
                        onOpen={(card) => openDoc(card.docId)}
                        onCreateOrOpen={createOrOpenReview}
                        onAppendTemplate={appendReviewTemplate}
                        onComplete={completeReview}
                        onSkip={skipReview}
                        onRestoreSkip={restoreSkipReview}
                        onLoadContent={loadReviewContentForPanel}
                        onSaveContent={saveReviewContentFromPanel}
                        onOpenToday={openToday}
                        onOpenRecords={goRecordsByDate}
                        initialViewMode={reviewViewMode}
                        initialSelectedHistoryKey={reviewSelectedHistoryKey}
                        selectVersion={reviewSelectVersion}
                        todayRecords={state.records}
                        todayTasks={taskManagementEnabled ? state.tasks.filter(t => t.isTodayTask || t.sourceDate === state.today) : []}
                        {taskManagementEnabled}
                    />
                {:else if activeTab === "projects"}
                    <WorkspaceProjectPanel
                        config={state.config}
                        tasks={taskManagementEnabled ? state.tasks : []}
                        initialTargetId={projectSelectTargetId}
                        selectVersion={projectSelectVersion}
                        {workspaceMutationVersion}
                        {taskManagementEnabled}
                        onOpenDoc={openDoc}
                        onOpenBlock={openDoc}
                        onCreateTask={(targetId) => openCreateTaskDialog({ projectTargetId: targetId })}
                        onOpenTaskCenter={(targetId) => goTasks({ status: "active", projectTargetId: targetId })}
                        onEditTask={openEditTaskDialog}
                        onToggleTask={toggleTask}
                        onDeleteTask={openDeleteTaskDialog}
                        onCreateRecord={(targetId) => openQuickRecordDialogForWorkspace(targetId)}
                        onEditRecord={(item) => openProjectRecordAction(item, openEditRecordDialog)}
                        onDeleteRecord={(item) => openProjectRecordAction(item, openDeleteRecordDialog)}
                        onConvertRecordToTask={(item) => openProjectRecordAction(item, convertRecordToTask)}
                        onArchiveProject={(targetId) => void openArchiveProjectForWorkspace(targetId)}
                        onRestoreProject={(targetId) => void restoreProjectForWorkspace(targetId)}
                        onProjectMoved={() => refreshAfterWorkspaceMutation(true)}
                    />
                {:else if activeTab === "plans"}
                    <WorkspacePlanPanel
                        plans={state.carryoverPlans}
                        {taskManagementEnabled}
                        onOpenDoc={openDoc}
                        onConvertToTask={(content) => openCreateTaskDialog({ taskname: content })}
                    />
                {:else if activeTab === "settings"}
                    <WorkspaceSettingsPage
                        config={state.config}
                        saving={settingsSaving || actionBusy}
                        onSave={saveWorkspaceSettings}
                        onOpenAndAppendTemplate={openTodayAndAppendTemplate}
                    />
                {/if}
            </main>
        </div>
    {:else if recoveryConfig && activeTab === "settings"}
        <div class="workspace-layout">
            <WorkspaceSidebar
                {activeTab}
                {mobile}
                notificationCount={0}
                taskManagementEnabled={isEnhancedDiaryTaskManagementEnabled(recoveryConfig)}
                onSelect={selectTab}
                onRefresh={refreshFromControl}
                refreshing={loading}
            />
            <main>
                <WorkspaceSettingsPage
                    config={recoveryConfig}
                    saving={settingsSaving || actionBusy}
                    onSave={saveWorkspaceSettings}
                    onOpenAndAppendTemplate={openTodayAndAppendTemplate}
                />
            </main>
        </div>
    {:else if loading}
        <div class="loading-state">
            <span class="loading-spinner"></span>
            {workspaceMessage("workspaces.diary.loadingEnhancedDiaryWorkspace")}
        </div>
    {:else}
        <WorkspaceEmptyState
            title={workspaceMessage("workspaces.diary.couldNotLoadTheWorkspace")}
            description={loadError || workspaceMessage("workspaces.diary.refreshAndTryAgain")}
            actionLabel={recoveryConfig ? workspaceMessage("workspaces.diary.openWorkspaceSettings") : workspaceMessage("workspaces.habits.reload")}
            onAction={() => recoveryConfig ? selectTab("settings") : void refresh()}
        />
    {/if}

    <WorkspaceCommandPalette
        open={commandPaletteOpen}
        commands={commandItems}
        searchContent={searchWorkspaceCommands}
        onClose={() => (commandPaletteOpen = false)}
    />

    {#if state && !mobile}
        <WorkspaceQuickCreateFab actions={quickCreateActions} />
    {/if}
</div>
{:else}
<div class="workspace-page" class:workspace-page--mobile={mobile}>
        <AdvancedFeatureLock
            title={workspaceMessage("shell.host.diaryWorkspace")}
            subtitle={workspaceMessage("workspaces.diary.manageDiaryEntriesTasksReviewsAndFollow")}
            icon="diary"
            features={[
                workspaceMessage("workspaces.diary.manageTasksEntriesAndReviews"),
                workspaceMessage("workspaces.diary.todaySPrioritiesAndRisks"),
                workspaceMessage("workspaces.diary.carryPlansForwardAndEditReviews"),
                workspaceMessage("workspaces.diary.quickEntriesAndCustomCategories")
            ]}
            highlights={[workspaceMessage("workspaces.diary.todaySWorkspace"), workspaceMessage("workspaces.diary.reviewWorkflow"), workspaceMessage("workspaces.diary.followUpPlanning")]}
        />
</div>
{/if}

<style>
    .workspace-global-calendar { height: 100%; min-height: min(36rem, 65dvh); min-width: 0; }
    .workspace-page {
        min-height: 100%;
        background: var(--wk-bg-page);
        color: var(--b3-theme-on-background);
        box-sizing: border-box;
        padding: 0;
        position: relative;
        isolation: isolate;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        container-type: inline-size;
    }

    .workspace-layout {
        display: flex;
        flex: 1;
        min-height: 0;
        padding: 0;
        gap: 0;
        container-type: inline-size;
    }

    main {
        flex: 1;
        min-width: 0;
        padding: 28px clamp(20px, 2.5vw, 40px) 48px;
        box-sizing: border-box;
        overflow: auto;
        background: transparent;
        border: 0;
        border-radius: 0;
        box-shadow: none;
        container-type: inline-size;
    }

    .loading-state {
        display: flex;
        align-items: center;
        gap: 10px;
        margin: 32px auto;
        width: fit-content;
        border: 1px solid var(--b3-border-color);
        border-radius: 10px;
        background: var(--b3-theme-surface);
        padding: 20px 28px;
        color: var(--b3-theme-on-surface);
        font-size: 14px;
    }

    .loading-spinner {
        display: inline-block;
        width: 16px;
        height: 16px;
        border: 2px solid var(--b3-border-color);
        border-top-color: var(--b3-theme-primary);
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
        flex-shrink: 0;
    }

    @keyframes spin {
        to { transform: rotate(360deg); }
    }

    @container (max-width: 900px) {
        .workspace-page {
            padding: 0;
        }

        .workspace-layout {
            flex-direction: column;
            padding: 0 10px 10px;
            gap: 10px;
        }

        main {
            padding: 22px 16px 96px;
            border-radius: var(--wk-radius-lg);
        }
    }

    .calendar-with-detail {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 18px;
        align-items: start;
        width: min(100%, 1480px);
        margin-inline: auto;
    }

    @container (min-width: 1080px) {
        .calendar-with-detail {
            grid-template-columns: minmax(620px, 1fr) minmax(320px, 380px);
        }

        .calendar-with-detail :global(.day-detail-panel) {
            position: sticky;
            top: 0;
        }
    }
</style>
