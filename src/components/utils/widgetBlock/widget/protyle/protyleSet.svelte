<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import {
        getProtyleDisplayPreset,
        PROTYLE_CONTENT_PADDING_OPTIONS,
        PROTYLE_OUTER_PADDING_OPTIONS,
        type ProtyleContentPadding,
        type ProtyleContentWidthMode,
        type ProtyleDisplayPreset,
        type ProtyleOuterPadding,
    } from "./protyleDisplayConfig";
    const { t: widgetMessage } = useI18n();

    interface Props {
        isRandomDoc?: boolean;
        customBlockID?: string;
        displayPreset?: ProtyleDisplayPreset;
        showBreadcrumb?: boolean;
        showDocumentTitle?: boolean;
        contentWidthMode?: ProtyleContentWidthMode;
        outerPadding?: ProtyleOuterPadding;
        contentPadding?: ProtyleContentPadding;
        innerCard?: boolean;
    }

    let {
        isRandomDoc = $bindable(false),
        customBlockID = $bindable(""),
        displayPreset = $bindable<ProtyleDisplayPreset>("compact"),
        showBreadcrumb = $bindable(true),
        showDocumentTitle = $bindable(true),
        contentWidthMode = $bindable<ProtyleContentWidthMode>("full"),
        outerPadding = $bindable<ProtyleOuterPadding>(8),
        contentPadding = $bindable<ProtyleContentPadding>(12),
        innerCard = $bindable(false),
    }: Props = $props();

    function applyPreset(preset: ProtyleDisplayPreset): void {
        if (preset === "custom") {
            displayPreset = "custom";
            return;
        }
        const config = getProtyleDisplayPreset(preset);
        displayPreset = config.displayPreset;
        showBreadcrumb = config.showBreadcrumb;
        showDocumentTitle = config.showDocumentTitle;
        contentWidthMode = config.contentWidthMode;
        outerPadding = config.outerPadding;
        contentPadding = config.contentPadding;
        innerCard = config.innerCard;
    }

    function markCustom(): void {
        displayPreset = "custom";
    }
</script>

<SettingSection title={widgetMessage("widget.custom.documentSource")}>
    <SettingRow title={widgetMessage("widget.custom.randomDocument")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={isRandomDoc} />
    </SettingRow>
    {#if !isRandomDoc}
        <SettingRow title={widgetMessage("widget.custom.documentOrBlockId")}>
            <input
                type="text"
                bind:value={customBlockID}
                placeholder={widgetMessage("widget.custom.forExample202503100944041yla4zz")}
                class="control-full"
            />
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={widgetMessage("widget.custom.layout")}>
    <SettingRow title={widgetMessage("widget.custom.layoutPreset")} description={widgetMessage("widget.custom.compactReducesSpacingImmersiveAlsoHidesNavigationAnd")}>
        <select
            class="b3-select control-md"
            bind:value={displayPreset}
            onchange={(event) => applyPreset(event.currentTarget.value as ProtyleDisplayPreset)}
        >
            <option value="standard">{widgetMessage("widget.custom.standard")}</option>
            <option value="compact">{widgetMessage("widget.custom.compact")}</option>
            <option value="immersive">{widgetMessage("widget.custom.immersive")}</option>
            <option value="custom">{widgetMessage("mobile.custom")}</option>
        </select>
    </SettingRow>
    <SettingRow title={widgetMessage("widget.custom.showNavigationBar")} description={widgetMessage("widget.custom.includesBreadcrumbsLockStateAndTheMenuIf")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showBreadcrumb} onchange={markCustom} />
    </SettingRow>
    <SettingRow title={widgetMessage("widget.custom.showDocumentTitle")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showDocumentTitle} onchange={markCustom} />
    </SettingRow>
    <SettingRow title={widgetMessage("widget.custom.contentWidth")} description={widgetMessage("widget.custom.fillWidgetChangesTheWidthHereOnly")}>
        <select class="b3-select control-md" bind:value={contentWidthMode} onchange={markCustom}>
            <option value="system">{widgetMessage("widget.custom.followSiyuan")}</option>
            <option value="full">{widgetMessage("widget.custom.fillWidget")}</option>
        </select>
    </SettingRow>
    <SettingRow title={widgetMessage("widget.custom.widgetMargin")}>
        <select class="b3-select control-sm" bind:value={outerPadding} onchange={markCustom}>
            {#each PROTYLE_OUTER_PADDING_OPTIONS as padding}
                <option value={padding}>{padding}px</option>
            {/each}
        </select>
    </SettingRow>
    <SettingRow title={widgetMessage("widget.custom.contentPadding")}>
        <select class="b3-select control-sm" bind:value={contentPadding} onchange={markCustom}>
            {#each PROTYLE_CONTENT_PADDING_OPTIONS as padding}
                <option value={padding}>{padding === "system" ? widgetMessage("widget.custom.followSiyuan") : `${padding}px`}</option>
            {/each}
        </select>
    </SettingRow>
    <SettingRow title={widgetMessage("widget.custom.innerCard")} description={widgetMessage("widget.custom.turnOffToBlendTheEditorIntoThe")}>
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={innerCard} onchange={markCustom} />
    </SettingRow>
</SettingSection>
