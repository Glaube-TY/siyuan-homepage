<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import DocIconPickerRow from "../../shared/DocIconPickerRow.svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        conditionDocsTitle?: string;
        conditionDocsPrefix?: string;
        useBuiltinDocIcon?: boolean;
        showConditionDocsDetails?: boolean;
        conditionDocsCondition?: string;
        conditionDocsKeyPosition?: string;
        conditionDocsKeyWord?: string;
        conditionDocsSortOrder?: string;
        showConditionDocsFloatDoc?: boolean;
        conditionDocsFloatDocShowTime?: number;
        conditionDocsTag?: string;
    }

    let {
        conditionDocsTitle = $bindable("📄子文档"),
        conditionDocsPrefix = $bindable("📄"),
        useBuiltinDocIcon = $bindable(false),
        showConditionDocsDetails = $bindable(true),
        conditionDocsCondition = $bindable("keyword"),
        conditionDocsKeyPosition = $bindable("anywhere"),
        conditionDocsKeyWord = $bindable(""),
        conditionDocsSortOrder = $bindable("updated"),
        showConditionDocsFloatDoc = $bindable(true),
        conditionDocsFloatDocShowTime = $bindable(0.1),
        conditionDocsTag = $bindable("")
    }: Props = $props();
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.latestDocs.settings.title")}>
        <input
            type="text"
            bind:value={conditionDocsTitle}
            placeholder={widgetMessage("widget.docs.enterAWidgetTitle")}
            class="control-full"
        />
    </SettingRow>

    <DocIconPickerRow
        title={widgetMessage("widget.latestDocs.settings.icon")}
        description={widgetMessage("widget.latestDocs.settings.iconDescription")}
        bind:value={conditionDocsPrefix}
        fallback="📄"
        buttonTitle={widgetMessage("widget.docs.chooseEmoji")}
    />

    <SettingRow title={widgetMessage("widget.latestDocs.settings.builtinIcon")} description={widgetMessage("widget.latestDocs.settings.builtinIconDescription")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={useBuiltinDocIcon} />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.docs.sortBy")}>
        <select bind:value={conditionDocsSortOrder} class="control-sm">
            <option value="updated">{widgetMessage("widget.docs.lastUpdated")}</option>
            <option value="created">{widgetMessage("widget.docs.created3")}</option>
        </select>
    </SettingRow>

    <SettingRow title={widgetMessage("widget.docs.showDetails")} description={widgetMessage("widget.latestDocs.settings.detailsDescription")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showConditionDocsDetails} />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.docs.filters")}>
        <select bind:value={conditionDocsCondition} class="control-sm">
            <option value="keyword">{widgetMessage("widget.docs.keyword")}</option>
            <option value="tag">{widgetMessage("widget.docs.tag")}</option>
        </select>
    </SettingRow>

    {#if conditionDocsCondition === "keyword"}
        <SettingRow title={widgetMessage("widget.docs.matchKeywordIn")}>
            <select bind:value={conditionDocsKeyPosition} class="control-md">
                <option value="anywhere">{widgetMessage("widget.docs.anywhere")}</option>
                <option value="DocTitle">{widgetMessage("widget.docs.documentTitle")}</option>
                <option value="body">{widgetMessage("widget.docs.body")}</option>
                <option value="bodyTitle">{widgetMessage("widget.docs.heading")}</option>
                <option value="paragraph">{widgetMessage("widget.docs.paragraph")}</option>
                <option value="list">{widgetMessage("widget.docs.list")}</option>
                <option value="table">{widgetMessage("widget.docs.table")}</option>
                <option value="code">{widgetMessage("widget.docs.code")}</option>
                <option value="quote">{widgetMessage("widget.docs.quote")}</option>
                <option value="formula">{widgetMessage("widget.docs.equation")}</option>
            </select>
        </SettingRow>

        <SettingRow title={widgetMessage("widget.docs.keyword")} description={widgetMessage("widget.docs.filterDocumentsByThisKeyword")}>
            <input
                type="text"
                bind:value={conditionDocsKeyWord}
                placeholder={widgetMessage("widget.docs.enterAKeyword")}
                class="control-full"
            />
        </SettingRow>
    {:else if conditionDocsCondition === "tag"}
        <SettingRow title={widgetMessage("widget.docs.tag")} description={widgetMessage("widget.docs.filterDocumentsByThisTag")}>
            <input
                type="text"
                bind:value={conditionDocsTag}
                placeholder={widgetMessage("widget.docs.enterATag")}
                class="control-full"
            />
        </SettingRow>
    {/if}

    <SettingRow title={widgetMessage("widget.latestDocs.settings.preview")} description={widgetMessage("widget.latestDocs.settings.previewDescription")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showConditionDocsFloatDoc} />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.latestDocs.settings.previewDelay")} description={widgetMessage("widget.latestDocs.settings.previewDelayDescription")}>
        <input
            type="number"
            bind:value={conditionDocsFloatDocShowTime}
            step="0.1"
            min="0"
            class="control-xs"
        />
    </SettingRow>
</SettingSection>
