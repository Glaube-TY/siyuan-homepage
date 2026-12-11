<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { EnhancedDiaryWorkspaceState } from "../enhancedDiaryWorkspaceData";
    import type { EnhancedDiaryWorkspaceTask } from "../enhancedDiaryWorkspaceTaskService";
    import { selectOverviewFocusTasks, taskDateLabel, taskPriorityLabel } from "../enhancedDiaryWorkspaceOverview";
    import WorkspaceOverviewIcon from "./WorkspaceOverviewIcon.svelte";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        state: EnhancedDiaryWorkspaceState;
        taskManagementEnabled?: boolean;
        onToggleTask: (task: EnhancedDiaryWorkspaceTask) => void | Promise<void>;
        onOpenTask: (task: EnhancedDiaryWorkspaceTask) => void;
        onGoTasks: () => void;
        onCreateTask: () => void;
        onCreateRecord: () => void;
        onOpenDoc: (docId?: string) => void;
    }

    let { state, taskManagementEnabled = true, onToggleTask, onOpenTask, onGoTasks, onCreateTask, onCreateRecord, onOpenDoc }: Props = $props();
    const focusTasks = $derived(selectOverviewFocusTasks(state.tasks));
    const pendingTaskCount = $derived(state.tasks.filter((task) => !task.completed).length);
</script>

<section class="wk-card focus-card">
    <header>
        <h2>{taskManagementEnabled ? workspaceMessage("workspaces.diary.todaySFocus") : workspaceMessage("workspaces.diary.todaySSchedule")}</h2>
        {#if taskManagementEnabled}<span class="count">{workspaceMessage("workspaces.diary.showing")} {focusTasks.length} {workspaceMessage("workspaces.diary.total")} {pendingTaskCount}</span>{/if}
    </header>

    {#if taskManagementEnabled}
        {#if focusTasks.length}
            <div class="task-list">
                {#each focusTasks as task (task.blockId)}
                    <article class="task-row">
                        <label class="task-check">
                            <input type="checkbox" checked={task.completed} aria-label={workspaceMessage("workspaces.diary.completeTask", { value1: String(task.taskname) })} title={workspaceMessage("workspaces.diary.completeTask2")} onchange={() => void onToggleTask(task)} />
                        </label>
                        <button type="button" class="task-body" onclick={() => onOpenTask(task)}>
                            <strong title={task.taskname}>{task.taskname}</strong>
                            <span class="task-meta">
                                <span class:danger={task.isOverdue}>{taskDateLabel(task)}{task.isOverdue ? workspaceMessage("workspaces.diary.overdue3") : ""}</span>
                                {#if task.priority}<span>{taskPriorityLabel(task.priority)}</span>{/if}
                                {#if task.projectPath?.length}<span class="project-path" title={task.projectPath.join(" / ")}><WorkspaceOverviewIcon name="folder" size={13} />{task.projectPath.join(" / ")}</span>{/if}
                            </span>
                        </button>
                    </article>
                {/each}
            </div>
            <button type="button" class="footer-action" onclick={onGoTasks}>{workspaceMessage("workspaces.diary.viewAllTasks")}</button>
        {:else}
            <div class="empty"><WorkspaceOverviewIcon name="check" size={27} /><strong>{workspaceMessage("workspaces.diary.noPendingTasks")}</strong><button type="button" onclick={onCreateTask}>{workspaceMessage("workspaces.diary.newTask")}</button></div>
        {/if}
    {:else if state.carryoverPlans.length}
        <div class="plan-list">
            {#each state.carryoverPlans.slice(0, 3) as plan (`${plan.period}-${plan.sourceDateOrRange}`)}
                <article>
                    <div><strong>{plan.sourceLabel} · {plan.fieldLabel}</strong><small>{plan.sourceDateOrRange}</small></div>
                    {#each plan.lines.slice(0, 2) as line}<p title={line}>{line}</p>{/each}
                    {#if plan.docId}<button type="button" onclick={() => onOpenDoc(plan.docId)}>{workspaceMessage("workspaces.diary.openOriginal")} <WorkspaceOverviewIcon name="arrow" size={14} /></button>{/if}
                </article>
            {/each}
        </div>
    {:else}
        <div class="empty"><WorkspaceOverviewIcon name="recordAdd" size={27} /><strong>{workspaceMessage("workspaces.diary.noPlansCarriedForwardToday")}</strong><button type="button" onclick={onCreateRecord}>{workspaceMessage("widget.tasks.quickCapture")}</button></div>
    {/if}
</section>

<style>
    .focus-card { min-width: 0; padding: 20px; }
    header { display: flex; align-items: baseline; justify-content: space-between; gap: var(--wk-gap-sm); margin-bottom: var(--wk-gap-sm); }
    h2 { margin: 0; color: var(--wk-ink); font-size: var(--wk-text-lg); }
    .count { color: var(--wk-ink-secondary); font: 600 var(--wk-text-xs) var(--wk-number-font); }
    .task-list, .plan-list { display: grid; gap: 4px; min-width: 0; }
    .task-row { display: grid; grid-template-columns: 18px minmax(0, 1fr); align-items: start; gap: 10px; min-width: 0; padding: 10px 8px; border-bottom: 1px solid var(--wk-divider); }
    .task-row:last-child { border-bottom: 0; }
    .task-check { display: contents; }
    input { width: 15px; height: 15px; margin: 3px 0 0; accent-color: var(--wk-primary); cursor: pointer; }
    .task-body { display: grid; gap: 5px; min-width: 0; padding: 0; border: 0; background: transparent; color: var(--wk-ink-secondary); text-align: left; cursor: pointer; }
    .task-body strong { overflow: hidden; font-size: var(--wk-text-base); text-overflow: ellipsis; white-space: nowrap; }
    .task-body:hover strong { color: var(--wk-primary); }
    .task-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 12px; min-width: 0; color: var(--wk-ink-secondary); font-size: var(--wk-text-xs); }
    .task-meta > span { min-width: 0; }
    .project-path { display: inline-flex; align-items: center; gap: 4px; max-width: min(100%, 360px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .danger { color: color-mix(in srgb, var(--wk-error) 78%, var(--wk-ink)); }
    .footer-action, .plan-list button, .empty button { display: inline-flex; align-items: center; gap: 5px; width: max-content; min-height: 30px; padding: 4px 0; border: 0; background: transparent; color: color-mix(in srgb, var(--wk-primary) 78%, var(--wk-ink)); font-size: var(--wk-text-sm); cursor: pointer; }
    .footer-action { display: flex; margin-block-start: var(--wk-gap-sm); margin-inline-start: auto; }
    .empty { display: grid; justify-items: center; gap: 7px; padding: 20px 10px 10px; color: var(--wk-ink-muted); text-align: center; }
    .empty strong { color: var(--wk-ink-secondary); }
    .plan-list article { display: grid; gap: 7px; min-width: 0; padding: 10px; border: 1px solid var(--wk-border-light); border-radius: var(--wk-radius-md); }
    .plan-list article > div { display: flex; justify-content: space-between; gap: 8px; min-width: 0; }
    .plan-list small { color: var(--wk-ink-muted); }
    .plan-list p { margin: 0; overflow: hidden; color: var(--wk-ink-secondary); font-size: var(--wk-text-sm); text-overflow: ellipsis; white-space: nowrap; }
    @container (max-width: 620px) {
        .task-row { grid-template-columns: 44px minmax(0, 1fr); align-items: center; padding-block: 4px; }
        .task-check { display: grid; place-items: center; width: 44px; height: 44px; cursor: pointer; }
        .task-check input { width: 18px; height: 18px; margin: 0; }
        .task-body { min-height: 44px; align-content: center; }
        .footer-action { min-height: 44px; }
    }
    @container (max-width: 520px) {
        .focus-card { padding: 14px; }
        .task-meta { display: grid; gap: 4px; }
        .project-path { max-width: 100%; }
    }
</style>
