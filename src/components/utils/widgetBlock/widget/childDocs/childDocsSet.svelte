<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import DocIconPickerRow from "../../shared/DocIconPickerRow.svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        childDocsTitle?: string;
        childDocsPrefix?: string;
        useBuiltinDocIcon?: boolean;
        showChildDocsDetails?: boolean;
        childDocsParentId?: string;
        childDocsSortOrder?: string;
        showChildDocsFloatDoc?: boolean;
        childDocsFloatDocShowTime?: number;
    }

    let {
        childDocsTitle = $bindable("📄子文档"),
        childDocsPrefix = $bindable("📄"),
        useBuiltinDocIcon = $bindable(false),
        showChildDocsDetails = $bindable(true),
        childDocsParentId = $bindable(""),
        childDocsSortOrder = $bindable("updated"),
        showChildDocsFloatDoc = $bindable(true),
        childDocsFloatDocShowTime = $bindable(0.1)
    }: Props = $props();
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.latestDocs.settings.title")}>
        <input
            type="text"
            bind:value={childDocsTitle}
            placeholder={widgetMessage("widget.docs.enterAWidgetTitle")}
            class="control-full"
        />
    </SettingRow>

    <DocIconPickerRow
        title={widgetMessage("widget.latestDocs.settings.icon")}
        description={widgetMessage("widget.latestDocs.settings.iconDescription")}
        bind:value={childDocsPrefix}
        fallback="📄"
        buttonTitle={widgetMessage("widget.docs.chooseEmoji")}
    />

    <SettingRow title={widgetMessage("widget.latestDocs.settings.builtinIcon")} description={widgetMessage("widget.latestDocs.settings.builtinIconDescription")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={useBuiltinDocIcon} />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.docs.sortBy")}>
        <select bind:value={childDocsSortOrder} class="control-sm">
            <option value="updated">{widgetMessage("widget.docs.lastUpdated")}</option>
            <option value="created">{widgetMessage("widget.docs.created3")}</option>
        </select>
    </SettingRow>

    <SettingRow title={widgetMessage("widget.docs.showDetails")} description={widgetMessage("widget.latestDocs.settings.detailsDescription")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showChildDocsDetails} />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.docs.parentDocumentId")} description={widgetMessage("widget.docs.chooseTheParentDocumentWhoseChildDocumentsYou")}>
        <input
            type="text"
            bind:value={childDocsParentId}
            placeholder={widgetMessage("widget.docs.enterTheParentDocumentId")}
            class="control-full"
        />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.latestDocs.settings.preview")} description={widgetMessage("widget.latestDocs.settings.previewDescription")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showChildDocsFloatDoc} />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.latestDocs.settings.previewDelay")} description={widgetMessage("widget.latestDocs.settings.previewDelayDescription")}>
        <input
            type="number"
            bind:value={childDocsFloatDocShowTime}
            step="0.1"
            min="0"
            class="control-xs"
        />
    </SettingRow>
</SettingSection>
