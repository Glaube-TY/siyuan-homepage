<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { EnhancedDiaryWorkspaceState } from "../enhancedDiaryWorkspaceData";
    import type { WorkspaceTaskStatusFilter } from "../enhancedDiaryWorkspaceNavigation";
    import { isHighPriorityTask } from "../enhancedDiaryWorkspaceOverview";
    import WorkspaceOverviewIcon, { type WorkspaceOverviewIconName } from "./WorkspaceOverviewIcon.svelte";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        state: EnhancedDiaryWorkspaceState;
        taskManagementEnabled?: boolean;
        onGoTasks: (filter?: WorkspaceTaskStatusFilter) => void;
        onGoRecords: () => void;
        onGoProjects: () => void;
        onGoReview: () => void;
    }
    interface StatCard { key: string; icon: WorkspaceOverviewIconName; value: number; label: string; detail: string; action: () => void; danger?: boolean; }

    let { state, taskManagementEnabled = true, onGoTasks, onGoRecords, onGoProjects, onGoReview }: Props = $props();
    const todayTasks = $derived(state.tasks.filter((task) => task.isTodayTask));
    const pendingTasks = $derived(state.tasks.filter((task) => !task.completed));
    const overdueTasks = $derived(state.tasks.filter((task) => !task.completed && task.isOverdue));
    const keyRecords = $derived(state.records.filter((record) => record.isKeyRecord).length);
    const pendingReviews = $derived(state.reviewCards.filter((card) => ["not_created", "missing_template", "pending", "overdue"].includes(card.status)).length);

    const cards = $derived.by((): StatCard[] => taskManagementEnabled ? [
        { key: "today", icon: "calendar" as const, value: todayTasks.length, label: workspaceMessage("workspaces.diary.todaySTasks"), detail: workspaceMessage("workspaces.diary.completedTaskCount", { value1: todayTasks.filter((task) => task.completed).length }), action: () => onGoTasks("today") },
        { key: "pending", icon: "tasks" as const, value: pendingTasks.length, label: workspaceMessage("workspaces.diary.toDo"), detail: workspaceMessage("workspaces.diary.highPriorityCount", { value1: pendingTasks.filter(isHighPriorityTask).length }), action: () => onGoTasks("active") },
        { key: "overdue", icon: "clock" as const, value: overdueTasks.length, label: workspaceMessage("workspaces.diary.overdue"), detail: overdueTasks.length ? workspaceMessage("workspaces.diary.earliestDue2", { value1: [...overdueTasks].sort((a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999"))[0]?.deadline || workspaceMessage("workspaces.diary.pending") }) : workspaceMessage("workspaces.diary.noOverdueTasks2"), action: () => onGoTasks("overdue"), danger: overdueTasks.length > 0 },
        { key: "records", icon: "record" as const, value: state.records.length, label: workspaceMessage("workspaces.diary.todaySEntries"), detail: workspaceMessage("workspaces.diary.keyEntryCount", { value1: keyRecords }), action: onGoRecords },
    ] : [
        { key: "records", icon: "record" as const, value: state.records.length, label: workspaceMessage("workspaces.diary.todaySEntries"), detail: workspaceMessage("workspaces.diary.entriesSavedToday"), action: onGoRecords },
        { key: "key", icon: "star" as const, value: keyRecords, label: workspaceMessage("workspaces.diary.keyEntry"), detail: workspaceMessage("workspaces.diary.entriesToRevisit"), action: onGoRecords },
        { key: "projects", icon: "projects" as const, value: state.projects.length, label: workspaceMessage("workspaces.diary.activeProjects"), detail: workspaceMessage("workspaces.diary.atRiskProjectCount", { value1: state.projects.filter((project) => project.healthTone === "danger" || project.healthTone === "warning").length }), action: onGoProjects },
        { key: "reviews", icon: "calendar" as const, value: pendingReviews, label: workspaceMessage("workspaces.diary.pendingReviews2"), detail: pendingReviews ? workspaceMessage("workspaces.diary.reviewsToComplete") : workspaceMessage("workspaces.diary.reviewsUpToDate"), action: onGoReview },
    ]);
</script>

<section class="wk-card stats-bar" aria-label={workspaceMessage("workspaces.diary.workspaceData")}>
    <div class="stats-units">
        {#each cards as card (card.key)}
            <button type="button" class="stat-unit" class:danger={card.danger} onclick={card.action}>
                <span class="stat-icon"><WorkspaceOverviewIcon name={card.icon} size={16} /></span>
                <div class="stat-copy">
                    <strong>{card.value}</strong>
                    <span class="stat-label">{card.label}</span>
                    <small>{card.detail}</small>
                </div>
            </button>
        {/each}
    </div>
</section>

<style>
    .stats-bar { min-width: 0; padding: 0; overflow: hidden; }
    .stats-units { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1px; min-width: 0; background: var(--wk-divider); }
    .stat-unit { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 12px 14px; border: 0; background: var(--wk-bg-card); color: var(--wk-ink-secondary); text-align: left; cursor: pointer; transition: background var(--wk-transition-fast); }
    .stat-unit:hover { background: var(--wk-surface-hover); }
    .stat-icon { display: inline-flex; flex-shrink: 0; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: var(--wk-radius-sm); background: var(--wk-primary-subtle); color: var(--wk-primary); }
    .stat-copy { display: grid; gap: 1px; min-width: 0; }
    .stat-copy strong { color: var(--wk-ink); font: 650 26px/1 var(--wk-number-font); font-variant-numeric: tabular-nums; }
    .stat-label { color: var(--wk-ink-secondary); font-size: var(--wk-text-sm); font-weight: 650; }
    .stat-copy small { overflow: hidden; color: var(--wk-ink-muted); font-size: var(--wk-text-xs); text-overflow: ellipsis; white-space: nowrap; }
    .stat-unit.danger .stat-icon { background: var(--wk-error-bg); color: var(--wk-error); }
    .stat-unit.danger .stat-copy strong { color: var(--wk-error); }
    @container (max-width: 820px) { .stats-units { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @container (max-width: 520px) {
        .stat-unit { padding: 10px; gap: 8px; }
        .stat-icon { width: 28px; height: 28px; }
        .stat-copy strong { font-size: 22px; }
        .stat-label { font-size: 12px; }
        .stat-copy small { font-size: 11px; }
    }
    @media (prefers-reduced-motion: reduce) { .stat-unit { transition: none; } }
</style>
