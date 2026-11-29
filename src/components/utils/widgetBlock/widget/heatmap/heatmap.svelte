<script lang="ts">
    import { onMount, onDestroy, tick } from "svelte";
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

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        runtimeContext?: WidgetRuntimeContext;
    }

    let { plugin, contentTypeJson = "{}", runtimeContext = {} }: Props = $props();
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
    let themeObserver: MutationObserver | null = null;
    // 主题调度 timeout id
    let themeScheduleTimeout: ReturnType<typeof setTimeout> | null = null;
    // 上次主题签名
    let lastThemeSignature: string = "";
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
                return `${date}: ${value} 个字`;
            case "documentCreated":
                return `${date}: 创建 ${value} 篇文档`;
            case "documentUpdated":
                return `${date}: 更新 ${value} 篇文档`;
            case "block":
            default:
                return `${date}: ${value} 个块`;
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
            if (status.lastStatus === "error") throw new Error(status.lastMessage || "热力图索引刷新失败。");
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
            heatmapStatusMessage = error instanceof Error ? error.message : "无法读取热力图索引。";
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
            heatmapStatusMessage = error instanceof Error ? error.message : "热力图索引初始化失败。";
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
            setupThemeObserver();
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
        if (!chartInstance) return;

        const theme = getComputedStyle(document.documentElement);
        const dark = window.siyuan?.config?.appearance?.mode === 1;
        const ink = theme.getPropertyValue("--b3-theme-on-background").trim() || (dark ? "#e0e0e0" : "#242424");
        const themeTextColor = theme.getPropertyValue("--b3-theme-on-surface-light").trim() || ink;
        const surface = echarts.color.parse(theme.getPropertyValue("--b3-theme-surface").trim())
            ?? (dark ? [32, 32, 32, 1] : [248, 248, 248, 1]);
        const emptyFill = echarts.color.modifyAlpha(ink, dark ? 0.08 : 0.12) || "rgba(127, 127, 127, 0.16)";
        const colorGradient = getColorGradient(colorPreset, customColor);
        const labelColors = colorGradient.map((fill) => heatLabelColor(fill, surface, ink));
        const maxValue = Math.max(1, ...Object.values(currentCounts));

        chartInstance.setOption({
                title: {
                    show: !!heatmapTitle,
                    left: "center",
                    text: heatmapTitle,
                    textStyle: {
                        color: themeTextColor,
                    },
                },
                tooltip: {
                    formatter: ({ data }) => {
                        const [date, value] = data;
                        return formatHeatmapTooltip(date, value);
                    },
                },
                visualMap: {
                    show: showLabel,
                    showLabel: (chartContainer?.clientWidth ?? 0) >= 560,
                    min: 0,
                    max: maxValue,
                    type: "piecewise",
                    orient: "horizontal",
                    left: "center",
                    top: heatmapTitle ? 40 : 0,
                    textStyle: {
                        color: themeTextColor,
                    },
                    inRange: {
                        color: colorGradient,
                    },
                },
                calendar: {
                    top: (!showLabel && !heatmapTitle) ? 30 : (showLabel && heatmapTitle) ? 100 : 50,
                    left: 30,
                    right: 10,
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
                    monthLabel: { show: true, color: themeTextColor },
                    dayLabel: { show: true, color: themeTextColor },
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
                                    font: api.font({ fontSize: Math.min(12, Math.floor(cellWidth / 2) + 1) }),
                                    align: "center",
                                    verticalAlign: "middle",
                                },
                            }],
                        };
                    },
                    data: currentChartData,
                },
            });

        chartInstance.resize();
    }

    function getThemeSignature(): string {
        const theme = getComputedStyle(document.documentElement);
        const mode = window.siyuan?.config?.appearance?.mode ?? 0;
        const colors = ["--b3-theme-surface", "--b3-theme-on-background", "--b3-theme-on-surface-light"];
        return [mode, ...colors.map((color) => theme.getPropertyValue(color).trim())].join("|");
    }

    function scheduleThemeUpdate() {
        if (themeScheduleTimeout) {
            clearTimeout(themeScheduleTimeout);
        }
        themeScheduleTimeout = setTimeout(() => {
            if (isDestroyed) return;
            const newSignature = getThemeSignature();
            if (newSignature !== lastThemeSignature) {
                lastThemeSignature = newSignature;
                if (chartInstance) {
                    applyChartTheme();
                }
            }
        }, 50);
    }

    function setupThemeObserver() {
        // 初始化主题签名
        lastThemeSignature = getThemeSignature();

        // 观察 document.documentElement 和 document.body 的属性变化
        themeObserver = new MutationObserver(() => {
            if (isDestroyed) return;
            // 调度主题更新（去重 + 延后）
            scheduleThemeUpdate();
        });

        // 观察 html 和 body 的 class/style 变化
        themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["class", "style", "data-theme"],
        });

        if (document.body) {
            themeObserver.observe(document.body, {
                attributes: true,
                attributeFilter: ["class", "style", "data-theme"],
            });
        }

        // 观察 head 中的主题样式表变化
        const headObserver = new MutationObserver((mutations) => {
            if (isDestroyed) return;
            for (const mutation of mutations) {
                if (mutation.type === "childList") {
                    const addedNodes = Array.from(mutation.addedNodes);
                    const hasThemeStyle = addedNodes.some((node: any) => {
                        if (node.nodeName === "LINK" || node.nodeName === "STYLE") {
                            const href = node.getAttribute?.("href") || "";
                            return href.includes("theme") || href.includes("appearance");
                        }
                        return false;
                    });
                    if (hasThemeStyle) {
                        scheduleThemeUpdate();
                    }
                }
            }
        });

        headObserver.observe(document.head, {
            childList: true,
        });

        // 保存引用以便清理
        (themeObserver as any)._headObserver = headObserver;

        // 监听页面可见性变化
        document.addEventListener("visibilitychange", handleVisibilityChange);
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

        // 清理主题调度 timeout
        if (themeScheduleTimeout) {
            clearTimeout(themeScheduleTimeout);
            themeScheduleTimeout = null;
        }

        // 断开主题观察器
        if (themeObserver) {
            themeObserver.disconnect();
            // 断开 head observer
            if ((themeObserver as any)._headObserver) {
                (themeObserver as any)._headObserver.disconnect();
            }
            themeObserver = null;
        }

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

    function getColorGradient(preset, color) {
        const opacitySteps = [0.1, 0.3, 0.5, 0.7, 0.9];
        let baseColor;

        if (preset === "github") {
            baseColor = { r: 30, g: 160, b: 30 };
        } else if (preset === "blue") {
            baseColor = { r: 0, g: 123, b: 255 };
        } else if (preset === "custom") {
            const bigint = parseInt(color.replace("#", ""), 16);
            baseColor = {
                r: (bigint >> 16) & 255,
                g: (bigint >> 8) & 255,
                b: bigint & 255,
            };
        }

        return opacitySteps.map(
            (opacity) =>
                `rgba(${baseColor.r}, ${baseColor.g}, ${baseColor.b}, ${opacity})`,
        );
    }
</script>

<div class="content-display">
    {#if isLocked}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title={heatmapCountType === "words" ? "字数热力图" : "文档数热力图"}
                subtitle={heatmapCountType === "words"
                    ? "按字数统计创作热力图，直观展示写作强度。"
                    : "按文档创建或更新数量统计热力图，直观展示创作活跃度。"}
                icon="edit"
                features={heatmapCountType === "words"
                    ? [
                        "按字数统计创作热力图",
                        "支持多种颜色预设",
                        "适合写作爱好者追踪创作量"
                    ]
                    : [
                        "统计每天创建的文档数量",
                        "统计每天更新过的文档数量",
                        "增量索引保留文档活跃记录"
                    ]}
                highlights={heatmapCountType === "words"
                    ? ["字数统计", "创作追踪", "可视化"]
                    : ["文档统计", "活跃追踪", "增量索引"]}
                compact
            />
        </div>
    {:else}
        {#if isInitializing}
            <div class="heatmap-empty-state">
                <strong>正在初始化热力图索引...</strong>
            </div>
        {:else if hasHeatmapData}
            <div class="heatmap-content-container">
                <div bind:this={chartContainer} style="width: 100%; height: 100%;"></div>
            </div>
        {:else}
            {#if heatmapDataStatus === "disabled"}
                <LocalIndexEmptyState title="热力图索引未建立" state="unindexed" {plugin} indexFocusKey="index-heatmap" />
            {:else if heatmapDataStatus === "error" || heatmapDataStatus === "unsupported"}
                <LocalIndexEmptyState title="热力图索引暂不可用" message={heatmapStatusMessage} state="error"
                    {plugin} indexFocusKey="index-heatmap" onRetry={retryHeatmap} />
            {:else}
                <LocalIndexEmptyState title="所选范围暂无活动" message={heatmapDataStatus === "limited" ? heatmapStatusMessage : undefined}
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
</style>
