<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { WorkspaceTaskActionBucket, WorkspaceTaskViewModel } from "../enhancedDiaryWorkspaceTaskModel";
    import WorkspaceTaskItem from "./WorkspaceTaskItem.svelte";
    const { t: workspaceMessage } = useI18n();
    interface Props { models: WorkspaceTaskViewModel[]; selectedTaskId: string; onSelect: (model: WorkspaceTaskViewModel) => void; onToggle: (model: WorkspaceTaskViewModel) => void | Promise<void>; onTagClick: (tag: string) => void; onProjectClick?: (id: string) => void; onPreview?: (model: WorkspaceTaskViewModel, anchor: HTMLElement, source: "pointer" | "focus" | "click" | "keyboard") => void; onPreviewPointerLeave?: (model: WorkspaceTaskViewModel) => void; onPreviewFocusLeave?: (model: WorkspaceTaskViewModel) => void; }
    let { models, selectedTaskId, onSelect, onToggle, onTagClick, onProjectClick, onPreview, onPreviewPointerLeave, onPreviewFocusLeave }: Props = $props();
    const definitions: Array<{ key: WorkspaceTaskActionBucket; title: string; open: boolean }> = [
        { key: "overdue", title: workspaceMessage("widget.tasks.overdue"), open: true }, { key: "today", title: workspaceMessage("workspaces.calendar.today"), open: true }, { key: "tomorrow", title: workspaceMessage("workspaces.review.tomorrow"), open: true },
        { key: "this_week", title: workspaceMessage("workspaces.diary.restOfThisWeek"), open: true }, { key: "next_week", title: workspaceMessage("workspaces.diary.nextWeek"), open: false }, { key: "future", title: workspaceMessage("workspaces.diary.later"), open: false },
        { key: "started", title: workspaceMessage("workspaces.diary.startedWithNoDueDate"), open: false }, { key: "unscheduled", title: workspaceMessage("workspaces.diary.unscheduled"), open: false }, { key: "completed", title: workspaceMessage("workspaces.diary.done"), open: false },
    ];
    const groups = $derived(definitions.map((definition) => ({ ...definition, models: models.filter((model) => model.actionBucket === definition.key) })).filter((group) => group.models.length > 0));
</script>

<div class="agenda-view">{#each groups as group}<details open={group.open}><summary><strong>{group.title}</strong><span>{group.models.length}</span></summary><div class="items">{#each group.models as model (model.task.blockId)}<WorkspaceTaskItem {model} mode="compact" selected={selectedTaskId === model.task.blockId} onSelect={() => onSelect(model)} onToggle={() => onToggle(model)} {onTagClick} {onProjectClick} {onPreview} {onPreviewPointerLeave} {onPreviewFocusLeave} />{/each}</div></details>{/each}</div>

<style>
    .agenda-view, details, .items { display: grid; gap: 8px; min-width: 0; }
    details { padding: 9px; border: 1px solid var(--wk-border); border-radius: 10px; background: var(--wk-surface); }
    summary { display: flex; align-items: center; gap: 8px; color: var(--wk-ink-secondary); cursor: pointer; } summary span { color: var(--wk-ink-faint); font-size: var(--wk-text-sm); }
    details[open] summary { margin-bottom: 2px; }
</style>
