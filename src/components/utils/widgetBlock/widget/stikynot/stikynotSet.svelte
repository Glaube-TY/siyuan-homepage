<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import { STIKYNOT_STYLE_PRESETS } from "./stikynotPresets";
    const { t: widgetMessage } = useI18n();

    let { advancedEnabled, stikynotStyle = $bindable() } = $props();
</script>

{#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.tasks.stickyNoteStyle")}>
            <select bind:value={stikynotStyle} class="control-sm">
                {#each STIKYNOT_STYLE_PRESETS as preset}
                    <option value={preset.value}>{preset.label}</option>
                {/each}
            </select>
        </SettingRow>
    </SettingSection>
{:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.stikynot.title")}
        subtitle={widgetMessage("widget.tasks.jotDownIdeasAndRemindersUsingRichText")}
        icon="edit"
        features={[
            widgetMessage("widget.tasks.jotDownIdeasAndReminders"),
            widgetMessage("widget.tasks.richTextEditing"),
            widgetMessage("widget.tasks.notesAndToDos")
        ]}
        highlights={[widgetMessage("widget.tasks.quickCapture"), widgetMessage("widget.tasks.richText"), widgetMessage("widget.tasks.memo")]}
    />
{/if}
