import type { StaticMessageKey } from "@/i18n/createI18n";

export type VisualChartType =
    | "line"
    | "area"
    | "bar"
    | "horizontalBar"
    | "progress"
    | "pie"
    | "donut"
    | "scatter"
    | "radar"
    | "heatmap"
    | "funnel"
    | "gauge"
    | "treemap"
    | "sunburst"
    | "wordCloud";

export type VisualChartSourceType = "database" | "sql" | "documents" | "tags" | "manual";
export type VisualChartAggregate = "none" | "count" | "sum" | "average" | "min" | "max";

export interface VisualChartSourceConfig {
    type: VisualChartSourceType;
    databaseId: string;
    databaseViewId?: string;
    sql: string;
    notebookIds: string[];
    documentKeyword: string;
    documentSort: "updated" | "created" | "title";
    manualData: string;
    refreshSeconds: number;
}

export interface VisualChartMappingConfig {
    category: string;
    values: string[];
    name: string;
    value: string;
    secondaryValue: string;
}

export interface VisualChartTransformConfig {
    aggregate: VisualChartAggregate;
    sort: "none" | "categoryAsc" | "categoryDesc" | "valueAsc" | "valueDesc";
    limit: number;
    emptyAsZero: boolean;
}

export interface VisualChartAppearanceConfig {
    title: string;
    subtitle: string;
    palette: string[];
    background: string;
    textColor: string;
    fontSize: number;
    smooth: boolean;
    stacked: boolean;
    showArea: boolean;
    showLabels: boolean;
    showLegend: boolean;
    legendPosition: "top" | "bottom" | "left" | "right";
    lineWidth: number;
    symbolSize: number;
    barRadius: number;
    donutInnerRadius: number;
}

export interface VisualChartDetailConfig {
    xAxisTitle: string;
    yAxisTitle: string;
    lineCurve: "straight" | "smooth" | "step";
    lineStyle: "solid" | "dashed" | "dotted";
    lineSymbol: "circle" | "rect" | "triangle" | "diamond" | "pin" | "arrow";
    lineShowSymbols: boolean;
    lineAreaOpacity: number;
    barWidth: number;
    barGap: number;
    barShowBackground: boolean;
    progressDefaultTarget: number;
    progressBarHeight: number;
    progressRounded: boolean;
    progressLabelMode: "percent" | "value" | "valueTarget";
    progressLabelPosition: "inside" | "right";
    progressTrackOpacity: number;
    pieOuterRadius: number;
    pieRoseType: "none" | "radius" | "area";
    pieLabelContent: "name" | "value" | "percent" | "namePercent";
    pieBorderWidth: number;
    scatterSymbol: "circle" | "rect" | "triangle" | "diamond" | "pin";
    scatterOpacity: number;
    radarShape: "polygon" | "circle";
    radarFillOpacity: number;
    radarSplitNumber: number;
    heatmapShowScale: boolean;
    heatmapReverse: boolean;
    heatmapBorderWidth: number;
    funnelSort: "descending" | "ascending" | "none";
    funnelAlign: "left" | "center" | "right";
    funnelGap: number;
    gaugeMin: number;
    gaugeMax: number;
    gaugeProgressWidth: number;
    gaugeShowPointer: boolean;
    treemapGap: number;
    treemapRoam: boolean;
    treemapBreadcrumb: boolean;
    sunburstInnerRadius: number;
    sunburstLabelRotate: "radial" | "tangential" | "none";
    wordCloudShape: "circle" | "cardioid" | "diamond" | "triangle-forward" | "pentagon" | "star";
    wordCloudMinSize: number;
    wordCloudMaxSize: number;
    wordCloudRotation: "none" | "rightAngle" | "free";
    wordCloudGap: number;
}

export interface VisualChartInteractionConfig {
    animation: boolean;
    animationDuration: number;
    tooltip: boolean;
    dataZoom: boolean;
    toolbox: boolean;
}

export interface VisualChartConfig {
    version: 3;
    chartType: VisualChartType;
    source: VisualChartSourceConfig;
    mapping: VisualChartMappingConfig;
    transform: VisualChartTransformConfig;
    appearance: VisualChartAppearanceConfig;
    detail: VisualChartDetailConfig;
    interaction: VisualChartInteractionConfig;
}

export interface VisualChartDataset {
    columns: string[];
    rows: Array<Record<string, unknown>>;
    sourceLabel: string;
}

export interface VisualChartLoadResult extends VisualChartDataset {
    resolvedDatabaseId?: string;
}

export interface VisualChartDatabaseView {
    id: string;
    name: string;
    type: string;
    typeLabel: string;
    unsupportedReason: string;
}

export const VISUAL_CHART_TYPE_OPTIONS: ReadonlyArray<{ value: VisualChartType; labelKey: StaticMessageKey; groupKey: StaticMessageKey }> = [
    { value: "line", labelKey: "workspaces.chart.type.line", groupKey: "workspaces.chart.group.trend" },
    { value: "area", labelKey: "workspaces.chart.type.area", groupKey: "workspaces.chart.group.trend" },
    { value: "bar", labelKey: "workspaces.chart.type.bar", groupKey: "workspaces.chart.group.comparison" },
    { value: "horizontalBar", labelKey: "workspaces.chart.type.horizontalBar", groupKey: "workspaces.chart.group.comparison" },
    { value: "progress", labelKey: "workspaces.chart.type.progress", groupKey: "workspaces.chart.group.progress" },
    { value: "pie", labelKey: "workspaces.chart.type.pie", groupKey: "workspaces.chart.group.share" },
    { value: "donut", labelKey: "workspaces.chart.type.donut", groupKey: "workspaces.chart.group.share" },
    { value: "scatter", labelKey: "workspaces.chart.type.scatter", groupKey: "workspaces.chart.group.relationship" },
    { value: "radar", labelKey: "workspaces.chart.type.radar", groupKey: "workspaces.chart.group.relationship" },
    { value: "heatmap", labelKey: "workspaces.chart.type.heatmap", groupKey: "workspaces.chart.group.advanced" },
    { value: "funnel", labelKey: "workspaces.chart.type.funnel", groupKey: "workspaces.chart.group.advanced" },
    { value: "gauge", labelKey: "workspaces.chart.type.gauge", groupKey: "workspaces.chart.group.advanced" },
    { value: "treemap", labelKey: "workspaces.chart.type.treemap", groupKey: "workspaces.chart.group.hierarchy" },
    { value: "sunburst", labelKey: "workspaces.chart.type.sunburst", groupKey: "workspaces.chart.group.hierarchy" },
    { value: "wordCloud", labelKey: "workspaces.chart.type.wordCloud", groupKey: "workspaces.chart.group.text" },
];
