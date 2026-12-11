<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { Snippet } from "svelte";
    import type { EnhancedDiaryWorkspaceProject } from "../enhancedDiaryWorkspaceData";
    import type { WorkspaceTaskPriorityLevel } from "../enhancedDiaryWorkspaceTaskModel";
    import type { WorkspaceTaskScheduleFilter } from "../enhancedDiaryWorkspaceNavigation";
    import WorkspaceTaskIcon from "./WorkspaceTaskIcon.svelte";
    const { t: workspaceMessage } = useI18n();

    type RiskFilter = "all" | "risk" | "stale" | "deadline" | "relation";
    type SourceKind = "new" | "migrated" | "normal";
    interface Props {
        projects: EnhancedDiaryWorkspaceProject[];
        tagOptions: string[];
        projectTargetId: string;
        selectedTags: string[];
        priorityLevels: WorkspaceTaskPriorityLevel[];
        schedule: WorkspaceTaskScheduleFilter;
        sources: SourceKind[];
        risk: RiskFilter;
        activeCount: number;
        compactActiveCount: number;
        canClear: boolean;
        onProjectChange: (value: string) => void;
        onTagsChange: (value: string[]) => void;
        onPrioritiesChange: (value: WorkspaceTaskPriorityLevel[]) => void;
        onScheduleChange: (value: WorkspaceTaskScheduleFilter) => void;
        onSourcesChange: (value: SourceKind[]) => void;
        onRiskChange: (value: RiskFilter) => void;
        onClear: () => void;
        shortcuts?: Snippet;
    }

    let {
        projects, tagOptions, projectTargetId, selectedTags, priorityLevels, schedule, sources, risk,
        activeCount, compactActiveCount, canClear, onProjectChange, onTagsChange, onPrioritiesChange, onScheduleChange,
        onSourcesChange, onRiskChange, onClear, shortcuts,
    }: Props = $props();
    let detailsElement = $state<HTMLDetailsElement | null>(null);
    let open = $state(false);
    let tagSearch = $state("");
    const visibleTags = $derived(tagOptions.filter((tag) => tag.toLocaleLowerCase().includes(tagSearch.trim().toLocaleLowerCase())));
    const priorityOptions: Array<{ value: WorkspaceTaskPriorityLevel; label: string }> = [
        { value: 0, label: workspaceMessage("widget.tasks.none") }, { value: 1, label: workspaceMessage("settings.low") }, { value: 2, label: workspaceMessage("settings.medium") },
        { value: 3, label: workspaceMessage("settings.high") }, { value: 4, label: workspaceMessage("widget.tasks.urgent") },
    ];

    function toggleTag(tag: string): void {
        onTagsChange(selectedTags.includes(tag) ? selectedTags.filter((value) => value !== tag) : [...selectedTags, tag]);
    }
    function togglePriority(value: WorkspaceTaskPriorityLevel): void {
        onPrioritiesChange(priorityLevels.includes(value)
            ? priorityLevels.filter((level) => level !== value)
            : [...priorityLevels, value]);
    }
    function toggleSource(value: SourceKind): void {
        onSourcesChange(sources.includes(value)
            ? sources.filter((source) => source !== value)
            : [...sources, value]);
    }
    function handleWindowPointerDown(event: PointerEvent): void {
        if (!open) return;
        if (event.target instanceof Node && detailsElement?.contains(event.target)) return;
        open = false;
    }
    function handleWindowKeydown(event: KeyboardEvent): void {
        if (open && event.key === "Escape") closePopover();
    }
    function closePopover(): void {
        open = false;
        detailsElement?.querySelector("summary")?.focus();
    }
    function handleClear(): void {
        onClear();
        tagSearch = "";
        closePopover();
    }
</script>

<svelte:window onpointerdown={handleWindowPointerDown} onkeydown={handleWindowKeydown} />

<details class="task-filter-popover" bind:this={detailsElement} bind:open>
    <summary class:active={activeCount > 0} class:compact-active={compactActiveCount > 0} aria-expanded={open}>
        <WorkspaceTaskIcon name="filter" />{workspaceMessage("workspaces.diary.filter")}
        {#if activeCount}<span class="wide-count">{activeCount}</span>{/if}
        {#if compactActiveCount}<span class="compact-count">{compactActiveCount}</span>{/if}
    </summary>
    <div class="popover-panel">
        <div class="popover-heading">
            <strong>{workspaceMessage("workspaces.diary.taskFilters")}</strong>
            <button type="button" class="popover-close" onclick={closePopover}>{workspaceMessage("common.close")}</button>
        </div>
        {@render shortcuts?.()}
        <label>{workspaceMessage("widget.time.project")}
            <select value={projectTargetId} onchange={(event) => onProjectChange((event.currentTarget as HTMLSelectElement).value)}>
                <option value="">{workspaceMessage("workspaces.diary.allProjects")}</option><option value="__none__">{workspaceMessage("workspaces.diary.noLinkedProject")}</option>
                {#each projects as project}
                    <option value={project.targetId}>{"　".repeat(project.level)}{project.name}{project.status === "archived" ? workspaceMessage("workspaces.diary.archived3") : ""}</option>
                {/each}
            </select>
        </label>

        <fieldset><legend>{workspaceMessage("workspaces.diary.tagsMatchAny")}</legend>
            {#if tagOptions.length > 8}<input class="tag-search" type="search" bind:value={tagSearch} placeholder={workspaceMessage("workspaces.diary.searchTags")} />{/if}
            <div class="check-grid tag-grid">
                {#each visibleTags as tag}
                    <label><input type="checkbox" checked={selectedTags.includes(tag)} onchange={() => toggleTag(tag)} />#{tag}#</label>
                {/each}
                {#if visibleTags.length === 0}<span class="empty">{workspaceMessage("workspaces.diary.noMatchingTags")}</span>{/if}
            </div>
        </fieldset>

        <fieldset><legend>{workspaceMessage("widget.tasks.priority")}</legend><div class="check-grid">
            {#each priorityOptions as option}<label><input type="checkbox" checked={priorityLevels.includes(option.value)} onchange={() => togglePriority(option.value)} />{option.label}</label>{/each}
        </div></fieldset>

        <fieldset><legend>{workspaceMessage("workspaces.diary.taskSourcesMatchAny")}</legend><div class="check-grid source-grid">
            {#each [["new", workspaceMessage("workspaces.diary.addedToday")], ["migrated", workspaceMessage("workspaces.diary.carriedOverToday")], ["normal", workspaceMessage("workspaces.diary.pastTasks")]] as option}
                <label><input type="checkbox" checked={sources.includes(option[0] as SourceKind)} onchange={() => toggleSource(option[0] as SourceKind)} />{option[1]}</label>
            {/each}
        </div></fieldset>

        <div class="select-grid">
            <label>{workspaceMessage("workspaces.diary.schedule")}<select value={schedule} onchange={(event) => onScheduleChange((event.currentTarget as HTMLSelectElement).value as WorkspaceTaskScheduleFilter)}>
                <option value="all">{workspaceMessage("mobile.all")}</option><option value="range">{workspaceMessage("workspaces.diary.startAndDueDates")}</option><option value="start_only">{workspaceMessage("workspaces.diary.startDateOnly")}</option><option value="deadline_only">{workspaceMessage("workspaces.diary.dueDateOnly")}</option><option value="unscheduled">{workspaceMessage("workspaces.diary.unscheduled")}</option><option value="invalid">{workspaceMessage("workspaces.diary.dateIssues")}</option>
            </select></label>
            <label>{workspaceMessage("workspaces.diary.risk")}<select value={risk} onchange={(event) => onRiskChange((event.currentTarget as HTMLSelectElement).value as RiskFilter)}>
                <option value="all">{workspaceMessage("mobile.all")}</option><option value="risk">{workspaceMessage("workspaces.diary.highRisk")}</option><option value="stale">{workspaceMessage("workspaces.diary.stalled")}</option><option value="deadline">{workspaceMessage("workspaces.diary.deadlineAtRisk")}</option><option value="relation">{workspaceMessage("workspaces.diary.checkProjectLink")}</option>
            </select></label>
        </div>
        <button type="button" class="clear" onclick={handleClear} disabled={!canClear}>{workspaceMessage("workspaces.diary.clearAllFilters")}</button>
    </div>
</details>

<style>
    .task-filter-popover { position: relative; }
    summary { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 0 10px; border: 1px solid var(--wk-border); border-radius: 8px; color: var(--wk-ink-secondary); background: var(--wk-surface); cursor: pointer; list-style: none; white-space: nowrap; }
    summary:focus-visible { outline: 2px solid var(--wk-primary); outline-offset: -2px; }
    .compact-count { display: none; }
    @container (max-width: 600px) {
        .task-filter-popover { position: static; }
        .task-filter-popover .popover-panel {
            z-index: 70;
            inset-inline: 0 auto;
            width: min(390px, 100%);
            max-height: min(42vh, 420px);
        }
        summary {
            box-sizing: border-box;
            height: 34px;
            min-height: 34px;
            gap: 4px;
            padding-inline: 7px;
            border-color: var(--wk-border-light);
            border-radius: var(--wk-radius-sm);
        }
        summary:hover { background: var(--wk-surface-3); }
        summary.compact-active { color: var(--wk-primary); border-color: var(--wk-primary); }
        summary :global(svg), .wide-count { display: none; }
        .compact-count { display: inline; }
    }
    summary::-webkit-details-marker { display: none; }
    summary.active { color: var(--wk-primary); border-color: var(--wk-primary); }
    .popover-panel { position: absolute; z-index: 20; top: calc(100% + 6px); right: 0; display: grid; gap: 12px; width: min(390px, 100cqw, calc(100vw - 36px)); max-height: min(70vh, 620px); overflow: auto; padding: 14px; border: 1px solid var(--wk-border); border-radius: 12px; background: var(--wk-surface); box-shadow: var(--wk-shadow-popover); box-sizing: border-box; }
    .popover-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: var(--wk-ink); }
    .popover-close { min-height: 34px; padding: 0 10px; border: 1px solid var(--wk-border); border-radius: 7px; background: var(--wk-background); color: var(--wk-ink-secondary); cursor: pointer; }
    label { display: grid; gap: 5px; color: var(--wk-ink-secondary); font-size: var(--wk-text-sm); }
    select, .tag-search { width: 100%; min-height: 34px; padding: 5px 8px; border: 1px solid var(--wk-border); border-radius: 7px; background: var(--wk-background); color: var(--wk-ink); box-sizing: border-box; }
    fieldset { min-width: 0; margin: 0; padding: 9px; border: 1px solid var(--wk-border-light); border-radius: 8px; }
    legend { padding: 0 5px; color: var(--wk-ink-muted); font-size: var(--wk-text-xs); }
    .check-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; }
    .check-grid label { display: flex; align-items: center; gap: 4px; min-width: 0; }
    .tag-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); max-height: 150px; overflow: auto; }
    .source-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .tag-grid label { overflow-wrap: anywhere; }
    .select-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
    .clear { justify-self: end; border: 0; background: transparent; color: var(--wk-primary); cursor: pointer; }
    .clear:disabled { color: var(--wk-ink-faint); cursor: default; }
    .empty { color: var(--wk-ink-faint); font-size: var(--wk-text-sm); }
    @media (max-width: 560px) { .popover-panel { position: fixed; left: 12px; right: 12px; top: 18vh; width: auto; } .check-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
