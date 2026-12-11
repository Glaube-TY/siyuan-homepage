import type { StaticMessageKey } from "@/i18n/createI18n";

export type AiKnowledgeBaseSubTab = "models" | "entries" | "status" | "selection" | "webSearch" | "mcpServer" | "workbenches" | "memory" | "automation";

export const AI_KNOWLEDGE_BASE_SUB_TABS: ReadonlyArray<{
    id: AiKnowledgeBaseSubTab;
    label: string;
    labelKey: StaticMessageKey;
    requiresAdvanced?: boolean;
}> = [
    { id: "models", label: "模型与服务", labelKey: "settings.nav.aiKnowledgeBase.models", requiresAdvanced: true },
    { id: "entries", label: "知识库入口", labelKey: "settings.nav.aiKnowledgeBase.entries", requiresAdvanced: true },
    { id: "status", label: "状态语 AI", labelKey: "settings.nav.aiKnowledgeBase.status", requiresAdvanced: true },
    { id: "selection", label: "选区工具栏", labelKey: "settings.nav.aiKnowledgeBase.selection", requiresAdvanced: true },
    { id: "webSearch", label: "联网搜索", labelKey: "settings.nav.aiKnowledgeBase.webSearch", requiresAdvanced: true },
    { id: "mcpServer", label: "MCP 服务", labelKey: "settings.nav.aiKnowledgeBase.mcpServer", requiresAdvanced: true },
    { id: "workbenches", label: "临时工作台", labelKey: "settings.nav.aiKnowledgeBase.workbenches", requiresAdvanced: true },
    { id: "memory", label: "记忆中枢", labelKey: "settings.nav.aiKnowledgeBase.memory", requiresAdvanced: true },
    { id: "automation", label: "自动化中心", labelKey: "settings.nav.aiKnowledgeBase.automation", requiresAdvanced: true },
];
