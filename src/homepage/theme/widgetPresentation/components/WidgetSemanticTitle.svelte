<script lang="ts">
    import { onMount } from "svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import { subscribeWidgetPresentation } from "../runtime";
    import { classifyWidgetTitle, projectWidgetTitle } from "../titleCompatibility";
    import { useI18n } from "@/i18n/svelteI18n";
    import { getWidgetDisplayName } from "@/homepage/widgetDisplayNames";

    interface Props {
        widgetType: string;
        configuredTitle: string;
        semanticLabel: string;
        defaultDisplayTitle?: string;
        fallbackIcon: string;
        compact?: boolean;
        summary?: string | number;
    }

    let { widgetType, configuredTitle, semanticLabel, defaultDisplayTitle, fallbackIcon, compact = false, summary }: Props = $props();
    const i18n = useI18n();
    let element: HTMLElement;
    let resolvedIcon = $state("");
    const iconName = $derived(resolvedIcon || fallbackIcon);
    const titleSource = $derived(classifyWidgetTitle(widgetType, configuredTitle));
    const displaySemanticLabel = $derived(getWidgetDisplayName(widgetType, i18n.t) ?? semanticLabel);
    const localizedDefault = $derived(i18n.language === "zh-CN" ? defaultDisplayTitle
        : widgetType === "sql" ? i18n.t("widget.sql.resultTitle") : displaySemanticLabel);
    const displayTitle = $derived(projectWidgetTitle(widgetType, configuredTitle, localizedDefault));

    onMount(() => subscribeWidgetPresentation(element, (context) => {
        resolvedIcon = context.resolvedIcon || "";
    }));
</script>

<h3
    bind:this={element}
    class="widget-title hp-widget-title"
    class:compact
    data-widget-part="header"
    data-widget-title-source={titleSource}
    title={displayTitle}
>
    <span class="hp-widget-title__icon" data-widget-part="icon" aria-hidden="true">
        <SiyuanIcon name={iconName} size={16} />
    </span>
    <span class="hp-widget-title__legacy" data-widget-part="title">{displayTitle}</span>
    <span class="hp-widget-title__semantic" data-widget-part="title">{displaySemanticLabel}</span>
    {#if summary !== undefined && summary !== ""}
        <span class="hp-widget-title__summary" data-widget-part="meta">{summary}</span>
    {/if}
</h3>

<style>
    .hp-widget-title__icon,
    .hp-widget-title__semantic {
        display: none;
    }

    .hp-widget-title__legacy {
        display: inline;
    }

    .hp-widget-title__summary {
        display: none;
    }

    .hp-widget-title.compact .hp-widget-title__summary {
        display: inline-flex;
    }
</style>
