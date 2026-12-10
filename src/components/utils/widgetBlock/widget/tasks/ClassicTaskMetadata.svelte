<script lang="ts">
    import type { resolveTaskRowPresentation } from "./taskRowPresentation";

    interface Props {
        entry: ReturnType<typeof resolveTaskRowPresentation>;
        created?: string;
        source?: string;
    }

    let { entry, created, source }: Props = $props();
</script>

<div class="classic-task-metadata">
    {#if entry.startDate || entry.deadline || entry.priority || created}
        <div class="classic-task-schedule">
            {#if entry.startDate}<span title={entry.startDate}>开始 {entry.startDate}</span>{/if}
            {#if entry.deadline}
                <span class="classic-task-deadline" class:classic-task-overdue={entry.overdue} title={entry.deadline}>
                    {entry.overdue ? "逾期" : "截止"} {entry.deadline}
                </span>
            {:else if !entry.startDate && created}
                <span>创建 {created}</span>
            {/if}
            {#if entry.priority}<span class="classic-task-priority">优先级 {entry.priority}</span>{/if}
        </div>
    {/if}
    {#if source}<span class="classic-task-source" title={source}>{source}</span>{/if}
</div>
