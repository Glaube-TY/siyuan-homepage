<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: workspaceMessage } = useI18n();

    let {
        advancedEnabled,
        fixedAssetsTitle = $bindable("固定资产"),
        fixedAssetsListLimit = $bindable(6),
        fixedAssetsSortBy = $bindable("updated"),
        fixedAssetsShowHourly = $bindable(true),
        fixedAssetsShowMonthly = $bindable(true),
        fixedAssetsShowWeekly = $bindable(false),
        fixedAssetsShowQuarterly = $bindable(false),
        fixedAssetsShowYearly = $bindable(false),
        fixedAssetsItemCostPeriod = $bindable("day"),
    } = $props();
</script>

{#if advancedEnabled}
    <SettingSection title={workspaceMessage("widget.fixedAssets.title")}>
        <SettingRow title={workspaceMessage("widget.latestDocs.settings.title")}>
            <input
                type="text"
                bind:value={fixedAssetsTitle}
                class="control-full"
            />
        </SettingRow>

        <SettingRow
            title={workspaceMessage("widget.time.sharedOnThisDevice")}
            description={workspaceMessage("workspaces.money.thePluginStoresFixedAssetsLocallyAnd")}
        />

        <SettingRow title={workspaceMessage("workspaces.money.itemsToShow")} description={workspaceMessage("workspaces.money.maximumAssetsShownInTheHomepageWidget")}>
            <input
                type="number"
                min="1"
                max="50"
                bind:value={fixedAssetsListLimit}
                class="control-xs"
            />
        </SettingRow>

        <SettingRow title={workspaceMessage("widget.docs.sortBy")}>
            <select bind:value={fixedAssetsSortBy} class="control-md">
                <option value="updated">{workspaceMessage("workspaces.review.recentlyUpdated")}</option>
                <option value="dailyCost">{workspaceMessage("workspaces.money.highestDailyCost")}</option>
                <option value="totalCost">{workspaceMessage("workspaces.money.highestTotalCost")}</option>
                <option value="days">{workspaceMessage("workspaces.money.mostDaysInUse")}</option>
                <option value="name">{workspaceMessage("workspaces.habits.name")}</option>
            </select>
        </SettingRow>
    </SettingSection>

    <SettingSection title={workspaceMessage("workspaces.money.costBreakdown")}>
        <SettingRow title={workspaceMessage("workspaces.money.showHourlyCost")}>
            <input
                type="checkbox"
                class="b3-switch fn__flex-center"
                bind:checked={fixedAssetsShowHourly}
            />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.money.showWeeklyCost")}>
            <input
                type="checkbox"
                class="b3-switch fn__flex-center"
                bind:checked={fixedAssetsShowWeekly}
            />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.money.showMonthlyCost")}>
            <input
                type="checkbox"
                class="b3-switch fn__flex-center"
                bind:checked={fixedAssetsShowMonthly}
            />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.money.showQuarterlyCost")}>
            <input
                type="checkbox"
                class="b3-switch fn__flex-center"
                bind:checked={fixedAssetsShowQuarterly}
            />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.money.showYearlyCost")}>
            <input
                type="checkbox"
                class="b3-switch fn__flex-center"
                bind:checked={fixedAssetsShowYearly}
            />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.money.costPeriodOnTheAssetCard")}>
            <select bind:value={fixedAssetsItemCostPeriod} class="control-md">
                <option value="hour">{workspaceMessage("workspaces.money.hourlyCost")}</option>
                <option value="day">{workspaceMessage("workspaces.money.dailyCost")}</option>
                <option value="week">{workspaceMessage("workspaces.money.weeklyCost")}</option>
                <option value="month">{workspaceMessage("workspaces.money.monthlyCost")}</option>
                <option value="quarter">{workspaceMessage("workspaces.money.quarterlyCost")}</option>
                <option value="year">{workspaceMessage("workspaces.money.yearlyCost")}</option>
            </select>
        </SettingRow>
    </SettingSection>
{:else}
    <AdvancedFeatureLock
        title={workspaceMessage("widget.fixedAssets.title")}
        subtitle={workspaceMessage("workspaces.money.trackAssetsAndCalculateCostOverTime")}
        icon="database"
        features={[
            workspaceMessage("workspaces.money.trackAndManageFixedAssets"),
            workspaceMessage("workspaces.money.costOverTimeDayWeekMonthYear"),
            workspaceMessage("workspaces.money.assetTrackingAndFinancialAnalysis")
        ]}
        highlights={[workspaceMessage("workspaces.money.assetTracking"), workspaceMessage("workspaces.money.costCalculation"), workspaceMessage("workspaces.money.financialAnalysis")]}
    />
{/if}
