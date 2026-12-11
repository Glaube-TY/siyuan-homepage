import type { I18n, StaticMessageKey } from "@/i18n/createI18n";
import { getWidgetDisplayName } from "../widgetDisplayNames";
import { isPremiumWidgetType } from "../../features/entitlement/homepage-premium-features";

export type MobileWidgetSectionId = "note" | "visualization" | "tool" | "info" | "custom";
export type MobileWidgetCategoryId = "all" | MobileWidgetSectionId;

export interface MobileWidgetCategory {
    id: MobileWidgetCategoryId;
    labelKey: StaticMessageKey;
}

export interface MobileWidgetCatalogItem {
    type: string;
    label: string;
    description: string;
    activeTab: MobileWidgetSectionId;
    requiresAdvanced: boolean;
}

export const MOBILE_WIDGET_CATEGORIES: MobileWidgetCategory[] = [
    { id: "all", labelKey: "mobile.catalog.group.all" },
    { id: "note", labelKey: "mobile.catalog.group.note" },
    { id: "visualization", labelKey: "mobile.catalog.group.visualization" },
    { id: "tool", labelKey: "mobile.catalog.group.tool" },
    { id: "info", labelKey: "mobile.catalog.group.info" },
    { id: "custom", labelKey: "mobile.catalog.group.custom" },
];

const MOBILE_WIDGET_CATALOG_BASE: Array<Omit<MobileWidgetCatalogItem, "requiresAdvanced"> & { descriptionKey: StaticMessageKey }> = [
    {
        type: "globalCalendar",
        label: "全局日历",
        description: "汇总任务、日记和重要日期",
        descriptionKey: "mobile.catalog.globalCalendar",
        activeTab: "visualization",
    },
    {
        type: "statisticalCard",
        label: "统计卡片",
        description: "展示关键统计数字",
        descriptionKey: "mobile.catalog.statisticalCard",
        activeTab: "visualization",
    },
    {
        type: "TaskMan",
        label: "任务管理",
        description: "查看最近任务与完成状态",
        descriptionKey: "mobile.catalog.taskMan",
        activeTab: "note",
    },
    {
        type: "latest-docs",
        label: "最近文档",
        description: "快速打开最近更新的文档",
        descriptionKey: "mobile.catalog.latestDocs",
        activeTab: "note",
    },
    {
        type: "favorites",
        label: "收藏文档",
        description: "打开已收藏的常用文档",
        descriptionKey: "mobile.catalog.favorites",
        activeTab: "note",
    },
    {
        type: "quick-notes",
        label: "快速笔记",
        description: "查看快速记录内容",
        descriptionKey: "mobile.catalog.quickNotes",
        activeTab: "note",
    },
    {
        type: "countdown",
        label: "纪念日",
        description: "展示重要日期和剩余天数",
        descriptionKey: "mobile.catalog.countdown",
        activeTab: "tool",
    },
    {
        type: "timedate",
        label: "时间日期",
        description: "展示时间、日期和日历信息",
        descriptionKey: "mobile.catalog.timedate",
        activeTab: "tool",
    },
    {
        type: "dailyQuote",
        label: "每日一句",
        description: "展示自定义或远程语录",
        descriptionKey: "mobile.catalog.dailyQuote",
        activeTab: "info",
    },
    {
        type: "TaskManPlus",
        label: "任务管理 Plus",
        description: "按筛选条件查看任务",
        descriptionKey: "mobile.catalog.taskManPlus",
        activeTab: "note",
    },
    {
        type: "recent-journals",
        label: "最近日记",
        description: "查看最近创建的日记",
        descriptionKey: "mobile.catalog.recentJournals",
        activeTab: "note",
    },
    {
        type: "childDocs",
        label: "子文档",
        description: "展示指定文档的子文档",
        descriptionKey: "mobile.catalog.childDocs",
        activeTab: "note",
    },
    {
        type: "conditionDocs",
        label: "条件文档",
        description: "按关键词或标签筛选文档",
        descriptionKey: "mobile.catalog.conditionDocs",
        activeTab: "note",
    },
    {
        type: "heatmap",
        label: "热力图",
        description: "展示写作或块统计热力图",
        descriptionKey: "mobile.catalog.heatmap",
        activeTab: "visualization",
    },
    {
        type: "visualChart",
        label: "可视化图表",
        description: "连接数据库、SQL、文档等数据生成动态图表",
        descriptionKey: "mobile.catalog.visualChart",
        activeTab: "visualization",
    },
    {
        type: "sql",
        label: "SQL 查询",
        description: "展示自定义 SQL 查询结果",
        descriptionKey: "mobile.catalog.sql",
        activeTab: "visualization",
    },
    {
        type: "weather",
        label: "今日天气",
        description: "展示天气信息",
        descriptionKey: "mobile.catalog.weather",
        activeTab: "tool",
    },
    {
        type: "HOT",
        label: "热搜",
        description: "展示热门资讯",
        descriptionKey: "mobile.catalog.hot",
        activeTab: "info",
    },
    {
        type: "News",
        label: "新闻资讯",
        description: "展示每日资讯或新闻摘要",
        descriptionKey: "mobile.catalog.news",
        activeTab: "info",
    },
    {
        type: "reviewDocs",
        label: "复习文档",
        description: "查看到期复习内容",
        descriptionKey: "mobile.catalog.reviewDocs",
        activeTab: "note",
    },
    {
        type: "enhancedDiary",
        label: "增强日记",
        description: "进入增强日记工作区",
        descriptionKey: "mobile.catalog.enhancedDiary",
        activeTab: "note",
    },
    {
        type: "focus",
        label: "高级番茄钟",
        description: "开始专注和休息计时",
        descriptionKey: "mobile.catalog.focus",
        activeTab: "tool",
    },
    {
        type: "habitTracker",
        label: "习惯打卡",
        description: "记录习惯与连续完成情况",
        descriptionKey: "mobile.catalog.habitTracker",
        activeTab: "tool",
    },
    {
        type: "musicPlayer",
        label: "音乐播放器",
        description: "播放 NAS 音乐",
        descriptionKey: "mobile.catalog.musicPlayer",
        activeTab: "tool",
    },
    {
        type: "almanac",
        label: "黄历",
        description: "展示今日黄历信息",
        descriptionKey: "mobile.catalog.almanac",
        activeTab: "tool",
    },
    {
        type: "PicCaro",
        label: "图片轮播",
        description: "轮播展示思源资源图片或桌面本地图片",
        descriptionKey: "mobile.catalog.picCaro",
        activeTab: "tool",
    },
    {
        type: "CYBMOK",
        label: "赛博木鱼",
        description: "敲击木鱼并记录功德",
        descriptionKey: "mobile.catalog.cybMok",
        activeTab: "tool",
    },
    {
        type: "fixedAssets",
        label: "固定资产",
        description: "展示资产与周期成本",
        descriptionKey: "mobile.catalog.fixedAssets",
        activeTab: "tool",
    },
    {
        type: "accounting",
        label: "记账",
        description: "记录收支流水和预算概览",
        descriptionKey: "mobile.catalog.accounting",
        activeTab: "tool",
    },
    {
        type: "constellation",
        label: "星座运势",
        description: "查看每日星座运势",
        descriptionKey: "mobile.catalog.constellation",
        activeTab: "info",
    },
    {
        type: "historyDays",
        label: "历史上的今天",
        description: "展示历史事件",
        descriptionKey: "mobile.catalog.historyDays",
        activeTab: "info",
    },
    {
        type: "custom-text",
        label: "文字内容",
        description: "展示一段自定义文字",
        descriptionKey: "mobile.catalog.customText",
        activeTab: "custom",
    },
    {
        type: "custom-web",
        label: "网页浏览器",
        description: "嵌入一个网页入口",
        descriptionKey: "mobile.catalog.customWeb",
        activeTab: "custom",
    },
    {
        type: "custom-protyle",
        label: "文档编辑器",
        description: "显示指定文档或块",
        descriptionKey: "mobile.catalog.customProtyle",
        activeTab: "custom",
    },
    {
        type: "countdownTimer",
        label: "倒计时",
        description: "展示倒计时计时器",
        descriptionKey: "mobile.catalog.countdownTimer",
        activeTab: "tool",
    },
];

export const MOBILE_WIDGET_CATALOG: MobileWidgetCatalogItem[] = MOBILE_WIDGET_CATALOG_BASE.map(({ type, label, description, activeTab }) => ({
    type,
    label,
    description,
    activeTab,
    requiresAdvanced: isPremiumWidgetType(type),
}));

const CATALOG_DESCRIPTION_KEYS = new Map(MOBILE_WIDGET_CATALOG_BASE.map((item) => [item.type, item.descriptionKey]));

export function getMobileWidgetDescription(item: MobileWidgetCatalogItem, t: I18n["t"]): string {
    const key = CATALOG_DESCRIPTION_KEYS.get(item.type);
    return key ? t(key) : item.description;
}

const CATALOG_BY_TYPE = new Map(MOBILE_WIDGET_CATALOG.map((item) => [item.type, item]));

export function getMobileWidgetCatalogItem(widgetType: string): MobileWidgetCatalogItem | undefined {
    return CATALOG_BY_TYPE.get(widgetType);
}

export function getMobileWidgetLabel(widgetType: string | undefined, t: I18n["t"]): string {
    if (!widgetType) return t("shell.widget.generic");
    return getWidgetDisplayName(widgetType, t) ?? CATALOG_BY_TYPE.get(widgetType)?.label ?? widgetType;
}

export function getMobileWidgetActiveTab(widgetType: string | undefined): MobileWidgetSectionId {
    if (!widgetType) return "note";
    return CATALOG_BY_TYPE.get(widgetType)?.activeTab || "note";
}

export function getMobileWidgetCategory(widgetType: string | undefined): MobileWidgetSectionId {
    return getMobileWidgetActiveTab(widgetType);
}
