import type { StaticMessageKey } from "@/i18n/createI18n";
import type { VisualChartType } from "./visual-chart-types";

export const VISUAL_CHART_PALETTE_PRESETS = Object.freeze([
    { id: "siyuan", labelKey: "workspaces.chart.palette.siyuan", colors: ["#5b7cfa", "#42b883", "#f6ad55", "#e66a8c", "#8b6de0", "#2ba3ad"] },
    { id: "ocean", labelKey: "workspaces.chart.palette.ocean", colors: ["#2563eb", "#0891b2", "#14b8a6", "#84cc16", "#f59e0b", "#f97316"] },
    { id: "berry", labelKey: "workspaces.chart.palette.berry", colors: ["#7c3aed", "#c026d3", "#e11d48", "#f97316", "#eab308", "#65a30d"] },
    { id: "paper", labelKey: "workspaces.chart.palette.paper", colors: ["#486581", "#829ab1", "#d69e2e", "#c05621", "#9f7aea", "#319795"] },
    { id: "contrast", labelKey: "workspaces.chart.palette.contrast", colors: ["#0057b8", "#f2a900", "#6f2da8", "#00843d", "#d22630", "#00a3e0"] },
] as const);

export const VISUAL_CHART_TYPE_HELP: Readonly<Record<VisualChartType, StaticMessageKey>> = Object.freeze({
    line: "workspaces.chart.typeHelp.line",
    area: "workspaces.chart.typeHelp.area",
    bar: "workspaces.chart.typeHelp.bar",
    horizontalBar: "workspaces.chart.typeHelp.horizontalBar",
    progress: "workspaces.chart.typeHelp.progress",
    pie: "workspaces.chart.typeHelp.pie",
    donut: "workspaces.chart.typeHelp.donut",
    scatter: "workspaces.chart.typeHelp.scatter",
    radar: "workspaces.chart.typeHelp.radar",
    heatmap: "workspaces.chart.typeHelp.heatmap",
    funnel: "workspaces.chart.typeHelp.funnel",
    gauge: "workspaces.chart.typeHelp.gauge",
    treemap: "workspaces.chart.typeHelp.treemap",
    sunburst: "workspaces.chart.typeHelp.sunburst",
    wordCloud: "workspaces.chart.typeHelp.wordCloud",
});
