<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy, onMount } from "svelte";
    import { subscribeMobileTheme } from "@/libs/mobileThemeTokenGuard";
    import { getWidgetPresentationContext, isCompactDesktopWidgetTheme, subscribeWidgetPresentation } from "@/homepage/theme/widgetPresentation/runtime";
    import { CLASSIC_CHART_NUMERIC_FONT, classicChartPalette } from "@/homepage/theme/builtins/classic/widgets/chartPalette";
    import * as echarts from "@/utils/charts/echarts";
    import "echarts-wordcloud";
    import { buildVisualChartOption } from "@/features/visual-chart/visual-chart-option";
    import type { VisualChartConfig, VisualChartDataset } from "@/features/visual-chart/visual-chart-types";
    const i18n = useI18n();
    const { t: workspaceMessage } = i18n;

    interface Props {
        config: VisualChartConfig;
        dataset: VisualChartDataset;
        mobile?: boolean;
    }

    let { config, dataset, mobile = false }: Props = $props();
    let container = $state<HTMLDivElement | null>(null);
    let chart: echarts.ECharts | null = null;
    let observer: ResizeObserver | null = null;
    let frame = 0;

    function css(name: string, fallback: string): string {
        if (!container) return fallback;
        const value = getComputedStyle(container).getPropertyValue(name).trim();
        return echarts.color.parse(value) ? value : fallback;
    }

    function render(): void {
        if (!container || !container.isConnected || container.clientWidth === 0 || container.clientHeight === 0) return;
        chart ||= echarts.init(container, undefined, { renderer: "canvas" });
        const dark = document.documentElement.dataset.themeMode === "dark";
        const context = getWidgetPresentationContext(container);
        const classic = !mobile && context?.surface === "desktop-homepage" && isCompactDesktopWidgetTheme(context.themeId);
        const text = css("--b3-theme-on-background", classic && dark ? "#e0e0e0" : "#2f3441");
        const border = css("--b3-border-color", "#d9dde7");
        const surface = css("--b3-theme-surface", classic && dark ? "#202020" : "#ffffff");
        const palette = classic ? classicChartPalette(echarts.color.parse(surface)!, echarts.color.parse(text)!) : undefined;
        const presentation = classic && window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? { ...config, interaction: { ...config.interaction, animation: false } }
            : config;
        chart.setOption(buildVisualChartOption(dataset, presentation, {
            text,
            muted: palette?.muted ?? css("--b3-theme-on-surface", "#707786"),
            border: palette?.tooltipBorder ?? (mobile && dark ? echarts.color.lerp(0.18, [border, text]) || border : border),
            surface,
            grid: palette?.grid,
            tooltipBorder: palette?.tooltipBorder,
            numericFont: classic ? CLASSIC_CHART_NUMERIC_FONT : undefined,
        }, i18n), { notMerge: true, lazyUpdate: true });
        chart.resize();
    }

    function scheduleRender(): void {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(render);
    }

    $effect(() => {
        config;
        dataset;
        mobile;
        scheduleRender();
    });

    onMount(() => {
        scheduleRender();
        if (container && typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver(scheduleRender);
            observer.observe(container);
        }
        const unsubscribeTheme = subscribeMobileTheme(scheduleRender);
        const unsubscribePresentation = container && !mobile ? subscribeWidgetPresentation(container, scheduleRender) : undefined;
        return () => {
            unsubscribeTheme();
            unsubscribePresentation?.();
        };
    });

    onDestroy(() => {
        cancelAnimationFrame(frame);
        observer?.disconnect();
        chart?.dispose();
        chart = null;
    });
</script>

<div class="visual-chart-canvas" bind:this={container} aria-label={config.appearance.title || workspaceMessage("widget.visualChart.title")}></div>

<style>
    .visual-chart-canvas{width:100%;height:100%;min-width:0;min-height:0}
</style>
