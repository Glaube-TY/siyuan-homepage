<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled?: boolean;
        statisticalCardTitle?: string;
        statisticalCardTitleSize?: number;
        statisticalCardTitleColor?: string;
        statisticalCardTitleColorCustom?: boolean;
        statisticalCardContent?: string;
        statisticalCardCountSize?: number;
        statisticalCardCountColor?: string;
        statisticalCardCountColorCustom?: boolean;
        customSQLCount?: string;
    }

    let {
        advancedEnabled,
        statisticalCardTitle = $bindable(),
        statisticalCardTitleSize = $bindable(),
        statisticalCardTitleColor = $bindable(),
        statisticalCardTitleColorCustom = $bindable(false),
        statisticalCardContent = $bindable(),
        statisticalCardCountSize = $bindable(),
        statisticalCardCountColor = $bindable(),
        statisticalCardCountColorCustom = $bindable(false),
        customSQLCount = $bindable()
    }: Props = $props();
</script>

{#if advancedEnabled}
    <SettingSection title={widgetMessage("shell.titleSettings")}>
        <SettingRow title={widgetMessage("settings.titleText")}>
            <input
                type="text"
                bind:value={statisticalCardTitle}
                class="control-full"
            />
        </SettingRow>

        <SettingRow title={widgetMessage("widget.viz.titleSize")}>
            <input
                type="number"
                bind:value={statisticalCardTitleSize}
                class="control-xs"
            />
        </SettingRow>

        <SettingRow title={widgetMessage("widget.viz.titleColor")}>
            <input type="color" aria-label={widgetMessage("widget.viz.titleColor")} bind:value={statisticalCardTitleColor} onchange={() => (statisticalCardTitleColorCustom = true)} />
            <button type="button" class="b3-button b3-button--text" onclick={() => {
                statisticalCardTitleColor = "#000000";
                statisticalCardTitleColorCustom = false;
            }}>{widgetMessage("mobile.followTheme")}</button>
        </SettingRow>
    </SettingSection>

    <SettingSection title={widgetMessage("widget.viz.statistic")}>
        <SettingRow title={widgetMessage("widget.viz.metric2")}>
            <select bind:value={statisticalCardContent} class="control-md">
                <option value="notebooksCount">{widgetMessage("widget.viz.notebooks")}</option>
                <option value="docsCount">{widgetMessage("widget.viz.documents")}</option>
                <option value="blocksCount">{widgetMessage("widget.viz.blocks2")}</option>
                <option value="wordsCount">{widgetMessage("widget.viz.wordCount")}</option>
                <option value="tasksCount">{widgetMessage("widget.viz.tasks")}</option>
                <option value="doneTasksCount">{widgetMessage("widget.viz.completedTasks")}</option>
                <option value="undoneTasksCount">{widgetMessage("widget.viz.incompleteTasks")}</option>
                <option value="dailyNotesCount">{widgetMessage("widget.viz.dailyNotes")}</option>
                <option value="tagsCount">{widgetMessage("widget.viz.tags")}</option>
                <option value="citationCount">{widgetMessage("settings.statusVariable.citationCount.label")}</option>
                <option value="codeBlocksCount">{widgetMessage("widget.viz.codeBlocks")}</option>
                <option value="mathBlocksCount">{widgetMessage("widget.viz.formulas")}</option>
                <option value="headingBlocksCount">{widgetMessage("settings.statusVariable.headingBlocksCount.label")}</option>
                <option value="paragraphBlocksCount">{widgetMessage("settings.statusVariable.paragraphBlocksCount.label")}</option>
                <option value="dueTodayTasksCount">{widgetMessage("widget.viz.tasksDueToday")}</option>
                <option value="overdueTasksCount">{widgetMessage("widget.viz.overdueTasks")}</option>
                <option value="highPriorityTasksCount">{widgetMessage("widget.viz.highPriorityTasks")}</option>
                <option value="unscheduledTasksCount">{widgetMessage("widget.viz.unscheduledTasks")}</option>
                <option value="customSQLCount">{widgetMessage("widget.viz.sqlResultRows")}</option>
            </select>
        </SettingRow>
    </SettingSection>

    <SettingSection title={widgetMessage("widget.viz.numberAppearance")}>
        <SettingRow title={widgetMessage("widget.viz.numberSize")}>
            <input
                type="number"
                bind:value={statisticalCardCountSize}
                class="control-xs"
            />
        </SettingRow>

        <SettingRow title={widgetMessage("widget.viz.numberColor")}>
            <input type="color" aria-label={widgetMessage("widget.viz.numberColor")} bind:value={statisticalCardCountColor} onchange={() => (statisticalCardCountColorCustom = true)} />
            <button type="button" class="b3-button b3-button--text" onclick={() => {
                statisticalCardCountColor = "#000000";
                statisticalCardCountColorCustom = false;
            }}>{widgetMessage("mobile.followTheme")}</button>
        </SettingRow>
    </SettingSection>

    {#if statisticalCardContent === "customSQLCount"}
        <SettingSection title={widgetMessage("widget.viz.customSql")}>
            <SettingRow title={widgetMessage("widget.viz.sqlQuery")}>
                <textarea bind:value={customSQLCount}></textarea>
            </SettingRow>
        </SettingSection>
    {/if}
{:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.statisticalCard.title")}
        subtitle={widgetMessage("widget.viz.displayAKeyStatistic")}
        icon="barChart"
        features={[
            widgetMessage("widget.viz.dataVisualization"),
            widgetMessage("widget.viz.chooseAMetric"),
            widgetMessage("widget.viz.trackAndDisplayStatistics")
        ]}
        highlights={[widgetMessage("widget.viz.dataVisualization2"), widgetMessage("widget.viz.customMetrics"), widgetMessage("widget.viz.keyIndicators")]}
    />
{/if}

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
