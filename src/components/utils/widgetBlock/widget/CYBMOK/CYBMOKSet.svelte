<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy, onMount } from "svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import { loadCYBMOKStats, getCYBMOKStoreStatus } from "./cybmokData";
    import { subscribeSharedWidgetDataUpdated } from "../sharedLocalStorage/sharedWidgetDataEvents";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled?: boolean;
        CMKnockSound?: string;
    }

    let {
        advancedEnabled = false,
        CMKnockSound = $bindable("普通"),
    }: Props = $props();

    let totalMerit: number = $state(0);
    let maxMeritDate: any = $state({ date: widgetMessage("widget.media.message2"), count: 0 });
    let storeStatusMessage = $state("");
    let isLoadingStats = $state(false);
    let unsubscribeDataUpdated: (() => void) | null = null;

    onMount(async () => {
        await refreshStats();
        unsubscribeDataUpdated = subscribeSharedWidgetDataUpdated("cybmok", () => void refreshStats());
    });

    onDestroy(() => unsubscribeDataUpdated?.());

    async function refreshStats() {
        isLoadingStats = true;
        try {
            const status = await getCYBMOKStoreStatus();
            if (!status.ok) {
                storeStatusMessage = status.message;
                totalMerit = 0;
                maxMeritDate = { date: widgetMessage("widget.media.message2"), count: 0 };
                return;
            }
            const stats = await loadCYBMOKStats();
            totalMerit = stats.totalMerit;
            maxMeritDate = stats.maxMeritDate;
            storeStatusMessage = status.message;
        } catch {
            storeStatusMessage = widgetMessage("widget.media.theLocalDataFileIsInvalidBackUp");
        } finally {
            isLoadingStats = false;
        }
    }
</script>

{#if advancedEnabled}
    <SettingSection title={widgetMessage("widget.media.dataStorage")}>
        <SettingRow
            title={widgetMessage("widget.time.sharedOnThisDevice")}
            description={widgetMessage("widget.media.meritTotalsAreStoredLocallyAndSharedBy")}
        />
        {#if storeStatusMessage}
            <div class="db-hint">{storeStatusMessage}</div>
        {/if}
    </SettingSection>

    <SettingSection title={widgetMessage("widget.media.soundSettings")}>
        <SettingRow title={widgetMessage("widget.media.tapSound")}>
            <select bind:value={CMKnockSound} class="control-sm">
                <option value="普通">{widgetMessage("widget.media.standard")}</option>
                <option value="空洞">{widgetMessage("widget.media.hollow")}</option>
                <option value="空灵">{widgetMessage("widget.media.ethereal")}</option>
            </select>
        </SettingRow>
    </SettingSection>

    {#if isLoadingStats}
        <h3>{widgetMessage("widget.media.loadingMeritStatistics")}</h3>
    {:else if totalMerit > 0}
        <SettingSection title={widgetMessage("widget.media.meritStatistics")}>
            <div class="merit-summary">
                <div class="summary-item">
                    <span class="summary-label">{widgetMessage("widget.media.totalMerit")}</span>
                    <span class="summary-value">{totalMerit}</span>
                </div>
                <div class="summary-item">
                    <span class="summary-label">{widgetMessage("widget.media.on")}</span>
                    <span class="summary-date">{maxMeritDate.date}</span>
                    <span class="summary-label">{widgetMessage("widget.media.youEarnedTheMostMerit")}</span
                    >
                    <span class="summary-value">{maxMeritDate.count}</span>
                </div>
            </div>
        </SettingSection>
    {:else}
        <h3>{widgetMessage("widget.media.noMeritRecordedYetTapTheWoodenFish")}</h3>
    {/if}
{:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.cybMok.title")}
        subtitle={widgetMessage("widget.media.tapTheWoodenFishToRelax")}
        icon="check"
        features={[widgetMessage("widget.media.tapToEarnMerit"), widgetMessage("widget.media.takeAMomentForYourself")]}
        highlights={[widgetMessage("widget.media.woodenFish"), widgetMessage("widget.media.tap")]}
        compact
    />
{/if}

<style lang="scss">
    .db-hint {
        margin-top: 0.5rem;
        font-size: 0.82rem;
        color: var(--b3-theme-on-surface-light);
        line-height: 1.5;
    }

    .merit-summary {
        margin-top: 1rem;
        padding: 1rem;
        background: linear-gradient(135deg, #f5f5f5 0%, #e8e8e8 100%);
        border-radius: 8px;
        border-left: 4px solid #ffd700;
    }

    .summary-item {
        margin-bottom: 0.5rem;
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.5rem;

        &:last-child {
            margin-bottom: 0;
        }
    }

    .summary-label {
        color: #666;
        font-size: 0.9rem;
    }

    .summary-value {
        color: #ff6b35;
        font-weight: bold;
        font-size: 1.1rem;
        background: linear-gradient(45deg, #ffd700, #ffa500);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
    }

    .summary-date {
        color: red;
        font-weight: 600;
        padding: 0.2rem 0.5rem;
        background: rgba(74, 144, 226, 0.1);
        border-radius: 4px;
        font-size: 0.9rem;
    }
</style>
