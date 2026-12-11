import type { StaticMessageKey } from "@/i18n/createI18n";

export type RobotAssistantSubTab =
    | "general"
    | "wechat"
    | "feishu"
    | "qq"
    | "agent"
    | "sessions"
    | "logs";

export const ROBOT_ASSISTANT_SUB_TABS: ReadonlyArray<{
    id: RobotAssistantSubTab;
    label: string;
    labelKey: StaticMessageKey;
    requiresAdvanced?: boolean;
}> = [
    { id: "general", label: "总体设置", labelKey: "settings.nav.robotAssistant.general", requiresAdvanced: true },
    { id: "wechat", label: "微信机器人", labelKey: "settings.nav.robotAssistant.wechat", requiresAdvanced: true },
    { id: "feishu", label: "飞书机器人", labelKey: "settings.nav.robotAssistant.feishu", requiresAdvanced: true },
    { id: "qq", label: "QQ 机器人", labelKey: "settings.nav.robotAssistant.qq", requiresAdvanced: true },
    { id: "agent", label: "Agent 设置", labelKey: "settings.nav.robotAssistant.agent", requiresAdvanced: true },
    { id: "sessions", label: "会话管理", labelKey: "settings.nav.robotAssistant.sessions", requiresAdvanced: true },
    { id: "logs", label: "消息日志", labelKey: "settings.nav.robotAssistant.logs", requiresAdvanced: true },
];
