<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        sqlTitle: string;
        sqlInput: string;
        columnOrder: string;
        hiddenFields: string;
    }

    let {
        sqlTitle = $bindable(),
        sqlInput = $bindable(),
        columnOrder = $bindable(),
        hiddenFields = $bindable()
    }: Props = $props();
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.latestDocs.settings.title")}>
        <input
            type="text"
            bind:value={sqlTitle}
            placeholder={widgetMessage("widget.docs.enterAWidgetTitle")}
            class="control-full"
        />
    </SettingRow>
</SettingSection>

<SettingSection>
    <SettingRow title={widgetMessage("widget.viz.sqlStatement")} description={widgetMessage("widget.viz.enterTheSqlQueryToRun")}>
        <textarea
            bind:value={sqlInput}
            placeholder={widgetMessage("widget.viz.enterASqlStatement")}
        ></textarea>
    </SettingRow>
</SettingSection>

<SettingSection>
    <SettingRow title={widgetMessage("widget.viz.columnOrder")} description={widgetMessage("widget.viz.enterCommaSeparatedColumnNamesForExampleId")}>
        <input
            type="text"
            placeholder={widgetMessage("widget.viz.forExampleIdAlias")}
            bind:value={columnOrder}
            class="control-full"
        />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.viz.hiddenFields")} description={widgetMessage("widget.viz.enterCommaSeparatedFieldNamesForExampleAlias")}>
        <input
            type="text"
            placeholder={widgetMessage("widget.viz.forExampleAliasPath")}
            bind:value={hiddenFields}
            class="control-full"
        />
    </SettingRow>
</SettingSection>

<style lang="scss">
    textarea {
        width: 100%;
        min-height: 120px;
        padding: 0.5rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 4px;
        background: var(--b3-theme-background);
        font-family: inherit;
        resize: vertical;
    }
</style>
