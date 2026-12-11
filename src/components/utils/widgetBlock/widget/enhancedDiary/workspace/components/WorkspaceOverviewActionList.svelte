<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import WorkspaceEmptyState from "./WorkspaceEmptyState.svelte";
    import type { EnhancedDiaryWorkspaceTask } from "../enhancedDiaryWorkspaceTaskService";
    import type { EnhancedDiaryWorkspaceReviewCard } from "../enhancedDiaryWorkspaceViewModel";
    import type { WorkspaceTaskStatusFilter } from "../enhancedDiaryWorkspaceNavigation";
    import WorkspaceIcon from "./WorkspaceIcon.svelte";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        hasActionItems: boolean;
        hasNoDiaryReminder: boolean;
        hasTemplateMissing: boolean;
        overdueTasks: EnhancedDiaryWorkspaceTask[];
        migrateTasks: EnhancedDiaryWorkspaceTask[];
        pendingReviewCards: EnhancedDiaryWorkspaceReviewCard[];
        onOpenAndAppendTemplate: () => void | Promise<void>;
        onGoTasks: (statusFilter?: WorkspaceTaskStatusFilter) => void;
        onGoReview: () => void;
        onGoNotifications: () => void;
        taskManagementEnabled?: boolean;
    }

    let {
        hasActionItems,
        hasNoDiaryReminder,
        hasTemplateMissing,
        overdueTasks,
        migrateTasks,
        pendingReviewCards,
        onOpenAndAppendTemplate,
        onGoTasks,
        onGoReview,
        onGoNotifications,
        taskManagementEnabled = true,
    }: Props = $props();

    const actionableTasks = $derived(taskManagementEnabled ? overdueTasks : []);
    const actionableMigrations = $derived(taskManagementEnabled ? migrateTasks : []);
</script>

<div class="wk-card action-card">
    <div class="wk-card-head">
        <h2 class="wk-card-title">{workspaceMessage("workspaces.diary.todaySActions")}</h2>
        <button type="button" class="wk-btn wk-btn-ghost wk-btn-sm" onclick={onGoNotifications}>{workspaceMessage("workspaces.diary.notificationCenter")}</button>
    </div>

    {#if !hasActionItems}
        <WorkspaceEmptyState title={workspaceMessage("workspaces.diary.nothingToActOnToday")} description={taskManagementEnabled ? workspaceMessage("workspaces.diary.noOverdueTasksOrTasksToCarry") : workspaceMessage("workspaces.diary.diariesAndReviewsAreUpToDate")} />
    {:else}
        <div class="action-list">
            {#if hasNoDiaryReminder || hasTemplateMissing}
                <button type="button" class="action-item" onclick={onOpenAndAppendTemplate}>
                    <span class="action-dot {hasNoDiaryReminder ? 'tone-primary' : 'tone-warning'}"></span>
                    <span class="action-icon"><WorkspaceIcon name="diary" size={16} /></span>
                    <span class="action-content">
                        <strong>{hasNoDiaryReminder ? workspaceMessage("workspaces.diary.noDiaryForTodayYet") : workspaceMessage("workspaces.diary.diaryTemplateIncomplete")}</strong>
                        <span>{workspaceMessage("workspaces.diary.openTheDiaryToFillInThe")}</span>
                    </span>
                    <span class="action-label">{workspaceMessage("workspaces.diary.review2")}</span>
                </button>
            {/if}

            {#each actionableTasks as task}
                <button type="button" class="action-item" onclick={() => onGoTasks("overdue")}>
                    <span class="action-dot tone-danger"></span>
                    <span class="action-icon"><WorkspaceIcon name="warning" size={16} /></span>
                    <span class="action-content">
                        <strong>{task.taskname}</strong>
                        <span>{workspaceMessage("widget.tasks.overdue")}{task.deadline ? workspaceMessage("workspaces.diary.due", { value1: String(task.deadline) }) : ""}</span>
                    </span>
                    <span class="action-label">{workspaceMessage("workspaces.diary.review3")}</span>
                </button>
            {/each}

            {#each actionableMigrations as task}
                <button type="button" class="action-item" onclick={() => onGoTasks("migrate")}>
                    <span class="action-dot tone-warning"></span>
                    <span class="action-icon"><WorkspaceIcon name="migrate" size={16} /></span>
                    <span class="action-content">
                        <strong>{task.taskname}</strong>
                        <span>{workspaceMessage("workspaces.diary.readyToCarryOver")}{task.sourceDate ? workspaceMessage("workspaces.diary.from", { value1: String(task.sourceDate) }) : ""}</span>
                    </span>
                    <span class="action-label">{workspaceMessage("workspaces.diary.carryOver")}</span>
                </button>
            {/each}

            {#each pendingReviewCards as card}
                <button type="button" class="action-item" onclick={onGoReview}>
                    <span class="action-dot tone-info"></span>
                    <span class="action-icon"><WorkspaceIcon name="review" size={16} /></span>
                    <span class="action-content">
                        <strong>{card.title}</strong>
                        <span>{card.statusLabel} · {card.dateOrRange}</span>
                    </span>
                    <span class="action-label">{workspaceMessage("workspaces.diary.review4")}</span>
                </button>
            {/each}
        </div>
    {/if}
</div>

<style>
    .action-list {
        display: flex;
        flex-direction: column;
        gap: var(--wk-gap-xs);
    }

    .action-item {
        display: flex;
        align-items: center;
        gap: var(--wk-gap-sm);
        border: 1px solid var(--wk-border-light);
        border-radius: var(--wk-radius-md);
        background: var(--wk-bg-card);
        padding: 10px 12px;
        text-align: left;
        cursor: pointer;
        transition: border-color var(--wk-transition-fast), box-shadow var(--wk-transition-fast);
        color: inherit;
        font: inherit;
        width: 100%;
    }

    .action-item:hover {
        border-color: var(--wk-primary-border);
        box-shadow: var(--wk-shadow-sm);
    }

    .action-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        flex-shrink: 0;
        background: var(--wk-ink-muted);
    }

    .action-dot.tone-danger  { background: var(--wk-error); }
    .action-dot.tone-warning { background: var(--wk-warning); }
    .action-dot.tone-primary { background: var(--wk-primary); }
    .action-dot.tone-info    { background: var(--wk-info); }

    .action-icon {
        font-size: 16px;
        flex-shrink: 0;
        color: var(--wk-ink-muted);
    }

    .action-content {
        flex: 1;
        min-width: 0;
    }

    .action-content strong {
        display: block;
        font-size: var(--wk-text-base);
        color: var(--wk-ink-secondary);
        margin-bottom: 1px;
    }

    .action-content span {
        display: block;
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-muted);
    }

    .action-label {
        font-size: var(--wk-text-sm);
        color: var(--wk-primary);
        white-space: nowrap;
        flex-shrink: 0;
        font-weight: 500;
    }
</style>
