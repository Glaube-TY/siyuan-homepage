<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import PremiumSelect, { type PremiumSelectOption } from "@/components/utils/shared/PremiumSelect.svelte";
    import { isPremiumHeatmapCountType } from "@/features/entitlement/homepage-premium-features";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled?: boolean;
        // 热力图配置变量
        heatmapTitle?: string;
        pastMonthCount?: number;
        showLabel?: boolean;
        selectedColorPreset?: "github" | "blue" | "custom";
        customColor?: string;
        heatmapCountType?: string;
    }

    let {
        advancedEnabled = false,
        heatmapTitle = $bindable("创作热力图"),
        pastMonthCount = $bindable(6),
        showLabel = $bindable(true),
        selectedColorPreset = $bindable("github"),
        customColor = $bindable("#1ea769"),
        heatmapCountType = $bindable("block")
    }: Props = $props();

    const HEATMAP_COUNT_OPTIONS: readonly Pick<PremiumSelectOption, "value" | "label">[] = [
        { value: "block", label: widgetMessage("widget.viz.contentBlocks") },
        { value: "words", label: widgetMessage("widget.viz.wordCount") },
        { value: "documentCreated", label: widgetMessage("widget.viz.documentsCreated2") },
        { value: "documentUpdated", label: widgetMessage("widget.viz.documentsUpdated2") },
    ];

    function getHeatmapCountOptions(): PremiumSelectOption[] {
        return HEATMAP_COUNT_OPTIONS.map((option) => {
            const requiresAdvanced = isPremiumHeatmapCountType(option.value);
            return requiresAdvanced
                ? { ...option, requiresAdvanced: true, disabled: !advancedEnabled }
                : option;
        });
    }
</script>

<SettingSection title={widgetMessage("widget.viz.generalSettings")}>
    <SettingRow title={widgetMessage("widget.viz.heatmapTitle")}>
        <input type="text" bind:value={heatmapTitle} class="control-full" />
    </SettingRow>
    <SettingRow title={widgetMessage("widget.viz.dateRange")}>
        <select bind:value={pastMonthCount} class="control-sm">
            {#each [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as month}
                <option value={month}>{widgetMessage("widget.viz.past")} {month} {widgetMessage("widget.viz.months")}</option>
            {/each}
        </select>
    </SettingRow>
    <SettingRow title={widgetMessage("widget.viz.showLabels")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showLabel} />
    </SettingRow>
</SettingSection>

<SettingSection title={widgetMessage("widget.viz.colors")}>
    <SettingRow title={widgetMessage("widget.viz.cellColor")}>
        <select bind:value={selectedColorPreset} class="control-sm">
            <option value="github">{widgetMessage("widget.viz.githubGreen")}</option>
            <option value="blue">{widgetMessage("widget.viz.blue")}</option>
            <option value="custom">{widgetMessage("mobile.customColor")}</option>
        </select>
    </SettingRow>
    {#if selectedColorPreset === "custom"}
        <SettingRow title={widgetMessage("mobile.customColor")}>
            <input type="color" bind:value={customColor} />
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={widgetMessage("widget.viz.statisticsSettings")}>
    <SettingRow title={widgetMessage("widget.viz.metric")}>
        <PremiumSelect
            bind:value={heatmapCountType}
            options={getHeatmapCountOptions()}
            ariaLabel={widgetMessage("widget.viz.chooseTheHeatmapMetric")}
            size="sm"
        />
    </SettingRow>
    {#if heatmapCountType === "words"}
        {#if advancedEnabled}
        <div class="help-block">
            <p>{widgetMessage("widget.viz.countsTextInParagraphsHeadingsListsCodeFormulas")}</p>
        </div>
        {:else}
        <AdvancedFeatureLock
            title={widgetMessage("widget.viz.wordCountHeatmap")}
            subtitle={widgetMessage("widget.viz.showWritingActivityByWordCount")}
            icon="edit"
            features={[
                widgetMessage("widget.viz.showDailyWritingActivityByWordCount"),
                widgetMessage("widget.viz.chooseFromSeveralColorPresets"),
                widgetMessage("widget.viz.trackHowMuchYouWrite")
            ]}
            highlights={[widgetMessage("widget.viz.wordCount2"), widgetMessage("widget.viz.writingActivity"), widgetMessage("mobile.catalog.group.visualization")]}
        />
        {/if}
    {:else if heatmapCountType === "documentCreated"}
        {#if advancedEnabled}
            <div class="help-block">
                <p>{widgetMessage("widget.viz.countDocumentsCreatedPerDay")}</p>
            </div>
        {:else}
            <AdvancedFeatureLock
                title={widgetMessage("widget.viz.documentCreationHeatmap")}
                subtitle={widgetMessage("widget.viz.showDailyDocumentCreationActivity")}
                icon="filePlus"
                features={[
                    widgetMessage("widget.viz.countDocumentsCreatedEachDay"),
                    widgetMessage("widget.viz.useTheLocalIndexForLongerHistory"),
                    widgetMessage("widget.viz.showUpToTwelveMonthsOfActivity")
                ]}
                highlights={[widgetMessage("widget.viz.documentCreation"), widgetMessage("widget.viz.longTermStatistics"), widgetMessage("widget.viz.activityTracking")]}
            />
        {/if}
    {:else if heatmapCountType === "documentUpdated"}
        {#if advancedEnabled}
            <div class="help-block">
                <p>{widgetMessage("widget.viz.countEachDocumentOnceOnDaysWhenAny")}</p>
            </div>
        {:else}
            <AdvancedFeatureLock
                title={widgetMessage("widget.viz.documentUpdateHeatmap")}
                subtitle={widgetMessage("widget.viz.showDailyDocumentUpdateActivity")}
                icon="refresh"
                features={[
                    widgetMessage("widget.viz.countEachDocumentOncePerDay"),
                    widgetMessage("widget.viz.keepObservedUpdateDatesInTheIncrementalIndex"),
                    widgetMessage("widget.viz.showUpToTwelveMonthsOfActivity")
                ]}
                highlights={[widgetMessage("widget.viz.documentUpdates"), widgetMessage("widget.viz.incrementalIndex"), widgetMessage("widget.viz.activityTracking")]}
            />
        {/if}
    {/if}
</SettingSection>

<style lang="scss">
    .help-block {
        padding: 0.75rem;
        background: var(--b3-theme-surface);
        border-radius: 4px;
        font-size: 12px;
        color: var(--b3-theme-on-surface-light);
        line-height: 1.5;
        margin-top: 0.5rem;

        p {
            margin: 0 0 0.25rem 0;

            &:last-child {
                margin-bottom: 0;
            }
        }
    }
</style>
