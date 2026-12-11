<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount, onDestroy, tick } from "svelte";
    import { subscribeMobileTheme } from "@/libs/mobileThemeTokenGuard";
    import { isCompactDesktopWidgetTheme } from "@/homepage/theme/widgetPresentation/runtime";
    import { getWidgetPresentationContext, subscribeWidgetPresentation } from "@/homepage/theme/widgetPresentation/runtime";
    import { CLASSIC_CHART_NUMERIC_FONT, classicChartPalette } from "@/homepage/theme/builtins/classic/widgets/chartPalette";
    import * as echarts from "@/utils/charts/echarts";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import LocalIndexEmptyState from "../common/LocalIndexEmptyState.svelte";
    import { isPremiumHeatmapCountType } from "@/features/entitlement/homepage-premium-features";
    import {
        getRecentHeatmapCountsResult,
        refreshHeatmapIndexFromRecentDocuments,
        type ComponentCountsResult,
        type HeatmapCountType,
    } from "@/components/tools/siyuanComponentDataApi";
    import type { WidgetRuntimeContext } from "../../widgetMountRegistry";
    import {
        buildHeatmapCalendarData,
        formatHeatmapCalendarValue,
        getHeatmapRangeByMonthCount,
    } from "./heatmapDate";
    const { t: widgetMessage, date: localizedDate } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
        runtimeContext?: WidgetRuntimeContext;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage", runtimeContext = {} }: Props = $props();
    const parsedContent = $derived(JSON.parse(contentTypeJson));

    const heatmapTitle = $derived(parsedContent?.data?.heatmapTitle || "");
    const pastMonthCount = $derived(parsedContent?.data?.pastMonthCount || 6);
    const showLabel = $derived(parsedContent?.data?.showLabel ?? true);
    const colorPreset = $derived(parsedContent?.data?.selectedColorPreset || "github");
    const customColor = $derived(parsedContent?.data?.customColor || "#1ea769");
    const heatmapCountType = $derived(parsedContent?.data?.heatmapCountType || "block");

    // ECharts 实例引用
    let chartInstance: echarts.ECharts | null = null;
    // 图表容器本地引用
    let chartContainer = $state<HTMLDivElement | null>(null);
    // 主题观察器
    let unsubscribeTheme: (() => void) | undefined;
    let unsubscribePresentation: (() => void) | undefined;
    let classicPainted = false;
    // 主题调度 timeout id
    // 上次主题签名
    // ResizeObserver
    let resizeObserver: ResizeObserver | null = null;
    // 图表渲染调度 raf id
    let renderRafId: number | null = null;
    // 组件销毁标记
    let isDestroyed = false;
    // 缓存当前图表数据，用于重绘
    let currentChartData: [string, number][] = [];
    let currentCounts: Record<string, number> = {};
    let hasHeatmapData = $state(false);
    let heatmapStatusMessage = $state("");
    let heatmapDataStatus = $state<"ok" | "empty" | "limited" | "disabled" | "unsupported" | "error">("empty");
    let isInitializing = $state(false);
    // 会员锁定状态
    let isLocked = $state(false);

    // 内存短 TTL 缓存（5 分钟），key: mode|startDate|endDate|monthCount
    const HEATMAP_CACHE_TTL_MS = 5 * 60 * 1000;
    const heatmapCache = new Map<string, { result: ComponentCountsResult; expiresAt: number }>();

    function getHeatmapCacheKey(mode: string, startDate: string, endDate: string, monthCount: number): string {
        return `${mode}|${startDate}|${endDate}|${monthCount}`;
    }

    function getCachedResult(key: string): ComponentCountsResult | null {
        const entry = heatmapCache.get(key);
        if (entry && entry.expiresAt > Date.now()) {
            return entry.result;
        }
        heatmapCache.delete(key);
        return null;
    }

    function setCachedResult(key: string, result: ComponentCountsResult): void {
        heatmapCache.set(key, { result, expiresAt: Date.now() + HEATMAP_CACHE_TTL_MS });
    }

    function clampHeatmapMonthCount(value: number | null | undefined): number {
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 12) {
            return 6;
        }
        return Math.floor(parsed);
    }

    function getIndexCountType(value: unknown): HeatmapCountType {
        switch (value) {
            case "words":
                return "word";
            case "documentCreated":
                return "documentCreated";
            case "documentUpdated":
                return "documentUpdated";
            case "block":
            default:
                return "block";
        }
    }

    function formatHeatmapTooltip(date: string, value: number): string {
        switch (heatmapCountType) {
            case "words":
                return widgetMessage("widget.viz.words", { value1: String(date), value2: String(value) });
            case "documentCreated":
                return widgetMessage("widget.viz.documentsCreated", { value1: String(date), value2: String(value) });
            case "documentUpdated":
                return widgetMessage("widget.viz.documentsUpdated", { value1: String(date), value2: String(value) });
            case "block":
            default:
                return widgetMessage("widget.viz.blocks", { value1: String(date), value2: String(value) });
        }
    }

    async function loadHeatmapData(readOnly = false) {
        const monthCount = clampHeatmapMonthCount(pastMonthCount);
        const [startDate, endDate] = getHeatmapRangeByMonthCount(monthCount);
        const forceIndexRefresh = runtimeContext.forceIndexRefresh === true;
        if (!readOnly) {
            const status = await refreshHeatmapIndexFromRecentDocuments(plugin, {
                force: forceIndexRefresh,
                onlyIfIndexed: true,
            });
            if (status.lastStatus === "error") throw new Error(status.lastMessage || widgetMessage("widget.viz.couldNotRefreshTheHeatmapIndex"));
        }
        const cacheKey = getHeatmapCacheKey(heatmapCountType, startDate, endDate, monthCount);

        let result = readOnly || forceIndexRefresh ? null : getCachedResult(cacheKey);
        if (!result) {
            result = await getRecentHeatmapCountsResult(
                startDate,
                endDate,
                getIndexCountType(heatmapCountType),
                plugin,
            );
            setCachedResult(cacheKey, result);
        }

        if (isDestroyed) return;

        const counts = result.counts;
        currentCounts = counts;
        heatmapStatusMessage = result.message || "";
        heatmapDataStatus = result.status;

        const hasPositiveData = Object.values(counts).some((value) => Number(value) > 0);
        hasHeatmapData = hasPositiveData && (result.status === "ok" || result.status === "limited");
        if (hasHeatmapData) currentChartData = buildHeatmapCalendarData(counts, monthCount);
    }

    async function retryHeatmap(): Promise<void> {
        try {
            await loadHeatmapData(true);
            await tick();
            if (!isDestroyed && hasHeatmapData) {
                setupResizeObserver();
                scheduleHeatmapRender();
            }
        } catch (error) {
            if (isDestroyed) return;
            heatmapDataStatus = "error";
            heatmapStatusMessage = error instanceof Error ? error.message : widgetMessage("widget.viz.couldNotReadTheHeatmapIndex");
        }
    }

    onMount(async () => {
        const advancedEnabled = plugin.ADVANCED;
        if (!advancedEnabled && isPremiumHeatmapCountType(heatmapCountType)) {
            isLocked = true;
            return;
        }

        isInitializing = true;
        try {
            await loadHeatmapData();
        } catch (error) {
            if (isDestroyed) return;
            heatmapDataStatus = "error";
            heatmapStatusMessage = error instanceof Error ? error.message : widgetMessage("widget.viz.couldNotInitializeTheHeatmapIndex");
        } finally {
            if (!isDestroyed) {
                isInitializing = false;
                await tick();
                if (hasHeatmapData) {
                    setupResizeObserver();
                    scheduleHeatmapRender();
                }
            }
        }
    });

    function renderHeatmapChart() {
        if (
            isDestroyed
            || !chartContainer
            || !chartContainer.isConnected
            || chartContainer.clientWidth === 0
            || chartContainer.clientHeight === 0
        ) return;

        if (!chartInstance) {
            chartInstance = echarts.init(chartContainer, undefined, { renderer: "canvas" });
            unsubscribeTheme = subscribeMobileTheme(scheduleHeatmapRender);
            if (placement === "homepage") {
                let themeId = getWidgetPresentationContext(chartContainer)?.themeId;
                unsubscribePresentation = subscribeWidgetPresentation(chartContainer, (context) => {
                    if (context.themeId === themeId) return;
                    themeId = context.themeId;
                    scheduleHeatmapRender();
                });
            }
            document.addEventListener("visibilitychange", handleVisibilityChange);
        }
        applyChartTheme();
    }

    function scheduleHeatmapRender() {
        if (renderRafId !== null) cancelAnimationFrame(renderRafId);
        renderRafId = requestAnimationFrame(() => {
            renderRafId = null;
            renderHeatmapChart();
        });
    }

    function heatLabelColor(fill: string, surface: number[], fallback: string): string {
        const rgba = echarts.color.parse(fill);
        if (!rgba) return fallback;
        const luminance = [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
            const channel = (rgba[index] * rgba[3] + surface[index] * (1 - rgba[3])) / 255;
            return sum + weight * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
        }, 0);
        return luminance >= 0.179 ? "#000" : "#fff";
    }

    function applyChartTheme() {
        if (!chartInstance || !chartContainer) return;

        const theme = getComputedStyle(chartContainer);
        const dark = document.documentElement.dataset.themeMode === "dark"
            || (!document.documentElement.dataset.themeMode && window.siyuan?.config?.appearance?.mode === 1);
        const color = (name: string, fallback: string) => {
            const value = theme.getPropertyValue(name).trim();
            return echarts.color.parse(value) ? value : fallback;
        };
        const ink = color("--b3-theme-on-background", dark ? "#e0e0e0" : "#242424");
        const mobile = placement === "mobile";
        const presentation = getWidgetPresentationContext(chartContainer);
        const classic = !mobile && presentation?.surface === "desktop-homepage" && isCompactDesktopWidgetTheme(presentation.themeId);
        const surfaceColor = color("--b3-theme-surface", dark ? "#202020" : "#f8f8f8");
        const surface = echarts.color.parse(surfaceColor) ?? (dark ? [32, 32, 32, 1] : [248, 248, 248, 1]);
        const palette = classic ? classicChartPalette(surface, echarts.color.parse(ink)!) : undefined;
        const themeTextColor = palette?.muted ?? (mobile
            ? echarts.color.lerp(0.18, [ink, surfaceColor]) || ink
            : color("--b3-theme-on-surface-light", ink));
        const emptyOpacity = dark && mobile ? 0.16 : dark ? 0.08 : 0.12;
        const emptyFill = palette?.empty ?? (echarts.color.modifyAlpha(ink, emptyOpacity) || "rgba(127, 127, 127, 0.16)");
        const defaultRamp = classic && colorPreset === "github"
            ? theme.getPropertyValue("--hp-heatmap-default-ramp").trim().split(/\s+/)
            : [];
        const colorGradient = defaultRamp.length === 5 && defaultRamp.every((fill) => echarts.color.parse(fill))
            ? defaultRamp
            : getColorGradient(colorPreset, customColor, classic, dark);
        const labelColors = colorGradient.map((fill) => heatLabelColor(fill, surface, ink));
        const maxValue = Math.max(1, ...Object.values(currentCounts));
        const chartWidth = chartContainer.clientWidth;
        const legendTop = heatmapTitle ? 22 : 0;
        const showLegend = showLabel && (!classic || chartContainer.clientHeight >= 100);

        chartInstance.setOption({
                title: {
                    show: !!heatmapTitle,
                    left: classic ? 8 : "center",
                    top: classic ? 2 : 0,
                    text: heatmapTitle,
                    textStyle: {
                        color: classic ? ink : themeTextColor,
                        ...(classic ? { fontSize: 14, fontWeight: 600, width: Math.max(0, chartWidth - 18), overflow: "truncate" } : {}),
                    },
                },
                tooltip: {
                    ...(palette ? {
                        confine: true,
                        backgroundColor: surfaceColor,
                        borderColor: palette.tooltipBorder,
                        padding: [6, 9],
                        textStyle: { color: ink, fontSize: 12 },
                        extraCssText: "font-variant-numeric: tabular-nums; border-radius: 6px;",
                    } : {}),
                    formatter: ({ data }) => {
                        const [date, value] = data;
                        return formatHeatmapTooltip(date, value);
                    },
                },
                visualMap: {
                    show: showLegend,
                    showLabel: chartWidth >= 560,
                    min: 0,
                    max: maxValue,
                    type: "piecewise",
                    orient: "horizontal",
                    left: "center",
                    top: classic ? legendTop : heatmapTitle ? 40 : 0,
                    ...(classic ? { itemWidth: 12, itemHeight: 8, itemGap: 5, padding: 2 } : {}),
                    textStyle: {
                        color: themeTextColor,
                    },
                    inRange: {
                        color: colorGradient,
                    },
                },
                calendar: {
                    top: classic ? legendTop + (showLegend ? 39 : 21) : (!showLabel && !heatmapTitle) ? 30 : (showLabel && heatmapTitle) ? 100 : 50,
                    left: 30,
                    right: 10,
                    ...(classic ? { bottom: 8 } : {}),
                    cellSize: ["auto", "auto"],
                    range: getHeatmapRangeByMonthCount(pastMonthCount),
                    itemStyle: {
                        borderWidth: 2,
                        borderColor: "transparent",
                        color: "transparent",
                    },
                    splitLine: {
                        show: false,
                    },
                    yearLabel: { show: false },
                    monthLabel: { show: true, color: themeTextColor, ...(classic ? {
                        fontSize: 10, fontFamily: CLASSIC_CHART_NUMERIC_FONT, margin: 5,
                        formatter: ({ MM }: { MM: string }) => chartWidth / clampHeatmapMonthCount(pastMonthCount) >= 28
                            || Number(MM) % 2 === 0 ? localizedDate(new Date(2023, Number(MM) - 1, 1), { month: "short" }) : "",
                    } : {}) },
                    dayLabel: {
                        show: true, color: themeTextColor,
                        nameMap: Array.from({ length: 7 }, (_, day) => localizedDate(new Date(2023, 0, day + 1), { weekday: "narrow" })),
                        ...(classic ? { fontSize: 10 } : {}),
                    },
                },
                series: {
                    type: "custom",
                    coordinateSystem: "calendar",
                    renderItem: (params, api) => {
                        const [x, y] = api.coord(api.value(0));
                        const { cellWidth, cellHeight } = params.coordSys;
                        if (!Number.isFinite(x) || !Number.isFinite(y) || cellWidth <= 0 || cellHeight <= 0) return null;

                        const value = Number(api.value(1));
                        const gap = Math.min(2, cellWidth / 4, cellHeight / 4);
                        const lastColor = colorGradient.length - 1;
                        const colorIndex = Math.min(lastColor, Math.floor(value / maxValue * colorGradient.length));
                        const rect = {
                            type: "rect" as const,
                            shape: {
                                x: x - cellWidth / 2 + gap,
                                y: y - cellHeight / 2 + gap,
                                width: cellWidth - gap * 2,
                                height: cellHeight - gap * 2,
                                r: 3,
                            },
                            style: { fill: value > 0 ? colorGradient[colorIndex] : emptyFill },
                        };

                        if (cellWidth < 18 || cellHeight < 16) return rect;

                        return {
                            type: "group",
                            children: [rect, {
                                type: "text",
                                silent: true,
                                style: {
                                    x,
                                    y,
                                    text: formatHeatmapCalendarValue(api.value(0)).split("-")[2],
                                    fill: value > 0 ? labelColors[colorIndex] : themeTextColor,
                                    font: api.font({ fontSize: Math.min(12, Math.floor(cellWidth / 2) + 1), ...(classic ? { fontFamily: CLASSIC_CHART_NUMERIC_FONT } : {}) }),
                                    align: "center",
                                    verticalAlign: "middle",
                                },
                            }],
                        };
                    },
                    data: currentChartData,
                },
            }, { notMerge: classic !== classicPainted });
        classicPainted = classic;

        chartInstance.resize();
    }

    function setupResizeObserver() {
        if (!chartContainer || typeof ResizeObserver === "undefined") return;

        resizeObserver?.disconnect();

        resizeObserver = new ResizeObserver(() => {
            if (isDestroyed) return;
            scheduleHeatmapRender();
        });

        resizeObserver.observe(chartContainer);
    }

    function handleVisibilityChange() {
        if (document.visibilityState === "visible" && !isDestroyed) {
            scheduleHeatmapRender();
        }
    }

    onDestroy(() => {
        isDestroyed = true;

        unsubscribeTheme?.();
        unsubscribePresentation?.();

        // 断开 ResizeObserver
        if (resizeObserver) {
            resizeObserver.disconnect();
            resizeObserver = null;
        }

        // 取消待执行的图表渲染
        if (renderRafId !== null) {
            cancelAnimationFrame(renderRafId);
            renderRafId = null;
        }

        // 移除 visibilitychange 监听
        document.removeEventListener("visibilitychange", handleVisibilityChange);

        // 销毁 ECharts 实例
        if (chartInstance) {
            chartInstance.dispose();
            chartInstance = null;
        }

        // 释放容器引用
        chartContainer = null;
    });

    function getColorGradient(preset: string, color: string, classic: boolean, dark: boolean) {
        let opacitySteps = [0.1, 0.3, 0.5, 0.7, 0.9];
        let baseColor = [30, 160, 30];

        if (preset === "blue") {
            baseColor = [0, 123, 255];
        } else if (preset === "custom") {
            const bigint = parseInt(color.replace("#", ""), 16);
            baseColor = [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
        }
        if (classic) {
            opacitySteps = dark ? [0.30, 0.44, 0.57, 0.72, 0.86] : [0.23, 0.36, 0.50, 0.65, 0.80];
            if (preset !== "custom") {
                baseColor = preset === "blue"
                    ? (dark ? [116, 164, 220] : [40, 103, 173])
                    : (dark ? [119, 183, 140] : [52, 136, 82]);
            }
        }

        return opacitySteps.map((opacity) => "rgba(" + baseColor.join(", ") + ", " + opacity + ")");
    }
</script>

<div class="content-display">
    {#if isLocked}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title={heatmapCountType === "words" ? widgetMessage("widget.viz.wordCountHeatmap") : widgetMessage("widget.viz.documentCountHeatmap")}
                subtitle={heatmapCountType === "words"
                    ? widgetMessage("widget.viz.showWritingActivityByWordCount")
                    : widgetMessage("widget.viz.showActivityByTheNumberOfDocumentsCreated")}
                icon="edit"
                features={heatmapCountType === "words"
                    ? [
                        widgetMessage("widget.viz.showDailyWritingActivityByWordCount"),
                        widgetMessage("widget.viz.chooseFromSeveralColorPresets"),
                        widgetMessage("widget.viz.trackHowMuchYouWrite")
                    ]
                    : [
                        widgetMessage("widget.viz.countDocumentsCreatedEachDay"),
                        widgetMessage("widget.viz.countDocumentsUpdatedEachDay"),
                        widgetMessage("widget.viz.keepActivityHistoryInAnIncrementalIndex")
                    ]}
                highlights={heatmapCountType === "words"
                    ? [widgetMessage("widget.viz.wordCount2"), widgetMessage("widget.viz.writingActivity"), widgetMessage("mobile.catalog.group.visualization")]
                    : [widgetMessage("widget.viz.documentCounts"), widgetMessage("widget.viz.activityTracking"), widgetMessage("widget.viz.incrementalIndex")]}
                compact
            />
        </div>
    {:else}
        {#if isInitializing}
            <div class="heatmap-empty-state">
                <strong>{widgetMessage("widget.viz.initializingTheHeatmapIndex")}</strong>
            </div>
        {:else if hasHeatmapData}
            <div class="heatmap-content-container">
                <div bind:this={chartContainer} style="width: 100%; height: 100%;"></div>
            </div>
        {:else}
            {#if heatmapDataStatus === "disabled"}
                <LocalIndexEmptyState title={widgetMessage("widget.viz.theHeatmapIndexHasNotBeenBuilt")} state="unindexed" {plugin} indexFocusKey="index-heatmap" />
            {:else if heatmapDataStatus === "error" || heatmapDataStatus === "unsupported"}
                <LocalIndexEmptyState title={widgetMessage("widget.viz.theHeatmapIndexIsTemporarilyUnavailable")} message={heatmapStatusMessage} state="error"
                    {plugin} indexFocusKey="index-heatmap" onRetry={retryHeatmap} />
            {:else}
                <LocalIndexEmptyState title={widgetMessage("widget.viz.noActivityInTheSelectedRange")} message={heatmapDataStatus === "limited" ? heatmapStatusMessage : undefined}
                    {plugin} indexFocusKey="index-heatmap" />
            {/if}
        {/if}
    {/if}
</div>

<style lang="scss">
    .content-display {
        width: 100%;
        height: calc(100%);
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        padding: 1rem;
        box-sizing: border-box;
        border-radius: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
    }

    .content-not-advanced {
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        box-sizing: border-box;
        overflow: hidden;
        padding: 8px;
    }

    .heatmap-content-container {
        width: 100%;
        flex: 1 1 auto;
        min-height: 0;
        margin: 0 auto;
        position: relative;
        overflow: hidden;
    }

    .heatmap-empty-state {
        width: 100%;
        height: 100%;
        min-height: 140px;
        padding: 16px;
        box-sizing: border-box;
        border: 1px dashed var(--b3-border-color);
        border-radius: 8px;
        color: var(--b3-theme-secondary);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        text-align: center;

        strong {
            color: var(--b3-theme-on-surface);
            font-weight: 600;
        }
    }
    :global(.mobile-homepage) .heatmap-empty-state {
        color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
    }
</style>
