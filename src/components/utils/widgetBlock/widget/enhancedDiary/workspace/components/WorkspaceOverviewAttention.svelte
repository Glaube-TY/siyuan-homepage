<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { EnhancedDiaryWorkspaceState } from "../enhancedDiaryWorkspaceData";
    import { countNotifications } from "../enhancedDiaryWorkspaceOverview";
    import WorkspaceOverviewIcon, { type WorkspaceOverviewIconName } from "./WorkspaceOverviewIcon.svelte";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        state: EnhancedDiaryWorkspaceState;
        taskManagementEnabled?: boolean;
        onGoOverdue: () => void;
        onGoMigrate: () => void;
        onGoNotifications: () => void;
        onGoReview: () => void;
    }
    interface AttentionItem { key: string; icon: WorkspaceOverviewIconName; count: number; title: string; run: () => void; danger?: boolean; }

    let { state, taskManagementEnabled = true, onGoOverdue, onGoMigrate, onGoNotifications, onGoReview }: Props = $props();
    const items = $derived.by((): AttentionItem[] => {
        const result: AttentionItem[] = [];
        const overdue = state.tasks.filter((task) => !task.completed && task.isOverdue).length;
        const migration = state.tasks.filter((task) => !task.completed && task.shouldMigrate).length;
        const project = countNotifications(state.notifications, ["project_relation", "project_index"]);
        const review = countNotifications(state.notifications, ["review_due"]);
        const templateMissing = countNotifications(state.notifications, ["template_missing"]);
        if (taskManagementEnabled && overdue) result.push({ key: "overdue", icon: "clock", count: overdue, title: workspaceMessage("workspaces.diary.overdueTasks2"), run: onGoOverdue, danger: true });
        if (taskManagementEnabled && migration) result.push({ key: "migration", icon: "refresh", count: migration, title: workspaceMessage("workspaces.diary.suggestedRollovers"), run: onGoMigrate });
        if (project) result.push({ key: "project", icon: "attention", count: project, title: workspaceMessage("workspaces.diary.projectIssues"), run: onGoNotifications });
        if (review || templateMissing) {
            if (templateMissing) {
                result.push({ key: "review-template", icon: "calendar", count: review + templateMissing, title: review ? workspaceMessage("workspaces.diary.reviewsAndTemplates") : workspaceMessage("workspaces.diary.templateIssues"), run: onGoNotifications });
            } else {
                result.push({ key: "review", icon: "calendar", count: review, title: workspaceMessage("workspaces.diary.pendingReviews2"), run: onGoReview });
            }
        }
        return result.slice(0, 4);
    });
</script>

<section class="wk-card attention-card">
    <h2>{workspaceMessage("workspaces.diary.needsAttention")}</h2>
    {#if items.length}
        <div class="attention-list">
            {#each items as item (item.key)}
                <button type="button" onclick={item.run} class:danger={item.danger}>
                    <span class="icon"><WorkspaceOverviewIcon name={item.icon} size={16} /></span>
                    <strong>{item.title}</strong>
                    <b>{item.count}</b>
                </button>
            {/each}
        </div>
    {:else}
        <div class="empty"><WorkspaceOverviewIcon name="check" size={25} /><strong>{workspaceMessage("workspaces.diary.nothingNeedsAttention")}</strong></div>
    {/if}
</section>

<style>
    .attention-card { min-width: 0; padding: 20px; }
    h2 { margin: 0 0 var(--wk-gap-sm); color: var(--wk-ink); font-size: var(--wk-text-lg); }
    .attention-list { display: grid; gap: 4px; min-width: 0; }
    button { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; align-items: center; gap: 8px; min-width: 0; padding: 9px 7px; border: 0; border-bottom: 1px solid var(--wk-divider); background: transparent; color: var(--wk-ink); text-align: left; cursor: pointer; }
    button:last-child { border-bottom: 0; }
    button:hover { background: var(--wk-surface-hover); }
    .icon { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: var(--wk-radius-sm); background: var(--wk-primary-subtle); color: var(--wk-primary); }
    button strong { min-width: 0; font-size: var(--wk-text-sm); overflow-wrap: anywhere; }
    b { color: var(--wk-ink); font: 650 var(--wk-text-base) var(--wk-number-font); }
    button.danger b { color: color-mix(in srgb, var(--wk-error) 78%, var(--wk-ink)); }
    button.danger .icon { background: var(--wk-error-bg); color: var(--wk-error); }
    .empty { display: grid; justify-items: center; gap: 8px; padding: 28px 8px; color: var(--wk-ink-muted); text-align: center; }
    .empty strong { color: var(--wk-ink-secondary); font-size: var(--wk-text-sm); }
</style>
