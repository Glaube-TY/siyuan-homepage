import type { StaticMessageKey } from "@/i18n/createI18n";

export type NotificationCenterSubTab = "rules" | "desktop" | "mobile" | "external" | "history";

export const NOTIFICATION_CENTER_SUB_TABS: ReadonlyArray<{
    id: NotificationCenterSubTab;
    label: string;
    labelKey: StaticMessageKey;
    requiresAdvanced?: boolean;
}> = [
    { id: "rules", label: "通知规则", labelKey: "settings.nav.notificationCenter.rules", requiresAdvanced: true },
    { id: "desktop", label: "桌面通知", labelKey: "settings.nav.notificationCenter.desktop", requiresAdvanced: true },
    { id: "mobile", label: "移动通知", labelKey: "settings.nav.notificationCenter.mobile", requiresAdvanced: true },
    { id: "external", label: "外联通知", labelKey: "settings.nav.notificationCenter.external", requiresAdvanced: true },
    { id: "history", label: "发送历史", labelKey: "settings.nav.notificationCenter.history", requiresAdvanced: true },
];
