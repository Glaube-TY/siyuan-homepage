<script lang="ts">
    import DocIconPickerRow from "../../shared/DocIconPickerRow.svelte";
    import NotebookMultiSelectRow from "../../shared/NotebookMultiSelectRow.svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import { RECENT_DOCS_SORT_OPTIONS, type RecentDocsSortBy } from "@/components/tools/siyuanComponentDataApi";
    import { useI18n } from "@/i18n/svelteI18n";

    interface Props {
        notebooks?: any[];
        // 最近文档配置
        docLimit?: number;
        selectedNotebookIds?: any[];
        docNotebookId?: string;
        latestDocsSortBy?: RecentDocsSortBy;
        latestDocsTitle?: string;
        latestDocsPrefix?: string;
        useBuiltinDocIcon?: boolean;
        showLatestDocDetails?: boolean;
        showLatestDocFloatDoc?: boolean;
        latestDocsFloatDocShowTime?: number;
    }

    let {
        notebooks = [],
        docLimit = $bindable(5),
        selectedNotebookIds = $bindable([]),
        docNotebookId = $bindable(""),
        latestDocsSortBy = $bindable("updated"),
        latestDocsTitle = $bindable("最近文档"),
        latestDocsPrefix = $bindable(""),
        useBuiltinDocIcon = $bindable(false),
        showLatestDocDetails = $bindable(true),
        showLatestDocFloatDoc = $bindable(true),
        latestDocsFloatDocShowTime = $bindable(0.1)
    }: Props = $props();
    const { t } = useI18n();
    const limitOptions = [3, 5, 10, 15, 20];
</script>

<SettingSection>
    <SettingRow title={t("widget.latestDocs.settings.title")}>
        <input
            type="text"
            bind:value={latestDocsTitle}
            placeholder={t("widget.latestDocs.title")}
            aria-label={t("widget.latestDocs.settings.title")}
            class="control-full"
        />
    </SettingRow>

    <DocIconPickerRow
        title={t("widget.latestDocs.settings.icon")}
        description={t("widget.latestDocs.settings.iconDescription")}
        bind:value={latestDocsPrefix}
        fallback="📄"
        buttonTitle={t("widget.latestDocs.settings.pickIcon")}
    />

    <SettingRow title={t("widget.latestDocs.settings.builtinIcon")} description={t("widget.latestDocs.settings.builtinIconDescription")}>
        <input type="checkbox" class="b3-switch fn__flex-center" aria-label={t("widget.latestDocs.settings.builtinIcon")} bind:checked={useBuiltinDocIcon} />
    </SettingRow>

    <SettingRow title={t("widget.latestDocs.settings.limit")}>
        <select bind:value={docLimit} class="control-sm" aria-label={t("widget.latestDocs.settings.limit")}>
            {#each limitOptions as option}
                <option value={option}>{t("widget.latestDocs.settings.count", { count: option })}</option>
            {/each}
        </select>
    </SettingRow>

    <SettingRow title={t("widget.latestDocs.settings.sort")} description={t("widget.latestDocs.settings.sortDescription")}>
        <select bind:value={latestDocsSortBy} class="control-sm" aria-label={t("widget.latestDocs.settings.sort")}>
            {#each RECENT_DOCS_SORT_OPTIONS as option}
                <option value={option.value}>{t(`widget.latestDocs.sort.${option.value}`)}</option>
            {/each}
        </select>
    </SettingRow>

    <SettingRow title={t("widget.latestDocs.settings.details")} description={t("widget.latestDocs.settings.detailsDescription")}>
        <input type="checkbox" class="b3-switch fn__flex-center" aria-label={t("widget.latestDocs.settings.details")} bind:checked={showLatestDocDetails} />
    </SettingRow>

    <NotebookMultiSelectRow
        title={t("widget.latestDocs.settings.notebooks")}
        notebooks={notebooks}
        bind:selected={selectedNotebookIds}
        initialNotebookIds={docNotebookId}
        placeholder={t("widget.latestDocs.settings.notebooksPlaceholder")}
        loadingText={t("common.loading")}
    />

    <SettingRow title={t("widget.latestDocs.settings.preview")} description={t("widget.latestDocs.settings.previewDescription")}>
        <input type="checkbox" class="b3-switch fn__flex-center" aria-label={t("widget.latestDocs.settings.preview")} bind:checked={showLatestDocFloatDoc} />
    </SettingRow>

    <SettingRow title={t("widget.latestDocs.settings.previewDelay")} description={t("widget.latestDocs.settings.previewDelayDescription")}>
        <input
            type="number"
            aria-label={t("widget.latestDocs.settings.previewDelay")}
            bind:value={latestDocsFloatDocShowTime}
            step="0.1"
            min="0"
            class="control-xs"
        />
    </SettingRow>
</SettingSection>
