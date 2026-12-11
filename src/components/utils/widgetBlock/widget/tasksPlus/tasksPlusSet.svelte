<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import NotebookMultiSelectRow from "../../shared/NotebookMultiSelectRow.svelte";
    import type { NotebookOption } from "../common/componentMigrationTypes";
    const { t: widgetMessage } = useI18n();

    interface Props {
        TaskManPlusTitle?: string;
        isCustomFilter?: boolean;
        internalFilter?: string;
        customFilter?: string;
        tasksSort?: string;
        tasksPlusSelectedNotebookIds?: NotebookOption[];
        notebooks?: any[];
    }

    let {
        TaskManPlusTitle = $bindable("📋任务管理Plus"),
        isCustomFilter = $bindable(false),
        internalFilter = $bindable("all"),
        customFilter = $bindable(""),
        tasksSort = $bindable("startdate"),
        tasksPlusSelectedNotebookIds = $bindable<NotebookOption[]>([]),
        notebooks = [],
    }: Props = $props();
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.latestDocs.settings.title")}>
        <input
            type="text"
            bind:value={TaskManPlusTitle}
            placeholder={widgetMessage("widget.tasks.taskManagerPlus")}
            class="control-full"
        />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.tasks.customFilter")} description={widgetMessage("widget.tasks.useACustomExpressionInPlaceOfBuilt")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={isCustomFilter} />
    </SettingRow>
</SettingSection>

{#if !isCustomFilter}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.docs.filters")}>
            <select bind:value={internalFilter} class="control-md">
                <option value="all">{widgetMessage("widget.tasks.allTasks")}</option>
                <option value="uncompleted">{widgetMessage("widget.tasks.incompleteTasks")}</option>
                <option value="completed">{widgetMessage("widget.tasks.completedTasks")}</option>
                <option value="today">{widgetMessage("widget.tasks.todaySTasks")}</option>
                <option value="tomorrow">{widgetMessage("widget.tasks.tomorrowSTasks")}</option>
                <option value="mostImportant">{widgetMessage("widget.tasks.urgentTasks")}</option>
            </select>
        </SettingRow>
    </SettingSection>
{:else}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.tasks.filterSyntax")}>
            {#snippet descriptionContent()}
                {widgetMessage("widget.tasks.filterGuideHint")}
                <a href="https://glaube-ty.top/tutorials/siyuan-homepage/task-management-plus/" target="_blank" rel="noopener noreferrer">{widgetMessage("widget.tasks.filterGuide")}</a>
            {/snippet}
            <textarea
                placeholder={widgetMessage("widget.tasks.enterAFilterExpression")}
                bind:value={customFilter}
            ></textarea>
        </SettingRow>
    </SettingSection>
{/if}

<SettingSection>
    <SettingRow title={widgetMessage("widget.docs.sortBy")}>
        <select bind:value={tasksSort} class="control-md">
            <option value="startdate">{widgetMessage("widget.tasks.startDate")}</option>
            <option value="deadline">{widgetMessage("widget.tasks.dueDate")}</option>
            <option value="priority">{widgetMessage("widget.tasks.priority3")}</option>
        </select>
    </SettingRow>
</SettingSection>

<SettingSection title={widgetMessage("widget.tasks.taskScope")}>
    <NotebookMultiSelectRow
        title={widgetMessage("widget.tasks.taskNotebooks2")}
        description={widgetMessage("widget.tasks.leaveBlankForAllNotebooksSelectNotebooksTo")}
        notebooks={notebooks}
        bind:selected={tasksPlusSelectedNotebookIds}
        placeholder={widgetMessage("widget.docs.chooseNotebooks")}
    />
</SettingSection>

<style lang="scss">
    textarea {
        width: 100%;
        min-height: 100px;
        padding: 0.5rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 4px;
        background: var(--b3-theme-background);
        font-family: inherit;
        resize: vertical;
    }
</style>
