<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import NotebookMultiSelectRow from "../../shared/NotebookMultiSelectRow.svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        notebooks?: any[];
        // 任务管理配置
        TaskManTitle?: string;
        showCompletedTasks?: boolean;
        showTasksDetails?: boolean;
        selectedTasksNotebookIds?: any[];
        docNotebookId?: string;
    }

    let {
        notebooks = [],
        TaskManTitle = $bindable("📋任务管理"),
        showCompletedTasks = $bindable(false),
        showTasksDetails = $bindable(false),
        selectedTasksNotebookIds = $bindable([]),
        docNotebookId = $bindable("")
    }: Props = $props();
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.latestDocs.settings.title")}>
        <input
            type="text"
            bind:value={TaskManTitle}
            placeholder={widgetMessage("widget.docs.enterAWidgetTitle")}
            class="control-full"
        />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.tasks.showCompletedTasks")} description={widgetMessage("widget.tasks.includeCompletedTasksInTheList")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showCompletedTasks} />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.tasks.showTaskDetails")} description={widgetMessage("widget.tasks.displayTaskDetailsInTheList")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showTasksDetails} />
    </SettingRow>

    <NotebookMultiSelectRow
        title={widgetMessage("widget.tasks.taskNotebooks")}
        notebooks={notebooks}
        bind:selected={selectedTasksNotebookIds}
        initialNotebookIds={docNotebookId}
        placeholder={widgetMessage("widget.docs.chooseNotebooks")}
    />
</SettingSection>
