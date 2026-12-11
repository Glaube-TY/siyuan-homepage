<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import DocIconPickerRow from "../../shared/DocIconPickerRow.svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        docJournalLimit?: number;
        recentJournalsShowType?: string;
        recentJournalsCalendarIcon?: string;
        recentJournalsCalendarIconSize?: number;
        useBuiltinDocIcon?: boolean;
        showLatestDailyNotesFloatDoc?: boolean;
        latestDailyNotesFloatDocShowTime?: number;
    }

    let {
        docJournalLimit = $bindable(5),
        recentJournalsShowType = $bindable("list"),
        recentJournalsCalendarIcon = $bindable("📝"),
        recentJournalsCalendarIconSize = $bindable(16),
        useBuiltinDocIcon = $bindable(false),
        showLatestDailyNotesFloatDoc = $bindable(true),
        latestDailyNotesFloatDocShowTime = $bindable(0.1)
    }: Props = $props();

    // 下拉选项
    const limitOptions = [5, 10, 15, 20, 50, 100];
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.docs.chooseAView")}>
        <select bind:value={recentJournalsShowType} class="control-sm">
            <option value="list">{widgetMessage("widget.docs.listView")}</option>
            <option value="calendar">{widgetMessage("widget.docs.calendarView")}</option>
        </select>
    </SettingRow>

    {#if recentJournalsShowType === "list"}
        <SettingRow title={widgetMessage("widget.docs.numberOfDailyNotes")}>
            <select bind:value={docJournalLimit} class="control-sm">
                {#each limitOptions as option}
                    <option value={option}>{option}</option>
                {/each}
            </select>
        </SettingRow>

        <SettingRow title={widgetMessage("widget.latestDocs.settings.builtinIcon")} description={widgetMessage("widget.latestDocs.settings.builtinIconDescription")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={useBuiltinDocIcon} />
        </SettingRow>
    {/if}

    {#if recentJournalsShowType === "calendar"}
        <DocIconPickerRow
            title={widgetMessage("widget.docs.dailyNoteIcon")}
            description={widgetMessage("widget.docs.iconForDailyNotesOnTheCalendar")}
            bind:value={recentJournalsCalendarIcon}
            fallback="📝"
            buttonTitle={widgetMessage("widget.docs.chooseEmoji")}
        />

        <SettingRow title={widgetMessage("widget.docs.iconSize")} description={widgetMessage("widget.docs.sizeOfTheCalendarSDailyNoteIcon")}>
            <input
                type="number"
                bind:value={recentJournalsCalendarIconSize}
                min="10"
                max="50"
                class="control-xs"
            />
        </SettingRow>

        <SettingRow title={widgetMessage("widget.latestDocs.settings.builtinIcon")} description={widgetMessage("widget.latestDocs.settings.builtinIconDescription")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={useBuiltinDocIcon} />
        </SettingRow>
    {/if}

    <SettingRow title={widgetMessage("widget.latestDocs.settings.preview")} description={widgetMessage("widget.latestDocs.settings.previewDescription")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showLatestDailyNotesFloatDoc} />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.latestDocs.settings.previewDelay")} description={widgetMessage("widget.latestDocs.settings.previewDelayDescription")}>
        <input
            type="number"
            bind:value={latestDailyNotesFloatDocShowTime}
            step="0.1"
            min="0"
            class="control-xs"
        />
    </SettingRow>
</SettingSection>
