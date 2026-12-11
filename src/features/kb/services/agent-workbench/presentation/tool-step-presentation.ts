import { getHostI18n } from "@/i18n/pluginI18n";
import {
  findAggregateActionMeta,
  findAggregateToolMeta,
} from "../tools/aggregate/aggregate-tool-metadata";

const AGGREGATE_TOOL_DISPLAY_NAMES: Record<string, string> = {
  get siyuan_kb() { return getHostI18n().t("ai.tools.searchTheKnowledgeBase"); },
  get diary_task() { return getHostI18n().t("ai.tools.manageDiaryTasks"); },
  get siyuan_database() { return getHostI18n().t("ai.tools.workWithDatabases"); },
  get siyuan_doc_edit() { return getHostI18n().t("ai.tools.editDocuments"); },
  get siyuan_tree() { return getHostI18n().t("ai.tools.manageTheDocumentTree"); },
  get siyuan_meta() { return getHostI18n().t("ai.tools.manageTagsAndBookmarks"); },
  get siyuan_asset() { return getHostI18n().t("ai.tools.manageAssets"); },
  get siyuan_riff() { return getHostI18n().t("ai.tools.manageFlashcards"); },
  get homepage_manage() { return getHostI18n().t("ai.tools.manageTheHomepage"); },
  get homepage_components() { return getHostI18n().t("ai.tools.manageHomepageWidgets"); },
  get temporary_workbench() { return getHostI18n().t("ai.tools.organizeWorkbenches"); },
  get skill_manage() { return getHostI18n().t("ai.tools.manageSkills"); },
  get mcp_manage() { return getHostI18n().t("ai.tools.manageExternalTools"); },
  get notebrain_file() { return getHostI18n().t("ai.tools.workWithFiles"); },
  get web_search() { return getHostI18n().t("ai.tools.searchTheWeb"); },
  get web_fetch() { return getHostI18n().t("ai.tools.openAWebPage"); },
  get memory_manage() { return getHostI18n().t("ai.tools.memoryCenter"); },
  get agent_tool_help() { return getHostI18n().t("ai.tools.viewToolHelp"); },
};

const ACTION_DISPLAY_OVERRIDES: Record<string, string> = {
  get "mcp_manage:list_servers"() { return getHostI18n().t("ai.tools.listExternalServers"); },
  get "mcp_manage:save_server"() { return getHostI18n().t("ai.tools.saveExternalServer"); },
  get "mcp_manage:delete_server"() { return getHostI18n().t("ai.tools.deleteExternalServer"); },
  get "mcp_manage:call_tool"() { return getHostI18n().t("ai.tools.callAConnectedTool"); },
  get "web_fetch:http_get"() { return getHostI18n().t("ai.tools.readWebData"); },
  get "web_fetch:http_post"() { return getHostI18n().t("ai.tools.sendWebData"); },
  get "agent_tool_help:list_actions"() { return getHostI18n().t("ai.tools.listToolActions"); },
  get "agent_tool_help:describe_action"() { return getHostI18n().t("ai.tools.explainToolAction"); },
};

const ARG_LABELS: Record<string, string> = {
  get action() { return getHostI18n().t("ai.tools.runAction"); },
  get toolName() { return getHostI18n().t("ai.tools.targetTool"); },
  get actionName() { return getHostI18n().t("ai.tools.targetAction"); },
  get query() { return getHostI18n().t("ai.tools.keywords"); },
  get keyword() { return getHostI18n().t("ai.tools.keywords"); },
  get limit() { return getHostI18n().t("ai.tools.count"); },
  get docIds() { return getHostI18n().t("ai.tools.documents"); },
  get docIdsCount() { return getHostI18n().t("settings.statusVariable.docsCount.label"); },
  get blockIds() { return getHostI18n().t("mobile.form.blocks"); },
  get blockIdsCount() { return getHostI18n().t("ai.tools.blockCount"); },
  get idsCount() { return getHostI18n().t("ai.tools.objects"); },
  get maxChars() { return getHostI18n().t("ai.tools.maxCharacters"); },
  get view() { return getHostI18n().t("ai.tools.scope"); },
  get maxDepth() { return getHostI18n().t("ai.tools.depth"); },
  get rootDocId() { return getHostI18n().t("ai.tools.rootDocument"); },
  get centerDocId() { return getHostI18n().t("ai.tools.mainDocument"); },
  get notebookId() { return getHostI18n().t("widget.viz.notebook"); },
  get docId() { return getHostI18n().t("widget.viz.document"); },
  get markdownChars() { return getHostI18n().t("ai.tools.bodyCharacters"); },
  get contentChars() { return getHostI18n().t("ai.tools.contentCharacters"); },
  get valueTextChars() { return getHostI18n().t("ai.tools.textCharacters"); },
  get title() { return getHostI18n().t("widget.viz.heading"); },
  get blockId() { return getHostI18n().t("ai.tools.block"); },
  get includeTags() { return getHostI18n().t("ai.tools.includeTags"); },
  get includeLinkedDocs() { return getHostI18n().t("ai.tools.includeRelatedDocuments"); },
  get url() { return getHostI18n().t("ai.tools.targetSite"); },
  get chunkIndex() { return getHostI18n().t("ai.tools.segmentNumber"); },
  get chunkChars() { return getHostI18n().t("ai.tools.segmentSize"); },
  get chunkCount() { return getHostI18n().t("ai.tools.segments"); },
};

const VIEW_LABELS: Record<string, string> = {
  get notebooks() { return getHostI18n().t("widget.viz.notebook"); },
  get notebook_roots() { return getHostI18n().t("ai.tools.notebookRootDocuments"); },
  get children() { return getHostI18n().t("widget.childDocs.title"); },
  get subtree() { return getHostI18n().t("ai.tools.documentSubtree"); },
  get neighborhood() { return getHostI18n().t("ai.tools.relatedDocuments"); },
  get list() { return getHostI18n().t("widget.docs.list"); },
};

function getActionName(argsPreview: Record<string, unknown> | undefined): string | undefined {
  const value = argsPreview?.action;
  return typeof value === "string" && value ? value : undefined;
}

export function formatToolDisplayName(
  toolName: string | undefined,
  argsPreview?: Record<string, unknown>,
): string {
  if (!toolName) return getHostI18n().t("ai.tools.callExternalTool");

  const actionName = getActionName(argsPreview);
  if (actionName) {
    const override = ACTION_DISPLAY_OVERRIDES[`${toolName}:${actionName}`];
    if (override) return override;

    const actionMeta = findAggregateActionMeta(toolName, actionName);
    if (actionMeta?.title) {
      if (getHostI18n().language === "zh-CN") return actionMeta.title;
      const words = actionName.replace(/_/g, " ");
      return words.charAt(0).toUpperCase() + words.slice(1);
    }
  }

  const aggregateFallback = AGGREGATE_TOOL_DISPLAY_NAMES[toolName];
  if (aggregateFallback) return aggregateFallback;

  const aggregateMeta = findAggregateToolMeta(toolName);
  if (aggregateMeta?.title) return aggregateMeta.title;

  return toolName;
}

function compactPlainText(value: string, maxChars = 48): string | undefined {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return undefined;
  if (/[{}\[\]`\\]/.test(text)) return getHostI18n().t("ai.tools.selected");
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
}

function formatWebsite(value: string): string {
  try {
    const url = new URL(value);
    return url.hostname || getHostI18n().t("ai.tools.selected");
  } catch {
    return getHostI18n().t("ai.tools.selected");
  }
}

function formatArgValue(key: string, value: unknown): string | undefined {
  if (value == null) return undefined;
  if ((key === "action" || key === "toolName" || key === "actionName") && typeof value === "string") {
    return compactPlainText(value, 80);
  }
  if ((key === "query" || key === "keyword") && typeof value === "string") {
    const compact = compactPlainText(value);
    return compact ? `“${compact}”` : undefined;
  }
  if (key === "title" && typeof value === "string") return compactPlainText(value);
  if (key === "docIds" && Array.isArray(value)) return getHostI18n().t("ai.tools.documents2", { value: String(value.length) });
  if (key === "docIdsCount" && typeof value === "number") return getHostI18n().t("ai.tools.documents2", { value: String(value) });
  if (key === "blockIds" && Array.isArray(value)) return getHostI18n().t("ai.tools.blocks", { value: String(value.length) });
  if (key === "blockIdsCount" && typeof value === "number") return getHostI18n().t("ai.tools.blocks", { value: String(value) });
  if (key === "idsCount" && typeof value === "number") return getHostI18n().t("ai.tools.count2", { value: String(value) });
  if (key === "view" && typeof value === "string") return VIEW_LABELS[value] ?? getHostI18n().t("ai.tools.selected");
  if (key === "maxDepth" && typeof value === "number") return getHostI18n().t("ai.tools.depth2", { value: String(value) });
  if (key === "limit" && typeof value === "number") return `${value}`;
  if (key === "maxChars" && typeof value === "number") return `${value}`;
  if (key === "markdownChars" || key === "contentChars" || key === "valueTextChars") {
    return typeof value === "number" ? getHostI18n().t("ai.tools.characters", { value: String(value) }) : undefined;
  }
  if (key === "rootDocId" || key === "centerDocId" || key === "notebookId" || key === "docId" || key === "blockId") {
    return getHostI18n().t("ai.tools.selected");
  }
  if (key === "includeTags" || key === "includeLinkedDocs") return value ? getHostI18n().t("ai.settings.yes") : getHostI18n().t("ai.settings.no");
  if (key === "url" && typeof value === "string") return formatWebsite(value);
  if (key === "chunkIndex" && typeof value === "number") return getHostI18n().t("ai.tools.segment", { value: String(value) });
  if (key === "chunkChars" && typeof value === "number") return getHostI18n().t("ai.tools.characters", { value: String(value) });
  if (key === "chunkCount" && typeof value === "number") return getHostI18n().t("ai.tools.segments2", { value: String(value) });
  return undefined;
}

export function formatToolArgsPreview(argsPreview: Record<string, unknown> | undefined): string {
  const parts = Object.entries(argsPreview ?? {})
    .map(([key, value]) => {
      const label = ARG_LABELS[key];
      const formatted = label ? formatArgValue(key, value) : undefined;
      return label && formatted ? `${label}：${formatted}` : "";
    })
    .filter(Boolean);
  return parts.length > 0 ? parts.join("；") : getHostI18n().t("ai.tools.requiredInformationIsReady");
}

function safeToolSummary(summary: string | undefined, toolName: string | undefined): string | undefined {
  const text = summary?.replace(/\s+/g, " ").trim();
  if (!text || text.length > 160) return undefined;
  if (toolName && text === toolName) return undefined;
  return text;
}

export function formatToolResultSummary(
  displayName: string,
  outputSummary: string | undefined,
  toolName?: string,
): string {
  return safeToolSummary(outputSummary, toolName) ?? getHostI18n().t("ai.tools.completed", { value: String(displayName) });
}

export function formatToolFailureSummary(
  displayName: string,
  outputSummary: string | undefined,
  toolName?: string,
  errorCode?: string,
): string {
  const safeSummary = safeToolSummary(outputSummary, toolName);
  if (safeSummary) return safeSummary;
  if (errorCode === "invalid_action_args" || errorCode === "invalid_args" || errorCode === "invalid_tool_arguments") {
    return getHostI18n().t("ai.tools.receivedInvalidArguments", { value: String(displayName) });
  }
  if (errorCode === "duplicate_failed_call_blocked" || errorCode === "duplicate_read_call_blocked") {
    return getHostI18n().t("ai.tools.duplicateCallStopped", { value: String(displayName) });
  }
  if (errorCode === "user_rejected" || errorCode === "user_aborted") {
    return getHostI18n().t("ai.tools.cancelled", { value: String(displayName) });
  }
  return getHostI18n().t("ai.tools.incompleteAdjustTheRequestAndTryAgain", { value: String(displayName) });
}

export interface WorkbenchProcessStepStatsInput {
  isToolExecution?: boolean;
  ok?: boolean;
  running?: boolean;
}

export interface WorkbenchProcessState {
  isGenerating: boolean;
  isComplete: boolean;
  doneStatus?: "answer_ready" | "failed" | "cancelled";
}

interface WorkbenchTerminalEventInput {
  type: string;
  status?: "answer_ready" | "failed" | "cancelled";
  code?: string;
  answer?: string;
  message?: string;
}

export function resolveWorkbenchFinalStatus(
  events: readonly WorkbenchTerminalEventInput[],
): "answer_ready" | "failed" | "cancelled" | undefined {
  const pseudoToolMarkupBlocked = events.some((event) =>
    event.type === "error" && event.code === "pseudo_tool_markup_blocked",
  );
  if (pseudoToolMarkupBlocked) return "failed";

  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.type === "done") return event.status;
  }
  return undefined;
}

export function formatWorkbenchProcessStats(
  steps: readonly WorkbenchProcessStepStatsInput[],
  state: WorkbenchProcessState,
): string {
  const toolSteps = steps.filter((step) => step.isToolExecution === true);
  const total = toolSteps.length;
  const succeeded = toolSteps.filter((step) => step.ok === true).length;
  const failed = toolSteps.filter((step) => step.ok === false).length;
  const running = toolSteps.filter((step) => step.running === true).length;

  let outcome: string;
  if (state.isGenerating || running > 0) {
    outcome = getHostI18n().t("ai.tools.running");
  } else if (state.doneStatus === "failed") {
    outcome = getHostI18n().t("ai.tools.failed");
  } else if (state.doneStatus === "cancelled") {
    outcome = getHostI18n().t("notifications.center.delivery.cancelled");
  } else if (state.doneStatus === "answer_ready" && total === 0) {
    outcome = getHostI18n().t("ai.tools.answerCompleteNoTools");
  } else if (state.doneStatus === "answer_ready" && failed === 0 && succeeded === total) {
    outcome = getHostI18n().t("ai.tools.succeeded");
  } else if (total > 0 && failed === total) {
    outcome = getHostI18n().t("ai.tools.failed");
  } else if (total > 0 && failed > 0) {
    outcome = getHostI18n().t("ai.tools.someToolsFailed");
  } else if (!state.isComplete) {
    outcome = getHostI18n().t("ai.tools.stopped");
  } else {
    outcome = failed > 0 && succeeded === 0 ? getHostI18n().t("ai.tools.failed") : getHostI18n().t("ai.tools.succeeded");
  }

  if (total === 0) return outcome;
  return getHostI18n().t("ai.tools.callsSucceededFailed", { value: String(total), detail: String(succeeded), context: String(failed), status: String(outcome) });
}
