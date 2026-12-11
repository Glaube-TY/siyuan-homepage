<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: workspaceMessage } = useI18n();

    let {
        advancedEnabled,
        accountingTitle = $bindable("记账"),
        accountingHomeRecentLimit = $bindable(5),
        accountingShowBudget = $bindable(true),
        accountingShowRecentRecords = $bindable(true),
    } = $props();
</script>

{#if advancedEnabled}
    <SettingSection title={workspaceMessage("widget.accounting.title")}>
        <p class="set-hint">
            {workspaceMessage("workspaces.money.transactionsAssetsCategoriesAndBudgetsRemainIn")}
        </p>

        <SettingRow title={workspaceMessage("widget.latestDocs.settings.title")}>
            <input type="text" bind:value={accountingTitle} class="control-full" />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.money.transactionsShownOnTheHomepage")}>
            <input type="number" min="1" max="30" bind:value={accountingHomeRecentLimit} class="control-xs" />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.money.showBudget")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={accountingShowBudget} />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.money.showRecentTransactions")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={accountingShowRecentRecords} />
        </SettingRow>
    </SettingSection>
{:else}
    <AdvancedFeatureLock
        title={workspaceMessage("widget.accounting.title")}
        subtitle={workspaceMessage("workspaces.money.trackIncomeSpendingBudgetsAndCategoryTrends")}
        icon="database"
        features={[
            workspaceMessage("workspaces.money.addEditAndArchiveTransactions"),
            workspaceMessage("workspaces.money.monthlyIncomeSpendingBalanceAndBudgetProgress"),
            workspaceMessage("workspaces.money.echartsTrendsAndSpendingByCategory")
        ]}
        highlights={[workspaceMessage("workspaces.money.personalLedger"), workspaceMessage("workspaces.money.budgetProgress"), workspaceMessage("workspaces.money.financialAnalysis")]}
    />
{/if}

<style lang="scss">
    .set-hint {
        margin: 0 0 0.5rem;
        font-size: 0.76rem;
        color: var(--b3-theme-on-surface-light);
        font-style: italic;
        line-height: 1.5;
        padding: 0.5rem;
        border-radius: 6px;
        background: color-mix(in srgb, var(--b3-theme-primary) 6%, transparent);
    }
</style>
