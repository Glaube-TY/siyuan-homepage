<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled: boolean;
        NewsType?: string;
    }

    let { advancedEnabled, NewsType = $bindable("daily-news-bulletin") }: Props = $props();
</script>

{#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.news.newsType")}>
            <select bind:value={NewsType} class="control-md">
                <option value="daily-news-bulletin">{widgetMessage("widget.news.dailyBrief")}</option>
                <option value="daily-news-bulletin-v2">{widgetMessage("widget.news.dailyBriefV2")}</option>
                <option value="daily-news-bulletin-v3">{widgetMessage("widget.news.dailyBriefV3")}</option>
                <option value="daily-news-bulletin-weather">{widgetMessage("widget.news.dailyBriefAndLocalWeather")}</option>
                <option value="daily-news-zhihu">{widgetMessage("widget.news.zhihuDaily")}</option>
            </select>
        </SettingRow>
    </SettingSection>
    <p>{widgetMessage("widget.news.ifASourceStopsWorkingReportItTo")}</p>
{:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.news.title")}
        subtitle={widgetMessage("widget.news.seeDailyHeadlinesFromSelectedSources")}
        icon="globe"
        features={[
            widgetMessage("widget.news.browseDailyHeadlines"),
            widgetMessage("widget.news.chooseFromSeveralNewsSources"),
            widgetMessage("widget.news.followCurrentEvents")
        ]}
        highlights={[widgetMessage("widget.news.headlines"), widgetMessage("widget.news.browseBySource"), widgetMessage("widget.news.updatesAutomatically")]}
    />
{/if}
