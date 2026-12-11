<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { WorkspaceTaskSortKey } from "../enhancedDiaryWorkspaceNavigation";
    import WorkspaceTaskIcon from "./WorkspaceTaskIcon.svelte";
    const { t: workspaceMessage } = useI18n();

    interface Props { value: WorkspaceTaskSortKey; onChange: (value: WorkspaceTaskSortKey) => void; }
    let { value, onChange }: Props = $props();
    const options: Array<{ value: WorkspaceTaskSortKey; label: string; shortLabel: string }> = [
        { value: "smart", label: workspaceMessage("workspaces.diary.smartSort"), shortLabel: workspaceMessage("workspaces.diary.smart") },
        { value: "deadline", label: workspaceMessage("workspaces.diary.earliestDueDate"), shortLabel: workspaceMessage("widget.tasks.due") },
        { value: "start", label: workspaceMessage("workspaces.diary.earliestStartDate"), shortLabel: workspaceMessage("widget.time.start") },
        { value: "priority", label: workspaceMessage("workspaces.diary.highestPriority"), shortLabel: workspaceMessage("widget.tasks.priority") },
        { value: "risk", label: workspaceMessage("workspaces.diary.highestRisk"), shortLabel: workspaceMessage("workspaces.diary.risk") },
        { value: "source", label: workspaceMessage("workspaces.diary.mostRecentSourceDate"), shortLabel: workspaceMessage("widget.media.source") },
        { value: "name", label: workspaceMessage("workspaces.diary.nameAZ"), shortLabel: workspaceMessage("workspaces.habits.name") },
    ];
    const currentLabel = $derived(options.find((option) => option.value === value)?.label || workspaceMessage("workspaces.diary.sortTasks"));
</script>

<label class="task-sort-control" title={currentLabel}>
    <WorkspaceTaskIcon name="sort" />
    <select class="sort-full" aria-label={workspaceMessage("workspaces.diary.taskOrder", { value1: String(currentLabel) })} value={value} onchange={(event) => onChange((event.currentTarget as HTMLSelectElement).value as WorkspaceTaskSortKey)}>
        {#each options as option}<option value={option.value}>{option.label}</option>{/each}
    </select>
    <select class="sort-short" aria-label={workspaceMessage("workspaces.diary.taskOrder", { value1: String(currentLabel) })} value={value} onchange={(event) => onChange((event.currentTarget as HTMLSelectElement).value as WorkspaceTaskSortKey)}>
        {#each options as option}<option value={option.value}>{option.shortLabel}</option>{/each}
    </select>
</label>

<style>
    .task-sort-control { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 0 9px; border: 1px solid var(--wk-border); border-radius: 8px; color: var(--wk-ink-secondary); background: var(--wk-surface); }
    select { max-width: 150px; border: 0; outline: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; }
    .sort-short { display: none; }
    @container (max-width: 1120px) { .sort-full { display: none; } .sort-short { display: inline-block; max-width: 86px; } }
</style>
