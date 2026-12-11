<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { WorkspaceTaskViewModel } from "../enhancedDiaryWorkspaceTaskModel";
    import WorkspaceTaskItem from "./WorkspaceTaskItem.svelte";
    const { t: workspaceMessage } = useI18n();
    interface Props { models: WorkspaceTaskViewModel[]; importanceThreshold?: 2 | 3 | 4; urgencyDays?: number; selectedTaskId: string; onSelect: (model: WorkspaceTaskViewModel) => void; onToggle: (model: WorkspaceTaskViewModel) => void | Promise<void>; onTagClick: (tag: string) => void; onProjectClick?: (id: string) => void; onPreview?: (model: WorkspaceTaskViewModel, anchor: HTMLElement, source: "pointer" | "focus" | "click" | "keyboard") => void; onPreviewPointerLeave?: (model: WorkspaceTaskViewModel) => void; onPreviewFocusLeave?: (model: WorkspaceTaskViewModel) => void; }
    let { models, importanceThreshold = 3, urgencyDays = 3, selectedTaskId, onSelect, onToggle, onTagClick, onProjectClick, onPreview, onPreviewPointerLeave, onPreviewFocusLeave }: Props = $props();
    const definitions = [
        { key: "important-urgent", title: workspaceMessage("workspaces.diary.importantAndUrgent"), description: workspaceMessage("workspaces.diary.doFirst"), tone: "danger" },
        { key: "important-not-urgent", title: workspaceMessage("workspaces.diary.importantNoRush"), description: workspaceMessage("workspaces.diary.schedule2"), tone: "primary" },
        { key: "not-important-urgent", title: workspaceMessage("workspaces.diary.urgentLowerImportance"), description: workspaceMessage("workspaces.diary.handleQuicklyOrDelegate"), tone: "warning" },
        { key: "not-important-not-urgent", title: workspaceMessage("workspaces.diary.lowerImportanceNoRush"), description: workspaceMessage("workspaces.diary.reviewAsNeeded"), tone: "normal" },
    ];
    function key(model: WorkspaceTaskViewModel): string {
        const important = model.priorityLevel >= importanceThreshold;
        const urgent = !model.task.completed && model.deadlineDistanceDays != null && model.deadlineDistanceDays <= urgencyDays;
        return `${important ? "important" : "not-important"}-${urgent ? "urgent" : "not-urgent"}`;
    }
    const groups = $derived(definitions.map((definition) => ({ ...definition, models: models.filter((model) => key(model) === definition.key) })));
</script>

<div class="matrix-head"><span>{workspaceMessage("workspaces.diary.importantPriorityAtLeast")} {importanceThreshold === 2 ? workspaceMessage("settings.medium") : importanceThreshold === 3 ? workspaceMessage("settings.high") : workspaceMessage("widget.tasks.urgent")}</span><span>{workspaceMessage("workspaces.diary.urgentOverdueOrDueWithin")} {urgencyDays} {workspaceMessage("workspaces.diary.days")}</span></div>
<div class="matrix">{#each groups as group}<section class={group.tone}><header><strong>{group.title}</strong><span>{group.models.length}</span><small>{group.description}</small></header><div class="quadrant-content" class:empty={group.models.length === 0}>{#each group.models as model (model.task.blockId)}<WorkspaceTaskItem {model} mode="card" selected={selectedTaskId === model.task.blockId} onSelect={() => onSelect(model)} onToggle={() => onToggle(model)} {onTagClick} {onProjectClick} {onPreview} {onPreviewPointerLeave} {onPreviewFocusLeave} />{/each}{#if group.models.length === 0}<p>{workspaceMessage("widget.tasks.noTasks")}</p>{/if}</div></section>{/each}</div>

<style>
    .matrix-head { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-bottom: 8px; color: var(--wk-ink-faint); font-size: var(--wk-text-sm); }
    .matrix { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; min-width: 0; }
    section { display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 8px; box-sizing: border-box; width: 100%; min-width: 0; min-height: 0; aspect-ratio: 1 / 1; overflow: hidden; padding: 10px; border: 1px solid var(--wk-border); border-radius: 11px; background: var(--wk-background); } section.danger { border-color: var(--wk-error-border); } section.warning { border-color: var(--wk-warning-border); } section.primary { border-color: color-mix(in srgb, var(--wk-primary) 35%, var(--wk-border)); }
    header { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; color: var(--wk-ink-secondary); } header small { grid-column: 1 / -1; color: var(--wk-ink-faint); }
    .quadrant-content { display: grid; align-content: start; gap: 7px; min-height: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; scrollbar-gutter: stable; }
    .quadrant-content.empty { place-items: center; align-content: center; }
    p { margin: 0; color: var(--wk-ink-faint); text-align: center; }
    @container (max-width: 720px) { .matrix { grid-template-columns: 1fr; } section { min-height: 260px; max-height: min(58vh, 440px); aspect-ratio: auto; } }
</style>
