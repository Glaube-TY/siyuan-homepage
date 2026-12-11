import { getHostI18n } from "@/i18n/pluginI18n";
/**
 * 聊天模式定义
 * 定义知识库问答的不同资料引用范围
 */

export type ChatMode =
  | "current_notebook"
  | "current_doc_with_children"
  | "current_doc_neighborhood"
  | "whole_kb";

export interface ChatModeConfig {
  id: ChatMode;
  label: string;
  description: string;
  available: boolean;
}

export const CHAT_MODES: ChatModeConfig[] = [
  {
    id: "current_notebook",
    get label() { return getHostI18n().t("ai.chat.currentNotebook"); },
    get description() { return getHostI18n().t("ai.chat.searchTheCurrentNotebook"); },
    available: true,
  },
  {
    id: "current_doc_with_children",
    get label() { return getHostI18n().t("ai.chat.currentDocumentAndChildren"); },
    get description() { return getHostI18n().t("ai.chat.searchTheCurrentDocumentAndItsChildren"); },
    available: true,
  },
  {
    id: "current_doc_neighborhood",
    get label() { return getHostI18n().t("ai.chat.relatedDocuments"); },
    get description() { return getHostI18n().t("ai.chat.searchTheCurrentDocumentAncestorsSiblingsAndDirectChildren"); },
    available: true,
  },
  {
    id: "whole_kb",
    get label() { return getHostI18n().t("ai.chat.entireKnowledgeBase"); },
    get description() { return getHostI18n().t("ai.chat.searchTheEntireKnowledgeBase"); },
    available: true,
  },
];

export const DEFAULT_CHAT_MODE: ChatMode = "whole_kb";

export function getChatModeLabel(mode: ChatMode): string {
  return CHAT_MODES.find((m) => m.id === mode)?.label || mode;
}

export function isChatModeAvailable(mode: ChatMode): boolean {
  return CHAT_MODES.find((m) => m.id === mode)?.available ?? false;
}