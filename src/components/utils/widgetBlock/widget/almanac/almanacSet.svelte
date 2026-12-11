<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled: boolean;
        almanacStyle?: string;
    }

    let { advancedEnabled, almanacStyle = $bindable("") }: Props = $props();
</script>

{#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.media.almanacStyle")}>
            <select bind:value={almanacStyle} class="control-sm">
                <option value="classic">{widgetMessage("theme.classic.name")}</option>
                <option value="tradition1">{widgetMessage("widget.media.traditional1")}</option>
            </select>
        </SettingRow>
    </SettingSection>
{:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.almanac.title")}
        subtitle={widgetMessage("widget.media.showActivitiesFavoredOrAvoidedByTheTraditional")}
        icon="calendar"
        features={[
            widgetMessage("widget.media.seeTheTraditionalDailyAlmanac"),
            widgetMessage("widget.media.traditionalAndModernDisplays"),
            widgetMessage("widget.media.forReadersInterestedInTheTraditionalCalendar")
        ]}
        highlights={[widgetMessage("widget.media.almanacActivities"), widgetMessage("widget.media.traditionalStyle"), widgetMessage("widget.media.updatesDaily")]}
    />
{/if}
