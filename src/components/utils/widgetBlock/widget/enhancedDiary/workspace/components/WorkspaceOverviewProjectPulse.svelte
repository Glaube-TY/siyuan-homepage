<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { EnhancedDiaryWorkspaceProject, EnhancedDiaryWorkspaceState } from "../enhancedDiaryWorkspaceData";
    import { selectOverviewFocusTasks, sortOverviewProjects } from "../enhancedDiaryWorkspaceOverview";
    import WorkspaceOverviewIcon from "./WorkspaceOverviewIcon.svelte";
    const { t: workspaceMessage } = useI18n();

    interface Props { state: EnhancedDiaryWorkspaceState; onOpenProject: (targetId: string) => void; onGoProjects: () => void; }
    let { state, onOpenProject, onGoProjects }: Props = $props();
    const projects = $derived(sortOverviewProjects(state.projects).slice(0, 3));

    function completion(project: EnhancedDiaryWorkspaceProject): number {
        return project.taskCount ? Math.round((project.taskCount - project.openTaskCount) / project.taskCount * 100) : 0;
    }
    function nextStep(project: EnhancedDiaryWorkspaceProject): string {
        const task = selectOverviewFocusTasks(state.tasks.filter((item) => item.projectTargetId === project.targetId || item.projectAncestorTargetIds?.includes(project.targetId)))[0];
        return task?.taskname || project.progressMarkdown?.trim() || workspaceMessage("workspaces.diary.noNextStepYet");
    }
    function lastActivity(project: EnhancedDiaryWorkspaceProject): string {
        return project.lastActivityDate ? `最近活动 ${project.lastActivityDate}` : workspaceMessage("workspaces.diary.noActivityYet");
    }
</script>

<section class="wk-card pulse-card">
    <header><h2>{workspaceMessage("workspaces.diary.activeProjects")}</h2></header>
    {#if projects.length}
        <div class="project-list">
            {#each projects as project (project.targetId)}
                <button type="button" class="project-row" onclick={() => onOpenProject(project.targetId)}>
                    <div class="row-head">
                        <div class="project-name">
                            <strong title={project.name}>{project.name}</strong>
                            <span class:danger={project.healthTone === "danger"} class:warning={project.healthTone === "warning"}>{project.healthLabel}</span>
                        </div>
                    </div>
                    <div class="row-metrics">
                        <span><b>{project.openTaskCount}</b> {workspaceMessage("workspaces.diary.toDo")}</span>
                        <span class:danger={project.overdueTaskCount > 0}><b>{project.overdueTaskCount}</b> {workspaceMessage("widget.tasks.overdue")}</span>
                        <span><b>{project.recordCount}</b> {workspaceMessage("workspaces.diary.entries")}</span>
                    </div>
                    <div class="row-progress">
                        {#if project.taskCount}
                            <span class="progress"><span class:danger={project.healthTone === "danger"} style={`width: ${completion(project)}%`}></span></span>
                            <b>{completion(project)}%</b>
                        {:else}
                            <span class="no-task">{workspaceMessage("widget.tasks.noTasks")}</span>
                        {/if}
                    </div>
                    <div class="foot">
                        <p class="next-step" title={nextStep(project)}><WorkspaceOverviewIcon name="target" size={12} />{nextStep(project)}</p>
                        <p class="last-activity" title={lastActivity(project)}><WorkspaceOverviewIcon name="activity" size={12} />{lastActivity(project)}</p>
                    </div>
                </button>
            {/each}
        </div>
        <button type="button" class="footer-action" onclick={onGoProjects}>{workspaceMessage("workspaces.diary.viewAllProjects")}</button>
    {:else}
        <div class="empty"><WorkspaceOverviewIcon name="projects" size={25} /><strong>{workspaceMessage("workspaces.diary.noActiveProjects")}</strong><button type="button" onclick={onGoProjects}>{workspaceMessage("workspaces.diary.openProjectCenter")}</button></div>
    {/if}
</section>

<style>
    .pulse-card { min-width: 0; padding: 20px; }
    header { display: flex; align-items: baseline; justify-content: space-between; gap: var(--wk-gap-sm); margin-bottom: var(--wk-gap-sm); }
    h2 { margin: 0; color: var(--wk-ink); font-size: var(--wk-text-lg); }
    .project-list { display: grid; gap: 8px; min-width: 0; }
    .project-row { display: grid; gap: 6px; min-width: 0; padding: 10px; border: 1px solid var(--wk-border-light); border-radius: var(--wk-radius-md); background: transparent; color: var(--wk-ink-secondary); text-align: left; cursor: pointer; transition: border-color var(--wk-transition-fast), background var(--wk-transition-fast); }
    .project-row:hover { border-color: var(--wk-primary-border); background: var(--wk-surface-hover); }
    .row-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .project-name { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1; }
    .project-name strong { overflow: hidden; flex: 1 1 auto; min-width: 0; color: var(--wk-ink); font-size: var(--wk-text-sm); text-overflow: ellipsis; white-space: nowrap; }
    .project-name span { flex-shrink: 0; padding: 1px 5px; border-radius: var(--wk-radius-pill); background: var(--wk-primary-subtle); color: var(--wk-primary); font-size: var(--wk-text-xs); }
    .project-name span.warning { background: var(--wk-warning-bg); color: var(--wk-warning); }
    .project-name span.danger { background: var(--wk-error-bg); color: var(--wk-error); }
    .row-metrics { display: flex; flex-wrap: wrap; gap: 4px 10px; color: var(--wk-ink-secondary); font-size: var(--wk-text-xs); }
    .row-metrics b { color: var(--wk-ink-secondary); font-family: var(--wk-number-font); }
    .row-metrics .danger, .row-metrics .danger b { color: color-mix(in srgb, var(--wk-error) 78%, var(--wk-ink)); }
    .row-progress { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .row-progress b { flex-shrink: 0; color: var(--wk-ink-secondary); font: 600 var(--wk-text-xs) var(--wk-number-font); }
    .progress { flex: 1 1 auto; height: 3px; overflow: hidden; border-radius: var(--wk-radius-pill); background: var(--wk-surface-2); }
    .progress > span { display: block; height: 100%; background: var(--wk-primary); }
    .progress > span.danger { background: var(--wk-error); }
    .no-task { color: var(--wk-ink-muted); font-size: var(--wk-text-xs); }
    .foot { display: grid; gap: 2px; min-width: 0; }
    .next-step, .last-activity { display: flex; align-items: center; gap: 4px; min-width: 0; margin: 0; overflow: hidden; color: var(--wk-ink-secondary); font-size: var(--wk-text-xs); text-overflow: ellipsis; white-space: nowrap; }
    .next-step :global(svg), .last-activity :global(svg) { flex-shrink: 0; }
    .footer-action, .empty button { display: inline-flex; align-items: center; width: max-content; min-height: 30px; padding: 4px 0; border: 0; background: transparent; color: color-mix(in srgb, var(--wk-primary) 78%, var(--wk-ink)); font-size: var(--wk-text-sm); cursor: pointer; }
    .footer-action { display: flex; margin-block-start: var(--wk-gap-sm); margin-inline-start: auto; }
    .empty { display: grid; justify-items: center; gap: 8px; padding: 24px 8px; color: var(--wk-ink-muted); text-align: center; }
    .empty strong { color: var(--wk-ink-secondary); }
    @media (prefers-reduced-motion: reduce) { .project-row { transition: none; } }
</style>
