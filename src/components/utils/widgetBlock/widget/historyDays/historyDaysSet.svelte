<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled: boolean;
        historyDaysType: string;
    }

    let { advancedEnabled, historyDaysType = $bindable() }: Props = $props();
</script>

{#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.news.displayType")}>
            <select bind:value={historyDaysType} class="control-sm">
                <option value="list">{widgetMessage("widget.docs.list")}</option>
                <option value="img">{widgetMessage("settings.image")}</option>
            </select>
        </SettingRow>
    </SettingSection>
    <p>{widgetMessage("widget.news.ifTheSourceStopsWorkingReportItTo")}</p>
{:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.historyDays.title")}
        subtitle={widgetMessage("widget.news.reviewHistoricalEventsFromThisDay")}
        icon="history"
        features={[
            widgetMessage("widget.news.reviewHistoricalEventsDaily"),
            widgetMessage("widget.news.exploreNotableEvents"),
            widgetMessage("widget.news.forReadersInterestedInHistory2")
        ]}
        highlights={[widgetMessage("widget.news.historicalEvents"), widgetMessage("widget.media.updatesDaily"), widgetMessage("widget.news.historicalEvents2")]}
    />
{/if}
