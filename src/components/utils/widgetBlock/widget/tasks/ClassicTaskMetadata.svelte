<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { resolveTaskRowPresentation } from "./taskRowPresentation";
    const { t: widgetMessage } = useI18n();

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
            {#if entry.startDate}<span title={entry.startDate}>{widgetMessage("widget.tasks.starts")} {entry.startDate}</span>{/if}
            {#if entry.deadline}
                <span class="classic-task-deadline" class:classic-task-overdue={entry.overdue} title={entry.deadline}>
                    {entry.overdue ? widgetMessage("widget.tasks.overdue") : widgetMessage("widget.tasks.due")} {entry.deadline}
                </span>
            {:else if !entry.startDate && created}
                <span>{widgetMessage("widget.docs.created4")} {created}</span>
            {/if}
            {#if entry.priority}<span class="classic-task-priority">{widgetMessage("widget.tasks.priority")} {entry.priority}</span>{/if}
        </div>
    {/if}
    {#if source}<span class="classic-task-source" title={source}>{source}</span>{/if}
</div>
