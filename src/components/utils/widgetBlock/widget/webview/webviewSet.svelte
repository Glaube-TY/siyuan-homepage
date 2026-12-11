<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        customWebUrl?: string;
    }

    let { customWebUrl = $bindable("") }: Props = $props();
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.custom.webAddress")} description={widgetMessage("widget.custom.enterTheAddressToDisplay")}>
        <input
            type="text"
            bind:value={customWebUrl}
            placeholder="https://example.com"
            class="control-full"
        />
    </SettingRow>
</SettingSection>
