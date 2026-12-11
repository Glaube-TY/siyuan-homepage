<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount, onDestroy } from "svelte";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    import { isCompactDesktopWidgetTheme, subscribeWidgetPresentation } from "@/homepage/theme/widgetPresentation/runtime";
    import { showMessage } from "siyuan";
    import { openDocs } from "@/components/tools/openDocs";
    import { formatTasksList } from "@/features/task-data/task-query";
    import { updateTaskListItemMarker, updateBlock } from "@/api";
    import {
        ensureTaskBlockExists,
        updateTaskIndexItem,
    } from "@/components/tools/siyuanComponentDataApi";
    import { loadTaskData } from "@/features/task-data/task-data-service";
    import LocalIndexEmptyState from "../common/LocalIndexEmptyState.svelte";
    import type { WidgetRuntimeContext } from "../../widgetMountRegistry";
    import ClassicTaskMetadata from "../tasks/ClassicTaskMetadata.svelte";
    import { formatLocalDate } from "@/components/tools/date-utils";
    import { resolveTaskRowPresentation } from "../tasks/taskRowPresentation";
    const { t: widgetMessage } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        runtimeContext?: WidgetRuntimeContext;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", runtimeContext = {}, placement = "homepage" }: Props = $props();
    const isMobilePlacement = $derived(placement === "mobile");
    let widgetRoot = $state<HTMLDivElement>();
    let compactDesktop = $state(false);

    const parsed = $derived(JSON.parse(contentTypeJson));
    let TaskManPlusTitle = $derived(parsed.data?.TaskManPlusTitle || "📋任务管理Plus");
    let internalFilter = $derived(parsed.data?.internalFilter || "all");
    let isCustomFilter = $derived(parsed.data?.isCustomFilter || false);
    let customFilter = $derived(parsed.data?.customFilter || "");
    let tasksSort = $derived(parsed.data?.tasksSort || "startdate");
    let tasksPlusSelectedNotebookIds = $derived<{ label: string; value: string }[]>(
        parsed.data?.tasksPlusSelectedNotebookIds ?? []
    );
    let tasksList = $state.raw<any[]>([]);
    let tasksListFormat: any = $state();
    let taskDataStatus = $state<"ok" | "empty" | "limited" | "disabled" | "unsupported" | "error">("empty");
    let taskStatusMessage = $state("");
    let isInitializing = $state(false);
    // 组件销毁后丢弃异步结果，避免更新已卸载状态
    let isDestroyed = false;

    async function handleCheck(event: Event, task: any) {
        const isChecked = (event.target as HTMLInputElement).checked;
        const marker = isChecked ? "X" : " ";

        try {
            const exists = await ensureTaskBlockExists(task.id);
            if (!exists) {
                showMessage(widgetMessage("widget.tasks.removedTheDeletedTaskFromTheIndex"), 3000);
                tasksListFormat = Array.isArray(tasksListFormat)
                    ? tasksListFormat.filter((item) => item.id !== task.id)
                    : [];
                event.preventDefault();
                return;
            }
            await updateTaskListItemMarker(task.id, marker);

            task.taskCheck = marker;
            task.initmarkdown = task.initmarkdown.replace(
                /\[([xX ]?)\]/,
                `[${marker}]`,
            );
            await updateTaskIndexItem({
                id: task.id,
                markdown: task.initmarkdown,
                content: task.taskname,
                hpath: task.hpath,
                box: task.box,
                updated: task.updated,
                checked: isChecked,
                source: "plugin",
            });
        } catch {
            task.taskCheck = isChecked ? " " : "X";
            event.preventDefault();
            showMessage(widgetMessage("widget.tasks.couldNotUpdateTaskStatus"), 3000);
        }
    }

    function parseRecurrence(recurrence: string): {
        type: "daily" | "weekly" | "monthly" | "ndays" | "nweeks" | "nmonths";
        value?: number;
    } {
        recurrence = recurrence.trim();

        if (recurrence === "每天") return { type: "daily" };
        if (recurrence === "每周") return { type: "weekly" };
        if (recurrence === "每月") return { type: "monthly" };

        const dailyMatch = recurrence.match(/每(\d+)天/);
        if (dailyMatch)
            return { type: "ndays", value: parseInt(dailyMatch[1]) };

        const weeklyMatch = recurrence.match(/每(\d+)周/);
        if (weeklyMatch)
            return { type: "nweeks", value: parseInt(weeklyMatch[1]) };

        const monthlyMatch = recurrence.match(/每(\d+)月/);
        if (monthlyMatch)
            return { type: "nmonths", value: parseInt(monthlyMatch[1]) };

        return { type: null! };
    }

    async function updateTaskBasedOnRecurrence(task: any) {
        const { parsed } = task;
        if (!parsed.recurrence) return;

        const recurrenceInfo = parseRecurrence(parsed.recurrence);
        if (!recurrenceInfo.type) return;

        let baseDateStr = parsed.deadline || parsed.startDate;
        if (!baseDateStr) return;

        const [year, month, day] = baseDateStr.split("-").map(Number);
        let baseDate = new Date(year, month - 1, day);
        if (isNaN(baseDate.getTime())) return;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let intervalDays = 0;
        let shouldUpdate = false;

        switch (recurrenceInfo.type) {
            case "daily":
                intervalDays = 1;
                shouldUpdate = baseDate <= today;
                break;

            case "weekly":
                intervalDays = 7;
                shouldUpdate =
                    baseDate <= today && today.getDay() === baseDate.getDay();
                break;

            case "monthly":
                shouldUpdate = baseDate.getDate() === today.getDate();
                break;

            case "ndays":
                intervalDays = recurrenceInfo.value!;
                shouldUpdate =
                    Math.floor(
                        (today.getTime() - baseDate.getTime()) /
                            (1000 * 60 * 60 * 24),
                    ) %
                        intervalDays ===
                    0;
                break;

            case "nweeks":
                intervalDays = recurrenceInfo.value! * 7;
                shouldUpdate =
                    Math.floor(
                        (today.getTime() - baseDate.getTime()) /
                            (1000 * 60 * 60 * 24),
                    ) %
                        intervalDays ===
                    0;
                break;

            case "nmonths":
                const monthsDiff =
                    (today.getFullYear() - baseDate.getFullYear()) * 12 +
                    (today.getMonth() - baseDate.getMonth());
                shouldUpdate =
                    monthsDiff > 0 && today.getDate() === baseDate.getDate();
                break;
        }

        if (!shouldUpdate) return;

        const todayDate = new Date(today);

        let newBaseDate: Date;

        switch (recurrenceInfo.type) {
            case "daily":
            case "ndays":
            case "nweeks":
                newBaseDate = todayDate;
                break;

            case "weekly":
                newBaseDate = new Date(today);
                newBaseDate.setDate(newBaseDate.getDate() + 7);
                break;

            case "monthly":
                newBaseDate = new Date(today);
                newBaseDate.setMonth(newBaseDate.getMonth() + 1);
                break;

            case "nmonths":
                newBaseDate = new Date(today);
                newBaseDate.setMonth(
                    newBaseDate.getMonth() + recurrenceInfo.value!,
                );
                break;
        }

        const formattedNewDate = `${newBaseDate.getFullYear()}-${String(newBaseDate.getMonth() + 1).padStart(2, "0")}-${String(newBaseDate.getDate()).padStart(2, "0")}`;

        const lines = task.initmarkdown.split("\n");
        let firstLine = lines[0];

        firstLine = firstLine.replace(/\[([xX ])\]/, "[ ]");

        if (parsed.deadline) {
            firstLine = replaceDateField(firstLine, "📅", formattedNewDate);
        }

        const newMarkdown = updateFirstLineOnly(task.initmarkdown, firstLine);

        try {
            const exists = await ensureTaskBlockExists(task.id);
            if (!exists) {
                showMessage(widgetMessage("widget.tasks.removedTheDeletedTaskFromTheIndex"), 3000);
                return;
            }
            await updateBlock("markdown", newMarkdown, task.id);

            task.taskCheck = "- [ ]";
            task.parsed.deadline = formattedNewDate;
            task.initmarkdown = newMarkdown;
            await updateTaskIndexItem({
                id: task.id,
                markdown: newMarkdown,
                content: task.taskname,
                hpath: task.hpath,
                box: task.box,
                updated: new Date().toISOString(),
                checked: false,
                source: "plugin",
            });
        } catch {
            showMessage(widgetMessage("widget.tasks.couldNotUpdateRecurringTask"), 3000);
        }
    }

    function replaceDateField(
        markdown: string,
        fieldSymbol: "📅" | "⌛",
        newDate: string,
    ): string {
        const regex = new RegExp(`(${fieldSymbol}[^📅📅⌛❗🔁⏰📍#]+)`, "g");
        return markdown.replace(regex, (match) => {
            const parts = match.trim().split(/[^\d-]/);
            if (parts.length === 1 && !parts[0]) return match;

            return fieldSymbol + newDate;
        });
    }

    function updateFirstLineOnly(
        markdown: string,
        newFirstLine: string,
    ): string {
        const lines = markdown.split("\n");
        lines[0] = newFirstLine;
        return lines.join("\n");
    }

    async function loadTasks(readOnly = false): Promise<void> {
        if (!readOnly) isInitializing = true;
        try {
            const taskResult = await loadTaskData(plugin, {
                notebookIds: tasksPlusSelectedNotebookIds.map((item) => item.value),
                refresh: !readOnly,
                forceRefresh: runtimeContext.forceIndexRefresh === true,
            });
            if (isDestroyed) return;
            taskDataStatus = taskResult.status;
            taskStatusMessage = taskResult.message || "";
            tasksList = taskResult.items;
            tasksListFormat = await formatTasksList(tasksList, internalFilter, isCustomFilter, customFilter, tasksSort);
            if (!readOnly) {
                for (const task of tasksListFormat) {
                    if (isDestroyed) return;
                    await updateTaskBasedOnRecurrence(task);
                }
            }
        } catch {
            if (isDestroyed) return;
            taskDataStatus = "error";
            taskStatusMessage = widgetMessage("widget.tasks.couldNotReadTheTaskIndex");
            tasksList = [];
            tasksListFormat = [];
        } finally {
            if (!isDestroyed) isInitializing = false;
        }
    }

    onMount(() => {
        isDestroyed = false;
        void loadTasks();
        if (widgetRoot && !isMobilePlacement) return subscribeWidgetPresentation(widgetRoot, ({ surface, themeId }) => {
            compactDesktop = surface === "desktop-homepage" && isCompactDesktopWidgetTheme(themeId);
        });
    });

    onDestroy(() => {
        isDestroyed = true;
    });
</script>

<div class="content-display" class:mobile-task-plus={isMobilePlacement} data-widget-part="root" bind:this={widgetRoot}>
    <WidgetSemanticTitle
        widgetType="TaskManPlus"
        configuredTitle={TaskManPlusTitle}
        semanticLabel={widgetMessage("widget.taskManPlus.title")}
        fallbackIcon="iconCheck"
        compact={isMobilePlacement}
        summary={isMobilePlacement ? `${Array.isArray(tasksListFormat) ? tasksListFormat.length : 0} 项` : undefined}
    />
    <div class="hp-widget-body" data-widget-part="body">
    <div class="tasks-list-container" data-widget-part="list">
        {#if Array.isArray(tasksListFormat) && tasksListFormat.length > 0}
            {#each tasksListFormat as task}
                {@const completed = task.taskCheck?.includes("X") || task.taskCheck?.includes("x")}
                {@const entry = compactDesktop
                    ? resolveTaskRowPresentation(task.taskname || "未命名任务", task.parsed, Boolean(completed), formatLocalDate(new Date()))
                    : null}
                <div class="task-item" data-widget-part="item" class:completed={compactDesktop && completed}>
                    {#snippet checkbox()}
                        <input
                            type="checkbox"
                            aria-label={widgetMessage("widget.tasks.toggleTaskCompletion2", { value1: String(entry?.title || task.taskname || "未命名任务") })}
                            checked={completed}
                            class="task-checkbox"
                            onchange={(e) => handleCheck(e, task)}
                        />
                    {/snippet}
                    {#snippet title()}
                        <button
                            type="button"
                            class="task-name"
                            data-widget-part="primary"
                            onclick={() => openDocs(plugin, task.id, 1)}
                            title={task.taskname || widgetMessage("widget.tasks.untitledTask")}
                        >
                            {entry?.title || task.taskname || widgetMessage("widget.tasks.untitledTask")}
                        </button>
                    {/snippet}
                    {#if isMobilePlacement}
                        <div class="task-row-header">
                            <label class="task-check">{@render checkbox()}</label>
                            {@render title()}
                        </div>
                    {:else}
                        <div class="checkbox-label">
                            {@render checkbox()}
                            {@render title()}
                        </div>
                    {/if}
                    <div class="tasks-details" data-widget-part="meta">
                        {#if entry}
                            <ClassicTaskMetadata {entry} source={task.hpath} />
                        {:else}
                            <div class="meta-row">
                                {#if task.parsed.startDate || task.parsed.deadline}
                                    <div class="date-group">
                                        {#if task.parsed.startDate}
                                            <span class="date-item">
                                                ⌛
                                                {task.parsed.startDate}
                                            </span>
                                        {/if}
                                        {#if task.parsed.deadline}
                                            <span class="date-item">
                                                📅
                                                {task.parsed.deadline}
                                            </span>
                                        {/if}
                                    </div>
                                {/if}
                                {#if task.parsed.priority}
                                    <span class="priority">
                                        {task.parsed.priority}
                                    </span>
                                {/if}
                            </div>
                        {/if}

                        <div class="meta-row">
                            {#if task.parsed.recurrence}
                                <span class="meta-item">
                                    🔁
                                    {task.parsed.recurrence}
                                </span>
                            {/if}
                            {#if task.parsed.reminder}
                                <span class="meta-item">
                                    ⏰
                                    {task.parsed.reminder}
                                </span>
                            {/if}
                            {#if task.parsed.location}
                                <span class="meta-item">
                                    📍
                                    {task.parsed.location}
                                </span>
                            {/if}
                        </div>

                        {#if task.parsed.tags?.length > 0}
                            <div class="tags">
                                {#each task.parsed.tags as tag}
                                    <span class="tag">{tag}</span>
                                {/each}
                            </div>
                        {/if}

                        {#if !entry}
                            <div class="hpath">
                                📄
                                {task.hpath}
                            </div>
                        {/if}
                    </div>
                </div>
            {/each}
        {:else if isInitializing}
            <div class="empty-tips">
                <strong>{widgetMessage("widget.tasks.initializingTheTaskIndex")}</strong>
            </div>
        {:else}
            {#if taskDataStatus === "disabled"}
                <LocalIndexEmptyState title={widgetMessage("widget.tasks.theTaskIndexHasNotBeenBuilt")} state="unindexed" {plugin} indexFocusKey="index-tasks" />
            {:else if taskDataStatus === "error" || taskDataStatus === "unsupported"}
                <LocalIndexEmptyState title={widgetMessage("widget.tasks.theTaskIndexIsTemporarilyUnavailable")} message={taskStatusMessage} state="error"
                    {plugin} indexFocusKey="index-tasks" onRetry={() => loadTasks(true)} />
            {:else if tasksList.length}
                <LocalIndexEmptyState title={widgetMessage("widget.tasks.noTasksMatchTheFilters")} message={widgetMessage("widget.tasks.adjustTheFiltersInWidgetSettings")}
                    {plugin} indexFocusKey="index-tasks" />
            {:else}
                <LocalIndexEmptyState title={widgetMessage("widget.tasks.noTasks")}
                    message={taskDataStatus === "limited" ? taskStatusMessage : widgetMessage("widget.tasks.addTasksInYourDocuments")}
                    {plugin} indexFocusKey="index-tasks" />
            {/if}
        {/if}
    </div>
    </div>
</div>

<style lang="scss">
    .hp-widget-body {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        overflow: hidden;
    }

    .content-display {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        padding: 10px;
        box-sizing: border-box;

        :global(.hp-widget-title) {
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 0.5rem;
            padding-bottom: 0.3rem;
            border-bottom: 1px solid var(--b3-border-color);
            text-align: center;
            display: inline-block;
            line-height: 1.2;
        }

        .tasks-list-container {
            width: 100%;
            flex: 1;
            overflow-y: auto;
            display: flex;
            flex-direction: column;
            gap: 0.5rem;
            min-width: 0;
            min-height: 0;

            .task-item {
                display: block;
                flex: 0 0 auto;
                min-width: 0;
                min-height: 0;
                padding: 0.75rem;
                background-color: var(--b3-theme-surface);
                border-radius: 6px;
                transition: background-color 0.2s ease;
                width: 100%;
                box-sizing: border-box;

                &:hover {
                    background-color: var(--b3-list-hover);
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
                }

                .checkbox-label {
                    display: grid;
                    grid-template-columns: auto minmax(0, 1fr);
                    align-items: start;
                    gap: 0.5rem;
                    min-width: 0;
                    cursor: pointer;
                }

                .task-checkbox {
                    flex: 0 0 auto;
                    margin: 2px 0 0;
                    accent-color: var(--b3-theme-primary);
                }

                .task-name {
                    background: none;
                    border: none;
                    padding: 0;
                    font: inherit;
                    color: var(--b3-theme-primary);
                    font-weight: bold;
                    text-align: left;
                    cursor: pointer;
                    display: block;
                    min-width: 0;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    line-height: 1.4;

                    &:hover {
                        text-decoration: underline;
                    }
                }

                .tasks-details {
                    display: flex;
                    flex-direction: column;
                    gap: 0.25rem;
                    min-width: 0;
                    width: auto;
                    margin-top: 0.375rem;
                    padding-left: 1.5rem;
                    overflow: hidden;
                    box-sizing: border-box;
                    font-size: 0.9em;
                    white-space: normal;

                    .meta-row {
                        display: flex;
                        gap: 0.25rem 0.5rem;
                        flex-wrap: wrap;
                        min-width: 0;
                        margin: 0;
                        align-items: center;
                    }

                    .meta-row:empty {
                        display: none;
                    }

                    .date-group {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 0.5rem;
                        min-width: 0;
                    }

                    .tags {
                        margin-top: 0;
                        display: flex;
                        gap: 0.4rem;
                        flex-wrap: wrap;
                        align-items: flex-start;
                    }

                    .tag {
                        background: var(--b3-theme-surface-lighter);
                        padding: 0.2em 0.6em;
                        border-radius: 12px;
                        font-size: 0.85em;
                    }

                    .hpath {
                        min-width: 0;
                        margin-top: 0;
                        overflow: hidden;
                        font-size: 0.85em;
                        opacity: 0.7;
                        text-overflow: ellipsis;
                        white-space: nowrap;
                    }
                }
            }

            .empty-tips {
                text-align: center;
                color: var(--b3-theme-secondary);
                padding: 1rem;
                display: flex;
                min-height: 120px;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 6px;
                border: 1px dashed var(--b3-border-color);
                border-radius: 8px;

                strong {
                    color: var(--b3-theme-on-surface);
                }
            }
        }
    }
    .mobile-task-plus .tasks-list-container {
        overflow: visible;
        gap: 6px;

        .task-item {
            padding: 0 8px 5px;
            border-radius: 10px;
            background: var(--hp-mobile-note-surface, var(--b3-theme-surface));

            .task-row-header {
                display: grid;
                grid-template-columns: 44px minmax(0, 1fr);
                align-items: center;
                gap: 4px;
            }

            .task-check {
                min-height: 44px;
                display: grid;
                place-items: center;
                cursor: pointer;
            }

            .task-checkbox {
                width: 20px;
                height: 20px;
                margin: 0;
                justify-self: center;
            }

            .task-name {
                min-height: 44px;
                color: var(--b3-theme-on-background);
                font-size: 14px;
                font-weight: 600;
            }

            .tasks-details {
                display: grid;
                grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
                align-items: center;
                gap: 2px 8px;
                margin-top: 0;
                padding-inline-start: 48px;
                color: var(--hp-mobile-note-secondary, var(--b3-theme-on-background));
                font-size: 12px;
                line-height: 1.25;
                overflow-wrap: anywhere;

                .meta-row {
                    grid-column: 1 / -1;
                    gap: 2px 6px;
                }

                .date-group,
                .tags {
                    gap: 2px 6px;
                }

                .tag {
                    padding: 1px 5px;
                    background: color-mix(in srgb, var(--b3-theme-on-background) 5%, transparent);
                }

                .tag,
                .hpath {
                    font-size: 12px;
                }

                .hpath {
                    opacity: 1;
                }

                .hpath:not(.tags + .hpath) {
                    grid-column: 1 / -1;
                }
            }
        }

        .empty-tips {
            color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
        }
    }
</style>
