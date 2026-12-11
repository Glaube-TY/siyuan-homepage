<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        quickNotesTitle: string;
        quickNotesSort: string;
    }

    let { quickNotesTitle = $bindable(), quickNotesSort = $bindable() }: Props = $props();
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.latestDocs.settings.title")}>
        <input
            type="text"
            bind:value={quickNotesTitle}
            placeholder={widgetMessage("widget.docs.enterAWidgetTitle")}
            class="control-full"
        />
    </SettingRow>
    <SettingRow title={widgetMessage("widget.docs.sortBy")}>
        <select bind:value={quickNotesSort} class="control-sm">
            <option value="DOC_ASC">{widgetMessage("widget.tasks.documentOrder")}</option>
            <option value="DOC_INV">{widgetMessage("widget.tasks.reverseDocumentOrder")}</option>
            <option value="UPD">{widgetMessage("widget.docs.lastUpdated")}</option>
            <option value="CRE">{widgetMessage("widget.docs.created3")}</option>
        </select>
    </SettingRow>
</SettingSection>
