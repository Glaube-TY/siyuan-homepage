import type { HomepageSettingMainTab, HomepageSettingSubTab } from './types';
import type { StaticMessageKey } from "@/i18n/createI18n";

export interface MainTabItem {
    key: HomepageSettingMainTab;
    label: string;
    labelKey: StaticMessageKey;
    requiresAdvanced?: boolean;
}

export interface SubTabItem {
    key: HomepageSettingSubTab;
    label: string;
    labelKey: StaticMessageKey;
    requiresAdvanced?: boolean;
}

export const mainTabs: MainTabItem[] = [
    { key: "homepage", label: "主页设置", labelKey: "settings.home.title" },
    { key: "aiKnowledgeBase", label: "AI 中心", labelKey: "settings.nav.aiKnowledgeBase", requiresAdvanced: true },
    { key: "notifyBridge", label: "通知中心", labelKey: "settings.nav.notifyBridge", requiresAdvanced: true },
    { key: "robotAssistant", label: "机器人助手", labelKey: "settings.nav.robotAssistant", requiresAdvanced: true },
    { key: "vip", label: "会员服务", labelKey: "settings.nav.vip" },
    { key: "about", label: "关于插件", labelKey: "settings.nav.about" },
];

export const subTabs: SubTabItem[] = [
    { key: "behavior", label: "主页行为", labelKey: "settings.nav.behavior" },
    { key: "appearance", label: "外观与主题", labelKey: "settings.nav.appearance" },
    { key: "mobile", label: "移动端", labelKey: "settings.nav.mobile", requiresAdvanced: true },
    { key: "banner", label: "横幅设置", labelKey: "settings.nav.banner" },
    { key: "title", label: "标题设置", labelKey: "settings.nav.title" },
    { key: "button", label: "按钮设置", labelKey: "settings.nav.button" },
    { key: "widgets", label: "组件设置", labelKey: "settings.nav.widgets" },
    { key: "indexing", label: "检索管理", labelKey: "settings.nav.indexing" },
    { key: "devices", label: "设备管理", labelKey: "settings.nav.devices" },
    { key: "styles", label: "高级样式", labelKey: "settings.nav.styles", requiresAdvanced: true },
];
