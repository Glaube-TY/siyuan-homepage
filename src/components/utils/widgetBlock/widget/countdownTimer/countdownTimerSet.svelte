<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled?: boolean;
        countdownTimerStyle?: string;
    }

    let { advancedEnabled = false, countdownTimerStyle = $bindable("default") }: Props = $props();
</script>

{#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.timerStyle")}>
            <select bind:value={countdownTimerStyle} class="control-sm">
                <option value="default">{widgetMessage("settings.default")}</option>
                <option value="ring1">{widgetMessage("widget.time.ring1")}</option>
            </select>
        </SettingRow>
    </SettingSection>
{:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.countdownTimer.title")}
        subtitle={widgetMessage("widget.time.countDownToAnImportantTimeInOne")}
        icon="time"
        features={[
            widgetMessage("widget.time.countdownToASetTime"),
            widgetMessage("widget.time.chooseADisplayStyle"),
            widgetMessage("widget.time.trackExamsDeadlinesAndAnniversaries")
        ]}
        highlights={[widgetMessage("widget.countdownTimer.title"), widgetMessage("widget.time.multipleStyles"), widgetMessage("widget.countdown.title")]}
    />
{/if}
