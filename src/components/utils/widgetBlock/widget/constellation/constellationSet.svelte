<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import {
        CONSTELLATION_OPTIONS,
        CONSTELLATION_STYLE_OPTIONS,
        type ConstellationStyle,
        type ConstellationValue,
    } from "./constellationShared";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled?: boolean;
        selectedConstellation?: ConstellationValue;
        constellationStyle?: ConstellationStyle;
    }

    let {
        advancedEnabled = false,
        selectedConstellation = $bindable("capricorn"),
        constellationStyle = $bindable("classic"),
    }: Props = $props();
</script>

{#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.news.chooseZodiacSign")}>
            <select bind:value={selectedConstellation} class="control-sm">
                {#each CONSTELLATION_OPTIONS as constellation}
                    <option value={constellation.value}>{widgetMessage(constellation.labelKey)}</option>
                {/each}
            </select>
        </SettingRow>
        <SettingRow title={widgetMessage("widget.news.displayStyle")}>
            <select bind:value={constellationStyle} class="control-sm">
                {#each CONSTELLATION_STYLE_OPTIONS as style}
                    <option value={style.value}>{widgetMessage(style.labelKey)}</option>
                {/each}
            </select>
        </SettingRow>
    </SettingSection>
    <p>{widgetMessage("widget.news.ifASourceStopsWorkingReportItTo")}</p>
{:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.constellation.title")}
        subtitle={widgetMessage("widget.news.showTodaySHoroscope")}
        icon="star"
        features={[
            widgetMessage("widget.news.dailyHoroscope"),
            widgetMessage("widget.news.outlookByCategory"),
            widgetMessage("widget.news.forReadersInterestedInAstrology")
        ]}
        highlights={[widgetMessage("widget.constellation.title"), widgetMessage("widget.news.categoryScores"), widgetMessage("widget.media.updatesDaily")]}
    />
{/if}
