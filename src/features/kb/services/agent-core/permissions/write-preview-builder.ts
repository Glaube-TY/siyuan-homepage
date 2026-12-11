import { getHostI18n } from "@/i18n/pluginI18n";
import type { NativeTool } from "../tools/native-tool";
import type { ToolPermissionPreview } from "./tool-preview";
import { isDangerousCommand } from "../../agent-workbench/mcp/mcp-safety";
import { SETTINGS_FIELD_LABELS } from "../../agent-workbench/tools/homepage/homepage-settings-whitelist";
import { getHomepageComponentRouteByPrefix } from "../../agent-workbench/tools/homepage/homepage-agent-business-capabilities";
import { getSiyuanAssetDisplayName, getSiyuanAssetExtension } from "../../agent-workbench/tools/siyuan/contracts/siyuan-asset-manage.contract";

/** Header keys whose values must be redacted in logs/debug/permission previews. */
const SENSITIVE_HEADER_KEYS = new Set([
  "authorization", "cookie", "x-api-key", "x-auth-token", "x-token",
  "api-key", "apikey", "token", "secret", "x-secret", "password",
  "access-token", "access_token", "bearer", "credential", "private_key",
  "x-api-secret", "api_secret",
]);

const HIGH_RISK_NAMES = new Set([
  "delete_doc",
  "delete_blocks",
  "replace_doc_content",
  "memory_manage",
]);

const SAFE_ARG_KEYS = new Set([
  "docId",
  "docIds",
  "blockId",
  "blockIds",
  "targetId",
  "title",
  "name",
  "mode",
  "period",
  "taskId",
  "completed",
  "taskname",
  "categoryTitle",
  "priority",
  "startDate",
  "deadline",
]);

const SENSITIVE_QUERY_KEYS = /(^|[_-])(token|key|api[_-]?key|secret|password|authorization|bearer|cookie|credential|private[_-]?key)([_-]|$)/i;
const SENSITIVE_FIELD_KEYS = /(token|api[_-]?key|secret|password|authorization|bearer|cookie|credential|private[_-]?key)/i;
const ABSOLUTE_PATH_PATTERN = /([A-Za-z]:\\(?:[^\\\s]+\\)*[^\\\s]*|\/(?:home|mnt\/data|data|workspace|Users|var|tmp|opt|root)(?:\/[^\s"'`<>]*)?)/g;
const URL_PATTERN = /\bhttps?:\/\/[^\s"'`<>]+/gi;

function truncateText(value: unknown, max: number): string {
  const text = String(value ?? "");
  return text.length > max ? `${text.slice(0, Math.max(0, max - 3))}...` : text;
}

function redactSensitiveText(value: string): string {
  const protectedUrls: string[] = [];
  let text = value
    .replace(URL_PATTERN, (match) => {
      const index = protectedUrls.push(redactUrlQuery(match)) - 1;
      return `__NB_PREVIEW_URL_${index}__`;
    })
    .replace(/Authorization\s*:\s*Bearer\s+[^\s,;"']+/gi, "Authorization: Bearer [REDACTED]")
    .replace(/\b(token|api_key|apikey|password|secret)=([^&\s]+)/gi, "$1=[REDACTED]")
    .replace(/\b(Bearer)\s+[A-Za-z0-9._~+/-]+=*/gi, "$1 [REDACTED]");

  text = text.replace(ABSOLUTE_PATH_PATTERN, "[path]");
  text = text.replace(/__NB_PREVIEW_URL_(\d+)__/g, (_, rawIndex: string) => protectedUrls[Number(rawIndex)] ?? "");

  return text;
}

function redactUrlQuery(value: string): string {
  try {
    const url = new URL(value);
    for (const key of Array.from(url.searchParams.keys())) {
      if (SENSITIVE_QUERY_KEYS.test(key)) url.searchParams.set(key, "[REDACTED]");
    }
    return url.toString().replace(/%5BREDACTED%5D/gi, "[REDACTED]");
  } catch {
    return value.replace(/([?&][^=\s&]*(?:token|key|password|secret|authorization|cookie)[^=\s&]*=)[^&\s]+/gi, "$1[REDACTED]");
  }
}

function sanitizePreviewText(value: unknown, max: number): string {
  return truncateText(redactSensitiveText(String(value ?? "")), max);
}

function redactSensitiveObject(
  value: unknown,
  options: { depth?: number; maxDepth?: number; maxArray?: number; maxString?: number } = {},
): unknown {
  const depth = options.depth ?? 0;
  const maxDepth = options.maxDepth ?? 2;
  const maxArray = options.maxArray ?? 5;
  const maxString = options.maxString ?? 120;

  if (depth > maxDepth) return "[已省略]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return sanitizePreviewText(value, maxString);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    const out = value.slice(0, maxArray).map((item) => redactSensitiveObject(item, { ...options, depth: depth + 1 }));
    if (value.length > maxArray) out.push(getHostI18n().t("ai.chat.andMore", { value: String(value.length - maxArray) }));
    return out;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_FIELD_KEYS.test(key) || SENSITIVE_HEADER_KEYS.has(key.toLowerCase())) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = redactSensitiveObject(child, { ...options, depth: depth + 1 });
      }
    }
    return out;
  }
  return "[unknown]";
}

function compactPreviewValue(value: unknown): unknown {
  if (typeof value === "string") {
    return sanitizePreviewText(value, 120);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 5).map(compactPreviewValue);
  }
  if (typeof value === "number" || typeof value === "boolean" || value == null) {
    return value;
  }
  return redactSensitiveObject(value);
}

function compactValue(value: unknown): unknown {
  return compactPreviewValue(value);
}

function countArray(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}

function formatIdList(value: unknown, max = 5): string {
  if (!Array.isArray(value)) return "";
  const ids = value.map((item) => typeof item === "string" ? item : "").filter(Boolean);
  const head = ids.slice(0, max).map((id) => sanitizePreviewText(id, 80)).join("、");
  return ids.length > max ? getHostI18n().t("ai.chat.andMore2", { value: String(head), detail: String(ids.length - max) }) : head;
}

function formatTitleList(value: unknown, max = 5): string {
  if (!Array.isArray(value)) return "";
  const titles = value.map((item) => typeof item === "string" ? item : "").filter(Boolean);
  const head = titles.slice(0, max).map((title) => sanitizePreviewText(title, 80)).join("、");
  return titles.length > max ? getHostI18n().t("ai.chat.andMore2", { value: String(head), detail: String(titles.length - max) }) : head;
}

function makePreview(params: {
  tool: NativeTool;
  title?: string;
  readOnly?: boolean;
  risk?: ToolPermissionPreview["risk"];
  argsPreview?: Record<string, unknown>;
  operationLabel?: string;
  targetSummary?: string;
  impactSummary?: string;
  riskReason?: string;
  warnings?: string[];
  missingPreviewReason?: string;
  sections?: Array<{ label: string; value: string }>;
  summary?: string;
}): ToolPermissionPreview {
  const summary = params.summary ?? [
    params.operationLabel ? getHostI18n().t("ai.chat.action", { value: String(params.operationLabel) }) : "",
    params.targetSummary ? getHostI18n().t("ai.chat.target", { value: String(params.targetSummary) }) : "",
    params.impactSummary ? getHostI18n().t("ai.chat.impact", { value: String(params.impactSummary) }) : "",
  ].filter(Boolean).join("\n");

  return {
    toolName: params.tool.name,
    title: params.title ?? params.operationLabel ?? params.tool.title,
    readOnly: params.readOnly ?? false,
    risk: params.risk ?? "medium",
    argsPreview: params.argsPreview ?? {},
    summary: summary || undefined,
    operationLabel: params.operationLabel,
    targetSummary: params.targetSummary,
    impactSummary: params.impactSummary,
    riskReason: params.riskReason,
    warnings: params.warnings,
    missingPreviewReason: params.missingPreviewReason,
    sections: params.sections,
  };
}

function buildUpdateAttributeViewCellPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const databaseId = typeof args.databaseId === "string" ? args.databaseId : "";
  const rowId = typeof args.rowId === "string" ? args.rowId : "";
  const keyId = typeof args.keyId === "string" ? args.keyId : "";
  const valueText = typeof args.valueText === "string" ? args.valueText : "";
  const valueTypeHint = typeof args.valueTypeHint === "string" ? args.valueTypeHint : "";
  const expectedFieldName = typeof args.expectedFieldName === "string" ? args.expectedFieldName : "";
  const updates = Array.isArray(args.updates) ? args.updates : [];
  const aiSummary = typeof args.summary === "string" ? args.summary : "";

  const argsPreview: Record<string, unknown> = { databaseId };
  const parts: string[] = [];

  if (aiSummary) {
    parts.push(getHostI18n().t("ai.chat.agentNote", { value: String(aiSummary) }));
  }
  parts.push(getHostI18n().t("ai.chat.database", { value: String(databaseId) }));

  // 批量模式
  if (updates.length > 0) {
    parts.push(getHostI18n().t("ai.chat.actionUpdateMultipleDatabaseCells"));
    parts.push(getHostI18n().t("ai.chat.cellsToUpdate", { value: String(updates.length) }));
    argsPreview.updateCount = updates.length;

    // 显示前 5 条更新预览
    const previewItems = updates.slice(0, 5);
    for (let i = 0; i < previewItems.length; i++) {
      const item = previewItems[i];
      if (item && typeof item === "object") {
        const itemRowId = typeof item.rowId === "string" ? item.rowId : "";
        const itemKeyId = typeof item.keyId === "string" ? item.keyId : "";
        const itemFieldName = typeof item.expectedFieldName === "string" ? item.expectedFieldName : "";
        const itemValueText = typeof item.valueText === "string" ? item.valueText : "";
        const displayValue = sanitizePreviewText(itemValueText, 80);
        parts.push(`[${i + 1}] rowId=${itemRowId}, keyId=${itemKeyId}${itemFieldName ? `, fieldName=${itemFieldName}` : ""}, value=${displayValue}`);
      }
    }

    if (updates.length > 5) {
      parts.push(getHostI18n().t("ai.chat.andMore", { value: String(updates.length - 5) }));
    }
  } else {
    // 单个模式
    parts.push(getHostI18n().t("ai.chat.actionUpdateDatabaseCell"));
    argsPreview.rowId = rowId;
    argsPreview.keyId = keyId;
    parts.push(getHostI18n().t("ai.chat.rowId", { value: String(rowId) }));
    parts.push(getHostI18n().t("ai.chat.fieldId", { value: String(keyId) }));
    if (expectedFieldName) {
      argsPreview.expectedFieldName = expectedFieldName;
      parts.push(getHostI18n().t("ai.chat.field", { value: String(expectedFieldName) }));
    }
    if (valueTypeHint) {
      argsPreview.valueTypeHint = valueTypeHint;
      parts.push(getHostI18n().t("ai.chat.valueType", { value: String(valueTypeHint) }));
    }
    const displayValue = sanitizePreviewText(valueText, 160);
    argsPreview.valueText = displayValue;
    parts.push(getHostI18n().t("ai.chat.newValue", { value: String(displayValue) }));
  }

  const missing: string[] = [];
  if (!expectedFieldName && updates.length === 0) missing.push(getHostI18n().t("ai.chat.fieldName"));
  if (!Array.isArray(args.expectedTitles) && !args.expectedTitle) missing.push(getHostI18n().t("ai.chat.rowTitle"));

  return makePreview({
    tool,
    risk: "medium",
    argsPreview,
    operationLabel: updates.length > 0 ? getHostI18n().t("ai.chat.updateMultipleDatabaseCells") : getHostI18n().t("ai.chat.updateDatabaseCell"),
    targetSummary: expectedFieldName ? getHostI18n().t("ai.chat.databaseField", { value: String(databaseId), detail: String(expectedFieldName) }) : getHostI18n().t("ai.chat.database2", { value: String(databaseId) }),
    impactSummary: updates.length > 0 ? getHostI18n().t("ai.chat.updateCellsPreviewShowsTheFirst", { value: String(updates.length), detail: String(Math.min(5, updates.length)) }) : getHostI18n().t("ai.chat.updateFieldInRow", { value: String(rowId || "未提供"), detail: String(expectedFieldName || keyId || "未提供") }),
    missingPreviewReason: missing.length > 0 ? getHostI18n().t("ai.chat.missingVerifyTheIdsAgainstTheReadResults", { value: String(missing.join("/")) }) : undefined,
    sections: [
      { label: getHostI18n().t("ai.permission.databaseId"), value: databaseId || getHostI18n().t("ai.chat.notSpecified") },
      { label: updates.length > 0 ? getHostI18n().t("ai.permission.updatePreview") : getHostI18n().t("ai.permission.cell"), value: parts.join("\n") },
    ],
    summary: parts.join("\n"),
  });
}

function buildAddAttributeViewKeyPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const databaseId = typeof args.databaseId === "string" ? args.databaseId : "";
  const keyName = typeof args.keyName === "string" ? args.keyName : "";
  const keyType = typeof args.keyType === "string" ? args.keyType : "text";
  const previousKeyId = typeof args.previousKeyId === "string" ? args.previousKeyId : "";
  const aiSummary = typeof args.summary === "string" ? args.summary : "";

  const argsPreview: Record<string, unknown> = { databaseId, keyName, keyType };
  const parts: string[] = [getHostI18n().t("ai.chat.actionAddDatabaseField")];

  if (aiSummary) {
    parts.push(getHostI18n().t("ai.chat.agentNote", { value: String(aiSummary) }));
  }
  parts.push(getHostI18n().t("ai.chat.database", { value: String(databaseId) }));
  parts.push(getHostI18n().t("ai.chat.field", { value: String(keyName) }));
  parts.push(getHostI18n().t("ai.chat.fieldType", { value: String(keyType) }));
  if (previousKeyId) {
    argsPreview.previousKeyId = previousKeyId;
    parts.push(getHostI18n().t("ai.chat.insertAfter", { value: String(previousKeyId) }));
  }

  return makePreview({
    tool,
    risk: "medium",
    argsPreview,
    operationLabel: getHostI18n().t("ai.chat.addDatabaseField"),
    targetSummary: getHostI18n().t("ai.chat.database2", { value: String(databaseId) }),
    impactSummary: getHostI18n().t("ai.chat.addField", { value: String(keyName || "未提供"), detail: String(keyType) }),
    summary: parts.join("\n"),
  });
}

function buildAddAttributeViewRowsPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const databaseId = typeof args.databaseId === "string" ? args.databaseId : "";
  const databaseBlockId = typeof args.databaseBlockId === "string" ? args.databaseBlockId : "";
  const blockIds = Array.isArray(args.blockIds) ? args.blockIds : [];
  const detachedRows = Array.isArray(args.detachedRows) ? args.detachedRows : [];
  const defaultValues = args.defaultValues && typeof args.defaultValues === "object" ? args.defaultValues as Record<string, unknown> : {};
  const blockIdCount = countArray(args.blockIds);
  const detachedRowCount = countArray(args.detachedRows);
  const viewID = typeof args.viewID === "string" ? args.viewID : "";
  const groupID = typeof args.groupID === "string" ? args.groupID : "";
  const previousID = typeof args.previousID === "string" ? args.previousID : "";
  const ignoreDefaultFill = typeof args.ignoreDefaultFill === "boolean" ? args.ignoreDefaultFill : false;
  const aiSummary = typeof args.summary === "string" ? args.summary : "";

  const argsPreview: Record<string, unknown> = { databaseId };
  const parts: string[] = [getHostI18n().t("ai.chat.actionAddDatabaseRows")];

  if (aiSummary) {
    parts.push(getHostI18n().t("ai.chat.agentNote", { value: String(aiSummary) }));
  }
  parts.push(getHostI18n().t("ai.chat.database", { value: String(databaseId) }));

  if (databaseBlockId) {
    argsPreview.databaseBlockId = databaseBlockId;
    parts.push(getHostI18n().t("ai.chat.databaseBlockId", { value: String(databaseBlockId) }));
  }

  if (blockIds.length > 0) {
    argsPreview.blockIdCount = blockIds.length;
    parts.push(getHostI18n().t("ai.chat.linkedBlocks", { value: String(blockIds.length) }));
  }

  if (detachedRows.length > 0) {
    argsPreview.detachedRowCount = detachedRows.length;
    parts.push(getHostI18n().t("ai.chat.unlinkedRows", { value: String(detachedRows.length) }));
    // 标题预览，最多 5 条
    const titles = detachedRows
      .slice(0, 5)
      .map((r: any) => typeof r?.title === "string" ? r.title : "")
      .filter(Boolean);
    if (titles.length > 0) {
      parts.push(getHostI18n().t("ai.chat.titlePreview", { value: String(titles.join("、")) }));
    }
    // 字段预览
    const firstRow = detachedRows[0];
    if (firstRow && typeof firstRow === "object" && firstRow.values) {
      const fieldNames = Object.keys(firstRow.values);
      if (fieldNames.length > 0) {
        parts.push(getHostI18n().t("ai.chat.fields", { value: String(fieldNames.join("、")) }));
      }
    }
  }

  if (viewID) {
    argsPreview.viewID = viewID;
    parts.push(getHostI18n().t("ai.chat.viewId", { value: String(viewID) }));
  }
  if (groupID) {
    argsPreview.groupID = groupID;
  }
  if (previousID) {
    argsPreview.previousID = previousID;
  }
  if (ignoreDefaultFill) {
    argsPreview.ignoreDefaultFill = true;
  }

  if (Object.keys(defaultValues).length > 0) {
    const fieldNames = Object.keys(defaultValues);
    argsPreview.defaultFieldCount = fieldNames.length;
    parts.push(getHostI18n().t("ai.chat.fieldsWithDefaultValues", { value: String(fieldNames.join("、")) }));
  }

  return makePreview({
    tool,
    risk: "medium",
    argsPreview,
    operationLabel: getHostI18n().t("ai.chat.addDatabaseRows"),
    targetSummary: getHostI18n().t("ai.chat.database2", { value: String(databaseId) }),
    impactSummary: getHostI18n().t("ai.chat.addRowsLinkedBlocksStandalone", { value: String(blockIdCount + detachedRowCount), detail: String(blockIdCount), context: String(detachedRowCount) }),
    sections: [
      { label: getHostI18n().t("ai.permission.rows"), value: getHostI18n().t("ai.chat.linkedBlocksStandaloneRows", { value: String(blockIds.length), detail: String(detachedRows.length) }) },
      { label: getHostI18n().t("ai.permission.titlePreview"), value: detachedRows.length > 0 ? formatTitleList(detachedRows.map((row: any) => row?.title), 5) || getHostI18n().t("ai.chat.notSpecified") : getHostI18n().t("ai.chat.notSpecified") },
      { label: getHostI18n().t("ai.permission.fieldNamePreview"), value: Object.keys(defaultValues).length > 0 ? Object.keys(defaultValues).slice(0, 10).join("、") : getHostI18n().t("ai.chat.notSpecified") },
    ],
    summary: parts.join("\n"),
  });
}

function buildRemoveAttributeViewKeyPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const databaseId = typeof args.databaseId === "string" ? args.databaseId : "";
  const keyId = typeof args.keyId === "string" ? args.keyId : "";
  const removeRelationDest = typeof args.removeRelationDest === "boolean" ? args.removeRelationDest : false;
  const expectedKeyName = typeof args.expectedKeyName === "string" ? args.expectedKeyName : "";
  const aiSummary = typeof args.summary === "string" ? args.summary : "";

  const argsPreview: Record<string, unknown> = { databaseId, keyId, removeRelationDest };
  const parts: string[] = [getHostI18n().t("ai.chat.actionDeleteDatabaseField")];

  if (aiSummary) {
    parts.push(getHostI18n().t("ai.chat.agentNote", { value: String(aiSummary) }));
  }
  parts.push(getHostI18n().t("ai.chat.database", { value: String(databaseId) }));
  parts.push(getHostI18n().t("ai.chat.fieldId", { value: String(keyId) }));
  if (expectedKeyName) {
    argsPreview.expectedKeyName = expectedKeyName;
    parts.push(getHostI18n().t("ai.chat.field", { value: String(expectedKeyName) }));
  }
  parts.push(getHostI18n().t("ai.chat.deleteLinkedTargets", { value: String(removeRelationDest ? "是" : "否") }));
  parts.push(getHostI18n().t("ai.chat.deletingTheFieldRemovesItsValuesFromAllRows"));

  return makePreview({
    tool,
    risk: "high",
    argsPreview,
    operationLabel: getHostI18n().t("ai.permission.deleteDatabaseField"),
    targetSummary: expectedKeyName ? getHostI18n().t("ai.chat.databaseField", { value: String(databaseId), detail: String(expectedKeyName) }) : getHostI18n().t("ai.chat.databaseField", { value: String(databaseId), detail: String(keyId) }),
    impactSummary: getHostI18n().t("ai.chat.removesTheFieldAndAllItsValues"),
    riskReason: getHostI18n().t("ai.chat.agentCannotUndoThisFieldDeletionAutomatically"),
    warnings: [getHostI18n().t("ai.chat.deletingTheFieldRemovesItsValuesFromAllRows2"), getHostI18n().t("ai.chat.deleteLinkedTargets2", { value: String(removeRelationDest ? "是" : "否") })],
    summary: parts.join("\n"),
  });
}

function buildRemoveAttributeViewRowsPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const databaseId = typeof args.databaseId === "string" ? args.databaseId : "";
  const rowIds = Array.isArray(args.rowIds) ? args.rowIds : [];
  const expectedTitles = Array.isArray(args.expectedTitles) ? args.expectedTitles : [];
  const aiSummary = typeof args.summary === "string" ? args.summary : "";

  const argsPreview: Record<string, unknown> = { databaseId, rowCount: rowIds.length };
  const parts: string[] = [getHostI18n().t("ai.chat.actionDeleteDatabaseRows")];

  if (aiSummary) {
    parts.push(getHostI18n().t("ai.chat.agentNote", { value: String(aiSummary) }));
  }
  parts.push(getHostI18n().t("ai.chat.database", { value: String(databaseId) }));
  parts.push(getHostI18n().t("ai.chat.rowsToDelete", { value: String(rowIds.length) }));

  // 显示 rowId 预览，最多 5 个
  const rowIdPreview = rowIds.slice(0, 5).map((id) => typeof id === "string" ? id : "").filter(Boolean);
  if (rowIdPreview.length > 0) {
    argsPreview.rowIds = rowIdPreview;
    parts.push(getHostI18n().t("ai.chat.rowIds", { value: String(rowIdPreview.join("、")) }));
  }

  // 显示标题预览
  if (expectedTitles.length > 0) {
    const titlePreview = expectedTitles.slice(0, 5).filter(Boolean);
    if (titlePreview.length > 0) {
      argsPreview.expectedTitles = titlePreview;
      parts.push(getHostI18n().t("ai.chat.titles", { value: String(titlePreview.join("、")) }));
    }
  }

  parts.push(getHostI18n().t("ai.chat.deletingRowsRemovesTheirFieldValues"));

  return makePreview({
    tool,
    risk: "high",
    argsPreview,
    operationLabel: getHostI18n().t("ai.permission.deleteDatabaseRows"),
    targetSummary: getHostI18n().t("ai.chat.database2", { value: String(databaseId) }),
    impactSummary: getHostI18n().t("ai.chat.deleteRowsAndTheirFieldValues", { value: String(rowIds.length) }),
    riskReason: getHostI18n().t("ai.chat.agentCannotUndoThisRowDeletionAutomatically"),
    warnings: [getHostI18n().t("ai.chat.deletingRowsRemovesTheirFieldValues2")],
    missingPreviewReason: expectedTitles.length === 0 && rowIds.length > 0 ? getHostI18n().t("ai.chat.onlyRowidWasProvidedVerifyItAgainstTheRead") : undefined,
    sections: [
      { label: getHostI18n().t("ai.permission.rowId"), value: formatIdList(rowIds, 5) || getHostI18n().t("ai.chat.notSpecified") },
      { label: getHostI18n().t("ai.permission.titlePreview"), value: formatTitleList(expectedTitles, 5) || getHostI18n().t("ai.chat.notSpecified") },
    ],
    summary: parts.join("\n"),
  });
}

function buildClearAttributeViewCellPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const databaseId = typeof args.databaseId === "string" ? args.databaseId : "";
  const rowId = typeof args.rowId === "string" ? args.rowId : "";
  const keyId = typeof args.keyId === "string" ? args.keyId : "";
  const expectedFieldName = typeof args.expectedFieldName === "string" ? args.expectedFieldName : "";
  const aiSummary = typeof args.summary === "string" ? args.summary : "";

  const argsPreview: Record<string, unknown> = { databaseId, rowId, keyId };
  const parts: string[] = [getHostI18n().t("ai.chat.actionClearDatabaseCell")];

  if (aiSummary) {
    parts.push(getHostI18n().t("ai.chat.agentNote", { value: String(aiSummary) }));
  }
  parts.push(getHostI18n().t("ai.chat.database", { value: String(databaseId) }));
  parts.push(getHostI18n().t("ai.chat.rowId", { value: String(rowId) }));
  parts.push(getHostI18n().t("ai.chat.fieldId", { value: String(keyId) }));
  if (expectedFieldName) {
    argsPreview.expectedFieldName = expectedFieldName;
    parts.push(getHostI18n().t("ai.chat.field", { value: String(expectedFieldName) }));
  }
  parts.push(getHostI18n().t("ai.chat.writesTheEmptyValueForThisFieldType"));
  parts.push(getHostI18n().t("ai.chat.clearingResetsTheCellValue"));

  return makePreview({
    tool,
    risk: "medium",
    argsPreview,
    operationLabel: getHostI18n().t("ai.chat.clearDatabaseCell"),
    targetSummary: expectedFieldName ? getHostI18n().t("ai.chat.databaseRowField", { value: String(databaseId), detail: String(rowId), context: String(expectedFieldName) }) : getHostI18n().t("ai.chat.databaseRowField", { value: String(databaseId), detail: String(rowId), context: String(keyId) }),
    impactSummary: getHostI18n().t("ai.chat.resetsTheCellValueWithoutDeletingTheField"),
    riskReason: getHostI18n().t("ai.chat.clearingResetsTheCellValue2"),
    summary: parts.join("\n"),
  });
}

const TASK_DIARY_WRITE_TOOLS = new Set([
  "manage_diary_structure",
  "manage_diary_task",
  "manage_diary_record",
  "manage_diary_review",
]);

function buildSkillInstallPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const source = typeof args.source === "string" ? sanitizePreviewText(args.source, 220) : "";
  const targetSkillId = typeof args.targetSkillId === "string" ? args.targetSkillId : getHostI18n().t("ai.chat.generated");
  return makePreview({
    tool,
    title: getHostI18n().t("ai.permission.installExternalSkill"),
    risk: "medium",
    argsPreview: { source, targetSkillId },
    operationLabel: getHostI18n().t("ai.permission.installExternalSkill"),
    targetSummary: `notebrain/skills/installed/${targetSkillId}`,
    impactSummary: getHostI18n().t("ai.chat.downloadsAndExtractsTheSkillIntoNotebrainAndUpdates"),
    riskReason: getHostI18n().t("ai.chat.onlyInstallSkillsFromASourceYouTrust"),
    summary: [
      getHostI18n().t("ai.chat.source", { value: String(source) }),
      getHostI18n().t("ai.chat.destinationNotebrainSkillsInstalled", { value: String(targetSkillId) }),
      getHostI18n().t("ai.chat.downloadsAndExtractsTheSkillIntoNotebrainAndUpdates2"),
      getHostI18n().t("ai.chat.ifTheSkillRequiresAKeyOrEnvironmentVariables"),
    ].join("\n"),
  });
}

function buildSkillMaintenancePreview(tool: NativeTool, args: Record<string, unknown>, actionHint?: string): ToolPermissionPreview {
  const id = typeof args.id === "string" ? args.id : "";
  const isReindex = actionHint === "reindex";
  return makePreview({
    tool,
    title: isReindex ? getHostI18n().t("ai.settings.rebuildExternalSkillIndex") : getHostI18n().t("ai.permission.disableExternalSkill"),
    risk: "medium",
    argsPreview: isReindex ? {} : { id },
    operationLabel: isReindex ? getHostI18n().t("ai.settings.rebuildExternalSkillIndex") : getHostI18n().t("ai.permission.disableExternalSkill"),
    targetSummary: isReindex ? "notebrain/skills/index.json" : `Skill ${id || getHostI18n().t("ai.chat.notSpecified")}`,
    impactSummary: isReindex
      ? getHostI18n().t("ai.chat.scansInstalledSkillMdFilesAndRewritesSkillsIndex")
      : getHostI18n().t("ai.chat.marksTheSkillDisabledAndKeepsItsFiles"),
    summary: isReindex
      ? getHostI18n().t("ai.chat.scansNotebrainSkillsInstalledForSkillMdFilesAnd")
      : getHostI18n().t("ai.chat.marksSkillDisabledAndKeepsItsFiles", { value: String(id) }),
  });
}

function buildNotebrainFileWritePreview(
  tool: NativeTool,
  args: Record<string, unknown>,
  actionHint?: string,
): ToolPermissionPreview {
  const path = typeof args.path === "string" ? sanitizePreviewText(args.path, 180) : "";
  const content = typeof args.content === "string" ? args.content : "";
  const isDelete = actionHint === "delete_path";
  const overwrite = args.overwrite === true || args.createOnly === false;
  return makePreview({
    tool,
    title: isDelete ? getHostI18n().t("ai.permission.deleteNotebrainPath") : getHostI18n().t("ai.permission.writeNotebrainFile"),
    risk: isDelete ? "high" : "medium",
    argsPreview: isDelete ? { path } : { path, chars: content.length },
    operationLabel: isDelete ? getHostI18n().t("ai.chat.deleteANotebrainWorkspacePath") : getHostI18n().t("ai.chat.writeToANotebrainFile"),
    targetSummary: getHostI18n().t("ai.chat.notebrainPath", { value: String(path || "未提供") }),
    impactSummary: isDelete ? getHostI18n().t("ai.chat.deletesThisWorkspacePath") : getHostI18n().t("ai.chat.writeCharacters", { value: String(content.length), detail: String(overwrite ? "，可能覆盖现有文件" : "") }),
    riskReason: isDelete ? getHostI18n().t("ai.chat.agentCannotUndoFileAndDirectoryDeletionAutomatically") : undefined,
    warnings: isDelete ? [getHostI18n().t("ai.chat.deletingAnItemFromTheNotebrainWorkspaceIsA")] : undefined,
    sections: [
      { label: getHostI18n().t("ai.permission.workspacePath"), value: path || getHostI18n().t("ai.chat.notSpecified") },
      { label: getHostI18n().t("ai.permission.contentLength"), value: isDelete ? getHostI18n().t("ai.chat.notApplicable") : String(content.length) },
      { label: getHostI18n().t("ai.permission.overwrite"), value: isDelete ? getHostI18n().t("ai.chat.notApplicable") : (overwrite ? getHostI18n().t("ai.chat.mayOverwrite") : getHostI18n().t("ai.chat.usesTheToolArguments")) },
    ],
    summary: isDelete
      ? getHostI18n().t("ai.chat.deleteThisNotebrainPath", { value: String(path) })
      : getHostI18n().t("ai.chat.writeCharactersTo", { value: String(path), detail: String(content.length) }),
  });
}

function buildMcpToolPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const meta = (tool as NativeTool & { meta?: Record<string, unknown> }).meta;
  const serverId = typeof meta?.serverId === "string" ? meta.serverId : "";
  const originalName = typeof meta?.originalName === "string" ? meta.originalName : tool.name;
  const argsSummary = redactSensitiveObject(args, { maxDepth: 2, maxArray: 5, maxString: 120 });
  return makePreview({
    tool,
    title: getHostI18n().t("ai.permission.callMcpTool"),
    risk: tool.riskLevel ?? "medium",
    argsPreview: {
      serverId,
      toolName: originalName,
      argumentsPreview: argsSummary,
    },
    operationLabel: getHostI18n().t("ai.chat.callExternalMcpTool"),
    targetSummary: `${serverId || getHostI18n().t("ai.chat.unknownServer")} / ${originalName}`,
    impactSummary: getHostI18n().t("ai.chat.sendsRedactedArgumentsToTheExternalMcpServer"),
    riskReason: getHostI18n().t("ai.chat.theExternalMcpToolRequiresMediumRiskConfirmation"),
    warnings: [getHostI18n().t("ai.chat.theExternalMcpToolRequiresMediumRiskConfirmation")],
    sections: [
      { label: "MCP Server", value: serverId || getHostI18n().t("ai.chat.notSpecified") },
      { label: getHostI18n().t("ai.permission.originalToolName"), value: originalName },
      { label: getHostI18n().t("ai.permission.argumentSummaryRedacted"), value: JSON.stringify(argsSummary, null, 2) },
    ],
    summary: [
      `MCP Server：${serverId}`,
      getHostI18n().t("ai.chat.mcpTool", { value: String(originalName) }),
      getHostI18n().t("ai.chat.externalMcpAnnotationsDoNotWaiveConfirmation"),
    ].join("\n"),
  });
}

function buildMcpManagementPreview(tool: NativeTool, args: Record<string, unknown>, actionHint?: string): ToolPermissionPreview {
  if (actionHint === "save_server") {
    const server = args.server && typeof args.server === "object" ? args.server as Record<string, unknown> : {};
    const id = typeof server.id === "string" ? server.id : "";
    const transport = typeof server.transport === "string" ? server.transport : "";
    const title = typeof server.title === "string" ? server.title : id;
    const enabled = typeof server.enabled === "boolean" ? server.enabled : true;
    const command = transport === "stdio" && typeof server.command === "string" ? server.command : undefined;
    const url = transport !== "stdio" && typeof server.url === "string" ? server.url : undefined;
    const argsList = Array.isArray(server.args) ? server.args.filter((a): a is string => typeof a === "string") : [];
    const auth = server.auth && typeof server.auth === "object" ? server.auth as Record<string, unknown> : undefined;
    const authType = auth ? String(auth.type ?? "none") : undefined;
    const hasBearerToken = auth ? !!auth.bearerToken : false;
    const hasApiKey = auth ? !!auth.apiKey : false;
    const headerKeys = auth?.headers && typeof auth.headers === "object" ? Object.keys(auth.headers as Record<string, unknown>) : [];
    const envKeys = server.env && typeof server.env === "object" ? Object.keys(server.env as Record<string, unknown>) : [];
    const safeEndpoint = sanitizePreviewText(command ?? url ?? "", 220);
    const safeArgsPreview = argsList.length > 0 ? argsList.map((a) => sanitizePreviewText(a, 120)).slice(0, 10) : undefined;
    const highRiskCommand = transport === "stdio" && command
      ? isDangerousCommand(command, argsList).hardDeny
      : false;
    return makePreview({
      tool,
      title: getHostI18n().t("ai.permission.saveMcpServerConfiguration"),
      risk: highRiskCommand ? "high" : "medium",
      argsPreview: {
        id,
        title,
        transport,
        enabled,
        ...(command !== undefined ? { command: safeEndpoint } : {}),
        ...(safeArgsPreview !== undefined ? { argsPreview: safeArgsPreview } : {}),
        ...(url !== undefined ? { url: safeEndpoint } : {}),
        ...(authType ? { authType, hasBearerToken, hasApiKey, headerKeys } : {}),
        ...(envKeys.length > 0 ? { envKeys } : {}),
      },
      operationLabel: getHostI18n().t("ai.permission.saveMcpServerConfiguration"),
      targetSummary: `Server ${title || id || getHostI18n().t("ai.chat.notSpecified")}`,
      impactSummary: getHostI18n().t("ai.chat.savesTheServerConfigurationSyncMayExposeNewExternal"),
      riskReason: highRiskCommand ? getHostI18n().t("ai.chat.aSafetyRuleFlaggedTheStdioCommandOrArguments") : getHostI18n().t("ai.chat.thisChangesTheSourceOfExternalMcpTools"),
      warnings: highRiskCommand ? [getHostI18n().t("ai.chat.theHighRiskStdioCommandWasBlocked")] : undefined,
      sections: [
        { label: "Server", value: `id=${id || getHostI18n().t("ai.chat.notSpecified")}\ntitle=${title || getHostI18n().t("ai.chat.notSpecified")}\nenabled=${enabled}` },
        { label: "Transport", value: transport || getHostI18n().t("ai.chat.notSpecified") },
        { label: transport === "stdio" ? "stdio command" : "URL endpoint", value: safeEndpoint || getHostI18n().t("ai.chat.notSpecified") },
        ...(safeArgsPreview !== undefined ? [{ label: getHostI18n().t("ai.permission.argumentPreview"), value: safeArgsPreview.join("\n") }] : []),
        { label: getHostI18n().t("ai.permission.authentication"), value: `${authType ?? "none"}\nBearer Token：${hasBearerToken ? getHostI18n().t("widget.media.configured") : getHostI18n().t("widget.tasks.none")}\nAPI Key：${hasApiKey ? getHostI18n().t("widget.media.configured") : getHostI18n().t("widget.tasks.none")}\nHeader Keys：${headerKeys.join(", ") || getHostI18n().t("widget.tasks.none")}\nEnv Keys：${envKeys.join(", ") || getHostI18n().t("widget.tasks.none")}` },
      ],
      summary: [
        `Server：${title || id}`,
        getHostI18n().t("ai.chat.transport", { value: String(transport) }),
        safeEndpoint ? getHostI18n().t("ai.chat.endpoint", { value: String(safeEndpoint) }) : getHostI18n().t("ai.chat.endpointNotSpecified"),
        authType && authType !== "none" ? getHostI18n().t("ai.chat.authentication", { value: String(authType) }) : getHostI18n().t("ai.chat.authenticationNone"),
        hasBearerToken ? getHostI18n().t("ai.chat.includesBearerToken") : "",
        hasApiKey ? getHostI18n().t("ai.chat.includesApiKey") : "",
        headerKeys.length > 0 ? getHostI18n().t("ai.chat.extraHeaders", { value: String(headerKeys.join(", ")) }) : "",
        envKeys.length > 0 ? getHostI18n().t("ai.chat.environmentVariables", { value: String(envKeys.join(", ")) }) : "",
        getHostI18n().t("ai.chat.writesNotebrainMcpServersJsonSyncToolsListBefore"),
      ].filter(Boolean).join("\n"),
    });
  }

  if (actionHint === "delete_server") {
    const serverId = typeof args.serverId === "string" ? args.serverId : "";
    const title = typeof args.title === "string" ? args.title : undefined;
    const transport = typeof args.transport === "string" ? args.transport : undefined;
    const isDisposable = serverId.startsWith("nb-agent-temp-mcp-");
    return makePreview({
      tool,
      title: getHostI18n().t("ai.permission.deleteMcpServerConfiguration"),
      risk: isDisposable ? "medium" : "high",
      argsPreview: {
        serverId,
        ...(title !== undefined ? { title } : {}),
        ...(transport !== undefined ? { transport } : {}),
      },
      operationLabel: getHostI18n().t("ai.permission.deleteMcpServerConfiguration"),
      targetSummary: `Server ${serverId}`,
      impactSummary: getHostI18n().t("ai.chat.permanentlyRemovesTheServerConfigurationAndLeavesTheSynced"),
      riskReason: isDisposable ? undefined : getHostI18n().t("ai.chat.deletingARegularServerMayDisruptWorkflows"),
      warnings: isDisposable
        ? undefined
        : [getHostI18n().t("ai.chat.deletingARegularServerCanAffectTheExistingTool"), getHostI18n().t("ai.chat.useMcpManageCleanupStaleToolsToClearStale")],
      sections: [
        { label: "Server ID", value: serverId || getHostI18n().t("ai.chat.notSpecified") },
        ...(title !== undefined ? [{ label: "Title", value: title }] : []),
        ...(transport !== undefined ? [{ label: "Transport", value: transport }] : []),
        { label: getHostI18n().t("widget.viz.type"), value: isDisposable ? getHostI18n().t("ai.chat.disposableTestServer") : getHostI18n().t("ai.chat.regularServer") },
      ],
      summary: [
        `Server ID：${serverId || getHostI18n().t("ai.chat.notSpecified")}`,
        title ? `Title：${title}` : "",
        transport ? `Transport：${transport}` : "",
        isDisposable ? getHostI18n().t("ai.chat.thisIsADisposableServerCreatedForTheCurrent") : getHostI18n().t("ai.chat.thisIsARegularServerVerifyTheImpactBefore"),
        getHostI18n().t("ai.chat.useMcpManageCleanupStaleToolsToClearStale2"),
      ].filter(Boolean).join("\n"),
    });
  }

  const serverId = typeof args.serverId === "string" && args.serverId.trim() ? args.serverId.trim() : getHostI18n().t("ai.chat.allEnabled");
  return makePreview({
    tool,
    title: getHostI18n().t("ai.permission.syncMcpToolIndex"),
    risk: "medium",
    argsPreview: { serverId },
    operationLabel: getHostI18n().t("ai.permission.syncMcpToolIndex"),
    targetSummary: `Server ${serverId}`,
    impactSummary: getHostI18n().t("ai.chat.callsToolsListAndRewritesNotebrainMcpToolIndex"),
    riskReason: getHostI18n().t("ai.chat.syncChangesWhichMcpToolsAreVisibleInLater"),
    sections: [
      { label: getHostI18n().t("ai.permission.targetServer"), value: serverId },
      { label: getHostI18n().t("ai.permission.impact2"), value: getHostI18n().t("ai.chat.connectsToTheMcpServerToUpdateItsTool") },
    ],
    summary: [
      getHostI18n().t("ai.chat.targetServer", { value: String(serverId) }),
      getHostI18n().t("ai.chat.connectsToTheExternalMcpServerCallsToolsList"),
      getHostI18n().t("ai.chat.syncDoesNotCallIndividualTools"),
    ].join("\n"),
  });
}

function buildManageDiaryStructurePreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const operation = typeof args.operation === "string" ? args.operation : "unknown";

  if (operation === "ensure_today") {
    return makePreview({
      tool,
      risk: "medium",
      argsPreview: { operation },
      operationLabel: getHostI18n().t("ai.chat.createTodaySEntry"),
      targetSummary: getHostI18n().t("ai.chat.todaySDiary"),
      impactSummary: getHostI18n().t("ai.chat.createsTheDiaryFromEnhancedDiarySettingsIfIt"),
      summary: getHostI18n().t("ai.chat.ensuresTodaySDiaryExistsUsesEnhancedDiarySettings"),
    });
  }

  const period = typeof args.period === "string" ? args.period : "day";
  const date = typeof args.date === "string" ? args.date : undefined;
  const docId = typeof args.docId === "string" ? args.docId : undefined;

  const argsPreview: Record<string, unknown> = { operation, period };
  const parts: string[] = [getHostI18n().t("ai.chat.actionCompleteTemplate"), getHostI18n().t("ai.chat.period", { value: String(period) })];

  if (date) {
    argsPreview.date = date;
    parts.push(getHostI18n().t("ai.chat.date", { value: String(date) }));
  } else {
    parts.push(getHostI18n().t("ai.chat.dateTodayByDefault"));
  }
  if (docId) {
    argsPreview.docId = docId;
    parts.push(getHostI18n().t("ai.chat.document", { value: String(docId) }));
  }
  parts.push(getHostI18n().t("ai.chat.usesTheTemplateInEnhancedDiarySettings"));

  return makePreview({
    tool,
    risk: "medium",
    argsPreview,
    operationLabel: getHostI18n().t("ai.chat.completeTheTemplate"),
    targetSummary: docId ? getHostI18n().t("ai.chat.document2", { value: String(docId) }) : `${period} / ${date ?? getHostI18n().t("ai.chat.todayByDefault")}`,
    impactSummary: getHostI18n().t("ai.chat.completesTheTemplateUsingEnhancedDiarySettings"),
    summary: parts.join("\n"),
  });
}

function buildManageDiaryReviewPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const operation = typeof args.operation === "string" ? args.operation : "unknown";
  const docId = typeof args.docId === "string" ? args.docId : "";
  const period = typeof args.period === "string" ? args.period : "";
  const status = typeof args.status === "string" ? args.status : undefined;
  const fields = Array.isArray(args.fields) ? args.fields : [];

  const argsPreview: Record<string, unknown> = { operation, docId, period };
  const parts: string[] = [getHostI18n().t("ai.chat.document", { value: String(docId) }), getHostI18n().t("ai.chat.period", { value: String(period) })];

  switch (operation) {
    case "save_content": {
      const fieldCount = fields.length;
      const labels: string[] = [];
      const contentParts: string[] = [];
      for (const f of fields.slice(0, 10)) {
        if (f && typeof f === "object") {
          const label = typeof (f as Record<string, unknown>).label === "string" ? (f as Record<string, unknown>).label as string : "";
          const content = typeof (f as Record<string, unknown>).content === "string" ? (f as Record<string, unknown>).content as string : "";
          if (label) labels.push(label);
          if (content) contentParts.push(content);
        }
      }
      argsPreview.fieldCount = fieldCount;
      argsPreview.fields = getHostI18n().t("ai.chat.fields2", { value: String(fieldCount) });
      parts.push(getHostI18n().t("ai.chat.fieldCount", { value: String(fieldCount) }));
      if (labels.length > 0) parts.push(getHostI18n().t("ai.chat.fields", { value: String(labels.join("、")) }));
      const allContent = contentParts.join("\n");
      if (allContent) {
        parts.push(getHostI18n().t("ai.chat.contentLengthCharacters", { value: String(allContent.length) }));
        parts.push(getHostI18n().t("ai.chat.contentPreview", { value: String(sanitizePreviewText(allContent, 200)) }));
      }
      break;
    }
    case "set_status": {
      if (status) {
        argsPreview.status = status;
        const statusLabel = status === "completed" ? getHostI18n().t("ai.chat.complete") : status === "pending" ? getHostI18n().t("ai.chat.incomplete2") : getHostI18n().t("workspaces.countdown.skip");
        parts.push(getHostI18n().t("ai.chat.status", { value: String(statusLabel) }));
      }
      break;
    }
    default:
      parts.push(getHostI18n().t("ai.chat.unknownAction", { value: String(operation) }));
  }

  const operationLabel = operation === "save_content" ? getHostI18n().t("ai.chat.saveReview") : operation === "set_status" ? getHostI18n().t("ai.chat.setReviewStatus") : getHostI18n().t("ai.chat.unknownAction", { value: String(operation) });
  return makePreview({
    tool,
    risk: "medium",
    argsPreview,
    operationLabel,
    targetSummary: getHostI18n().t("ai.chat.documentPeriod", { value: String(docId || "未提供"), detail: String(period || "未提供") }),
    impactSummary: operation === "save_content" ? getHostI18n().t("ai.chat.saveFields", { value: String(fields.length) }) : getHostI18n().t("ai.chat.updateReviewStatus"),
    summary: parts.join("\n"),
  });
}

function buildManageDiaryTaskPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const operation = typeof args.operation === "string" ? args.operation : "unknown";
  const target = args.target && typeof args.target === "object" ? args.target as Record<string, unknown> : undefined;
  const task = args.task && typeof args.task === "object" ? args.task as Record<string, unknown> : undefined;
  const blockId = typeof target?.blockId === "string" ? target.blockId : undefined;
  const taskId = typeof target?.taskId === "string" ? target.taskId : undefined;
  const completed = typeof args.completed === "boolean" ? args.completed : undefined;
  const postponeTo = typeof args.postponeTo === "string" ? args.postponeTo : undefined;
  const deleteMode = typeof args.deleteMode === "string" ? args.deleteMode : "log";
  const clearFields = Array.isArray(args.clearFields) ? args.clearFields : [];

  const priorityLabel = (p: unknown): string => {
    const n = typeof p === "number" ? p : 0;
    return n >= 1 && n <= 4 ? `${n}（${"❗".repeat(n)}）` : "";
  };

  const argsPreview: Record<string, unknown> = { operation };
  const parts: string[] = [];
  const sections: Array<{ label: string; value: string }> = [];
  let createTaskName = "";

  switch (operation) {
    case "create": {
      const taskname = typeof task?.taskname === "string" ? task.taskname : "";
      createTaskName = sanitizePreviewText(taskname, 160);
      argsPreview.taskname = taskname.length > 80 ? `${taskname.slice(0, 77)}...` : taskname;
      parts.push(getHostI18n().t("ai.chat.addTask", { value: String(createTaskName || "未提供任务名") }));
      if (typeof task?.priority === "number") parts.push(getHostI18n().t("ai.chat.priority", { value: String(priorityLabel(task.priority)) }));
      if (typeof task?.startDate === "string") parts.push(getHostI18n().t("ai.chat.start", { value: String(task.startDate) }));
      if (typeof task?.deadline === "string") parts.push(getHostI18n().t("ai.chat.deadline", { value: String(task.deadline) }));
      if (typeof task?.recurrence === "string") parts.push(getHostI18n().t("ai.chat.repeat", { value: String(sanitizePreviewText(task.recurrence, 120)) }));
      if (typeof task?.reminder === "string") parts.push(getHostI18n().t("ai.chat.reminder", { value: String(sanitizePreviewText(task.reminder, 120)) }));
      if (typeof task?.location === "string") parts.push(getHostI18n().t("ai.chat.location", { value: String(sanitizePreviewText(task.location, 120)) }));
      if (Array.isArray(task?.tags) && task.tags.length > 0) parts.push(getHostI18n().t("ai.chat.tags", { value: String(formatTitleList(task.tags, 8)) }));
      sections.push({ label: getHostI18n().t("workspaces.diary.taskDetails"), value: parts.join("\n") });
      break;
    }
    case "migrate": {
      if (blockId) argsPreview.blockId = blockId;
      if (taskId) argsPreview.taskId = taskId;
      parts.push(getHostI18n().t("ai.chat.moveTaskToTodaySDiary", { value: String(blockId || taskId) }));
      parts.push(getHostI18n().t("ai.chat.movesTheTaskUsingTheEnhancedDiaryWorkflow"));
      break;
    }
    case "set_status": {
      if (blockId) argsPreview.blockId = blockId;
      if (taskId) argsPreview.taskId = taskId;
      argsPreview.completed = completed;
      parts.push(completed ? getHostI18n().t("ai.chat.markTaskComplete") : getHostI18n().t("ai.chat.markTaskIncomplete"));
      break;
    }
    case "update": {
      if (blockId) argsPreview.blockId = blockId;
      if (taskId) argsPreview.taskId = taskId;
      const fields = task ? Object.keys(task).join("、") : "";
      if (fields) parts.push(getHostI18n().t("ai.chat.updateFields", { value: String(fields) }));
      if (typeof task?.priority === "number") parts.push(getHostI18n().t("ai.chat.priority", { value: String(priorityLabel(task.priority)) }));
      if (clearFields.length > 0) parts.push(getHostI18n().t("ai.chat.clearFields", { value: String(clearFields.join("、")) }));
      if (!fields && clearFields.length === 0) parts.push(getHostI18n().t("ai.chat.noChanges"));
      break;
    }
    case "postpone": {
      if (blockId) argsPreview.blockId = blockId;
      if (taskId) argsPreview.taskId = taskId;
      argsPreview.postponeTo = postponeTo;
      parts.push(getHostI18n().t("ai.chat.postponeTaskTo", { value: String(postponeTo === "next_week" ? "下周" : "明天") }));
      break;
    }
    case "delete": {
      if (blockId) argsPreview.blockId = blockId;
      if (taskId) argsPreview.taskId = taskId;
      argsPreview.deleteMode = deleteMode;
      parts.push(getHostI18n().t("ai.chat.deleteTask", { value: String(deleteMode === "log" ? "记录日志后删除" : "直接删除") }));
      break;
    }
    default:
      parts.push(getHostI18n().t("ai.chat.unknownAction", { value: String(operation) }));
  }

  const operationLabels: Record<string, string> = {
    create: getHostI18n().t("workspaces.diary.createTask"),
    migrate: getHostI18n().t("ai.chat.moveTask"),
    set_status: getHostI18n().t("ai.chat.setTaskStatus"),
    update: getHostI18n().t("ai.chat.updateTask"),
    postpone: getHostI18n().t("ai.chat.postponeTask"),
    delete: getHostI18n().t("workspaces.diary.deleteTask"),
  };
  return makePreview({
    tool,
    risk: operation === "delete" ? "high" : "medium",
    argsPreview,
    operationLabel: operationLabels[operation] ?? getHostI18n().t("ai.chat.unknownAction", { value: String(operation) }),
    targetSummary: createTaskName || (blockId || taskId ? getHostI18n().t("ai.chat.task", { value: String(blockId || taskId) }) : getHostI18n().t("ai.chat.diaryTask")),
    impactSummary: parts.join("；"),
    riskReason: operation === "delete" ? getHostI18n().t("ai.chat.agentCannotUndoTaskDeletionAutomatically") : undefined,
    warnings: operation === "delete" ? [getHostI18n().t("ai.chat.deletingDiaryContentIsAHighRiskAction")] : undefined,
    sections,
    summary: parts.join("\n"),
  });
}

function buildManageDiaryRecordPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const operation = typeof args.operation === "string" ? args.operation : "unknown";
  const target = args.target && typeof args.target === "object" ? args.target as Record<string, unknown> : undefined;
  const recordId = typeof target?.recordId === "string" ? target.recordId : undefined;
  const headingBlockId = typeof target?.headingBlockId === "string" ? target.headingBlockId : undefined;
  const date = typeof target?.date === "string" ? target.date : getHostI18n().t("ai.chat.todayByDefault");
  const categoryTitle = typeof args.categoryTitle === "string" ? args.categoryTitle : undefined;
  const content = typeof args.content === "string" ? args.content : undefined;

  const argsPreview: Record<string, unknown> = { operation };
  const parts: string[] = [];

  switch (operation) {
    case "add": {
      if (categoryTitle) {
        argsPreview.categoryTitle = categoryTitle;
        parts.push(getHostI18n().t("ai.chat.category", { value: String(categoryTitle) }));
      }
      if (content) {
        argsPreview.content = getHostI18n().t("ai.chat.characters", { value: String(content.length) });
        parts.push(getHostI18n().t("ai.chat.contentLengthCharacters", { value: String(content.length) }));
        parts.push(getHostI18n().t("ai.chat.contentPreview", { value: String(sanitizePreviewText(content, 200)) }));
      }
      break;
    }
    case "update": {
      if (recordId) argsPreview.recordId = recordId;
      if (headingBlockId) argsPreview.headingBlockId = headingBlockId;
      argsPreview.date = date;
      parts.push(getHostI18n().t("ai.chat.updateEntry", { value: String(recordId || headingBlockId), detail: String(date) }));
      if (content) {
        argsPreview.content = getHostI18n().t("ai.chat.characters", { value: String(content.length) });
        parts.push(getHostI18n().t("ai.chat.contentLengthCharacters", { value: String(content.length) }));
        parts.push(getHostI18n().t("ai.chat.newContentPreview", { value: String(sanitizePreviewText(content, 200)) }));
      }
      break;
    }
    case "delete": {
      if (recordId) argsPreview.recordId = recordId;
      if (headingBlockId) argsPreview.headingBlockId = headingBlockId;
      argsPreview.date = date;
      parts.push(getHostI18n().t("ai.chat.deleteEntry", { value: String(recordId || headingBlockId), detail: String(date) }));
      break;
    }
    default:
      parts.push(getHostI18n().t("ai.chat.unknownAction", { value: String(operation) }));
  }

  const recordOperationLabels: Record<string, string> = {
    add: getHostI18n().t("ai.chat.addDiaryEntry"),
    update: getHostI18n().t("ai.chat.updateDiaryEntry"),
    delete: getHostI18n().t("ai.chat.deleteDiaryEntry"),
  };
  return makePreview({
    tool,
    risk: operation === "delete" ? "high" : "medium",
    argsPreview,
    operationLabel: recordOperationLabels[operation] ?? getHostI18n().t("ai.chat.unknownAction", { value: String(operation) }),
    targetSummary: getHostI18n().t("ai.chat.date2", { value: String(date), detail: String(categoryTitle ? ` / 分类 ${categoryTitle}` : "") }),
    impactSummary: parts.join("；"),
    riskReason: operation === "delete" ? getHostI18n().t("ai.chat.agentCannotUndoEntryDeletionAutomatically") : undefined,
    warnings: operation === "delete" ? [getHostI18n().t("ai.chat.deletingDiaryContentIsAHighRiskAction")] : undefined,
    summary: parts.join("\n"),
  });
}

function buildGenericTaskDiaryWritePreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const parts: string[] = [];
  const argsPreview: Record<string, unknown> = {};

  const taskname = typeof args.taskname === "string" ? args.taskname : undefined;
  const period = typeof args.period === "string" ? args.period : undefined;
  const docId = typeof args.docId === "string" ? args.docId : undefined;
  const blockId = typeof args.blockId === "string" ? args.blockId : undefined;
  const taskId = typeof args.taskId === "string" ? args.taskId : undefined;
  const completed = typeof args.completed === "boolean" ? args.completed : undefined;
  const categoryTitle = typeof args.categoryTitle === "string" ? args.categoryTitle : undefined;
  const content = typeof args.content === "string" ? args.content : undefined;

  if (taskname) {
    argsPreview.taskname = taskname.length > 80 ? `${taskname.slice(0, 77)}...` : taskname;
    parts.push(getHostI18n().t("ai.chat.task2", { value: String(argsPreview.taskname) }));
  }
  if (period) {
    argsPreview.period = period;
    parts.push(getHostI18n().t("ai.chat.period", { value: String(period) }));
  }
  if (docId) {
    argsPreview.docId = docId;
    parts.push(getHostI18n().t("ai.chat.document", { value: String(docId) }));
  }
  if (blockId) {
    argsPreview.blockId = blockId;
  }
  if (taskId) {
    argsPreview.taskId = taskId;
  }
  if (completed !== undefined) {
    argsPreview.completed = completed;
    parts.push(completed ? getHostI18n().t("ai.chat.markComplete") : getHostI18n().t("ai.chat.markIncomplete"));
  }
  if (categoryTitle) {
    argsPreview.categoryTitle = categoryTitle;
    parts.push(getHostI18n().t("ai.chat.category", { value: String(categoryTitle) }));
  }
  if (content) {
    argsPreview.content = getHostI18n().t("ai.chat.characters", { value: String(content.length) });
    parts.push(getHostI18n().t("ai.chat.contentLengthCharacters", { value: String(content.length) }));
    parts.push(getHostI18n().t("ai.chat.contentPreview", { value: String(sanitizePreviewText(content, 200)) }));
  }

  return makePreview({
    tool,
    risk: "medium",
    argsPreview,
    operationLabel: tool.title,
    targetSummary: docId || blockId || taskId || period || getHostI18n().t("workspaces.diary.diary"),
    impactSummary: parts.join("；"),
    summary: parts.length > 0 ? parts.join("\n") : undefined,
  });
}

const SIYUAN_ACTION_PREVIEW_TITLES: Record<string, string> = {
  siyuan_block_attr: getHostI18n().t("ai.chat.manageBlockAttributes"),
  siyuan_block_ref: getHostI18n().t("ai.chat.manageBlockReferences"),
  siyuan_block_state: getHostI18n().t("ai.chat.changeBlockState"),
  siyuan_doc_transform: getHostI18n().t("ai.chat.convertDocumentStructure"),
  siyuan_database_view: getHostI18n().t("ai.chat.updateDatabaseView"),
  siyuan_notebook_manage: getHostI18n().t("ai.chat.manageNotebooks"),
  siyuan_doc_tree: getHostI18n().t("ai.chat.manageTheDocumentTree"),
  siyuan_tag_manage: getHostI18n().t("ai.chat.manageTags"),
  siyuan_bookmark_manage: getHostI18n().t("ai.chat.manageBookmarks"),
  siyuan_asset_manage: getHostI18n().t("ai.chat.manageAssets"),
  siyuan_workspace_file: getHostI18n().t("ai.chat.restrictedWorkspaceFiles"),
  siyuan_riff_deck: getHostI18n().t("ai.chat.manageFlashcardDecks"),
  siyuan_riff_card: getHostI18n().t("ai.chat.manageFlashcards"),
};

const HIGH_RISK_SIYUAN_ACTIONS = new Set([
  "transfer_ref",
  "swap_ref",
  "doc_to_heading",
  "heading_to_doc",
  "list_item_to_doc",
  "remove",
  "remove_unused_batch",
  "remove_unused_one",
  "remove_file",
  "rename_file",
  "move",
  "move_by_id",
  "sort",
  "delete",
  "reset",
  "remove_cards",
]);

function joinTargetLines(args: Record<string, unknown>): string {
  const keys = [
    "id", "ids", "docId", "blockId", "blockIds", "fromID", "toID", "refIDs",
    "sourceDocId", "targetBlockId", "sourceHeadingId", "sourceListItemId", "targetNotebookId",
    "notebook", "path", "targetPath", "previousPath", "fromPaths", "toNotebook", "toPath",
    "avID", "blockID", "viewID", "keyID", "previousKeyID",
    "label", "oldLabel", "newLabel", "deckID", "cardID", "cardIDs",
    "blockIDs", "cardDues", "resetType", "due", "rating", "reviewedCardIDs",
    "paths", "newName",
  ];
  const lines: string[] = [];
  for (const key of keys) {
    if (!(key in args)) continue;
    const value = compactValue(args[key]);
    if (Array.isArray(value)) {
      lines.push(`${key}: ${value.join("、")}${Array.isArray(args[key]) && (args[key] as unknown[]).length > value.length ? " ..." : ""}`);
    } else if (value !== undefined && value !== null && value !== "") {
      lines.push(`${key}: ${String(value)}`);
    }
  }
  return lines.length > 0 ? lines.join("\n") : getHostI18n().t("ai.chat.verifyThatTheTargetIdOrPathCameFrom");
}

function buildSiyuanActionPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const action = typeof args.action === "string" ? args.action : "unknown";
  const title = SIYUAN_ACTION_PREVIEW_TITLES[tool.name] ?? tool.title;
  const isHighRisk = HIGH_RISK_SIYUAN_ACTIONS.has(action)
    || tool.name === "siyuan_doc_transform"
    || (tool.name === "siyuan_notebook_manage" && action === "remove")
    || (tool.name === "siyuan_workspace_file" && action !== "put_file");
  const targetLines = joinTargetLines(args);
  const impactLines: string[] = [];

  if (tool.name === "siyuan_workspace_file") {
    impactLines.push(getHostI18n().t("ai.chat.onlyApprovedWorkspaceDirectoriesAreAllowedSensitiveDirectoriesAnd"));
  }
  if (tool.name === "siyuan_block_ref") {
    impactLines.push(getHostI18n().t("ai.chat.movingReferencesChangesBlockLinksVerifyFromidToidAnd"));
  }
  if (tool.name === "siyuan_doc_transform" || tool.name === "siyuan_doc_tree") {
    impactLines.push(getHostI18n().t("ai.chat.thisChangesTheDocumentTreeOrStructureAndMay"));
  }
  if (tool.name === "siyuan_database_view") {
    impactLines.push(getHostI18n().t("ai.chat.thisChangesTheDatabaseViewSortLayoutOrGrouping"));
  }
  if (tool.name === "siyuan_asset_manage") {
    if (action === "rename") {
      const assetPath = typeof args.path === "string" ? args.path : "";
      const newName = typeof args.newName === "string" ? args.newName : "";
      const extension = getSiyuanAssetExtension(assetPath);
      impactLines.push(getHostI18n().t("ai.chat.renameAssetFromToTheKernelKeepsTheExtension", { value: String(getSiyuanAssetDisplayName(assetPath) || "未识别"), detail: String(newName || "未提供"), context: String(extension || "无") }));
    } else if (action === "set_annotation") {
      if (args.clear === true) {
        impactLines.push(getHostI18n().t("ai.chat.clearPdfAnnotations"));
      } else {
        const annotation = args.annotation && typeof args.annotation === "object" && !Array.isArray(args.annotation)
          ? args.annotation as Record<string, unknown>
          : {};
        const ids = Object.keys(annotation);
        impactLines.push(getHostI18n().t("ai.chat.setPdfAnnotations", { value: String(ids.length), detail: String(ids.length > 0 ? `；标注 ID：${formatIdList(ids)}` : "") }));
      }
    } else {
      impactLines.push(getHostI18n().t("ai.chat.mayChangeMetadataOcrOrIndexingOrDeleteUnused"));
    }
  }
  if (tool.name === "siyuan_riff_card") {
    const riffAction = typeof args.action === "string" ? args.action : "";
    if (["due_cards", "tree_due_cards", "notebook_due_cards", "list_cards", "tree_cards", "notebook_cards", "cards_by_block_ids"].includes(riffAction)) {
      impactLines.push(getHostI18n().t("ai.chat.readOnlyQuery"));
    } else if (riffAction === "add_cards") {
      impactLines.push(getHostI18n().t("ai.chat.addFlashcardsToDeck", { value: String(Array.isArray(args.blockIDs) ? (args.blockIDs as unknown[]).length : "?"), detail: String(args.deckID ? ` ${String(args.deckID).slice(0, 20)}` : "") }));
    } else if (riffAction === "remove_cards") {
      impactLines.push(getHostI18n().t("ai.chat.removeFlashcardsFromDeck", { value: String(args.deckID ? ` ${String(args.deckID).slice(0, 20)}` : ""), detail: String(Array.isArray(args.blockIDs) ? (args.blockIDs as unknown[]).length : "?") }));
    } else if (riffAction === "review") {
      impactLines.push(getHostI18n().t("ai.chat.reviewCardInDeckWithRating", { value: String(args.cardID ? String(args.cardID).slice(0, 20) : "?"), detail: String(args.rating ?? "?"), context: String(args.deckID ? String(args.deckID).slice(0, 20) : "?") }));
    } else if (riffAction === "skip") {
      impactLines.push(getHostI18n().t("ai.chat.skipCardInDeck", { value: String(args.cardID ? String(args.cardID).slice(0, 20) : "?"), detail: String(args.deckID ? String(args.deckID).slice(0, 20) : "?") }));
    } else if (riffAction === "reset") {
      const resetType = typeof args.resetType === "string" ? args.resetType : "?";
      const id = typeof args.id === "string" ? args.id : "?";
      const deckID = resetType === "deck"
        ? (typeof args.id === "string" && args.id ? args.id : (typeof args.deckID === "string" && args.deckID ? args.deckID : "?"))
        : (typeof args.deckID === "string" && args.deckID ? args.deckID : "?");
      const blockCount = Array.isArray(args.blockIDs) ? (args.blockIDs as unknown[]).length : 0;
      const blockSummary = blockCount > 0 ? getHostI18n().t("ai.chat.cards", { value: String(blockCount) }) : getHostI18n().t("ai.chat.resetAllCardsInThisTarget");
      impactLines.push(getHostI18n().t("ai.chat.resetFlashcardsTypeTargetDeck", { value: String(resetType), detail: String(id.slice(0, 20)), context: String(deckID.slice(0, 20)), status: String(blockSummary) }));
    } else if (riffAction === "set_due_time") {
      const cardDues = Array.isArray(args.cardDues) ? args.cardDues as Record<string, unknown>[] : [];
      const previewItems = cardDues.slice(0, 3).map((cd) => `${typeof cd.id === "string" ? cd.id.slice(0, 12) : "?"}=${cd.due ?? "?"}`).join("、");
      impactLines.push(getHostI18n().t("ai.chat.setTheDueDateForFlashcards", { value: String(cardDues.length), detail: String(cardDues.length > 0 ? `，前 ${Math.min(3, cardDues.length)} 项：${previewItems}` : "") }));
    } else if (riffAction === "move_cards") {
      const fromDeckID = typeof args.fromDeckID === "string" ? args.fromDeckID.slice(0, 20) : "?";
      const toDeckID = typeof args.toDeckID === "string" ? args.toDeckID.slice(0, 20) : "?";
      const count = Array.isArray(args.blockIDs) ? (args.blockIDs as unknown[]).length : "?";
      impactLines.push(getHostI18n().t("ai.chat.moveCardsFromDeckToDeck", { value: String(count), detail: String(fromDeckID), context: String(toDeckID) }));
    }
    if (!["due_cards", "tree_due_cards", "notebook_due_cards", "list_cards", "tree_cards", "notebook_cards", "cards_by_block_ids"].includes(riffAction)) {
      impactLines.push(getHostI18n().t("ai.chat.checkTheToolResultForTheOutcomeARejected"));
    }
  } else if (tool.name === "siyuan_riff_deck") {
    impactLines.push(getHostI18n().t("ai.chat.changesTheDeckStructureCheckTheToolResult"));
  }
  if (tool.name === "siyuan_tag_manage" || tool.name === "siyuan_bookmark_manage") {
    impactLines.push(getHostI18n().t("ai.chat.changesTagOrBookmarkOrganizationDeletionMayAffectHow"));
  }
  if (tool.name === "siyuan_notebook_manage" && action === "set_icon") {
    if (args.icon === "") {
      impactLines.push(getHostI18n().t("ai.chat.clearTheNotebookIcon"));
    } else if (typeof args.icon === "string") {
      impactLines.push(getHostI18n().t("ai.chat.setNotebookIcon", { value: String(args.icon) }));
    }
  }
  if (impactLines.length === 0) {
    impactLines.push(getHostI18n().t("ai.chat.thisChangesSiyuanDataOrStateVerifyTheTool"));
  }

  const operationLabel = tool.name === "siyuan_asset_manage" && action === "set_annotation"
    ? (args.clear === true ? getHostI18n().t("ai.chat.clearPdfAnnotations2") : getHostI18n().t("ai.chat.setPdfAnnotations2"))
    : action;
  const argsPreview: Record<string, unknown> = { action };
  for (const key of ["id", "notebook", "icon", "path", "newName", "label", "deckID", "cardID", "avID", "viewID"]) {
    if (args[key] !== undefined) argsPreview[key] = compactValue(args[key]);
  }
  if (tool.name === "siyuan_asset_manage" && action === "set_annotation") {
    argsPreview.clear = args.clear === true;
    if (args.clear !== true && args.annotation && typeof args.annotation === "object" && !Array.isArray(args.annotation)) {
      const annotationIds = Object.keys(args.annotation as Record<string, unknown>);
      argsPreview.annotationCount = annotationIds.length;
      argsPreview.annotationIds = formatIdList(annotationIds);
    }
  }

  return {
    toolName: tool.name,
    title,
    readOnly: false,
    risk: isHighRisk ? "high" : "medium",
    argsPreview,
    summary: [getHostI18n().t("ai.chat.action", { value: String(operationLabel) }), getHostI18n().t("ai.chat.target", { value: String(targetLines.split("\n")[0]) }), getHostI18n().t("ai.chat.impact", { value: String(impactLines[0]) })].join("\n"),
    operationLabel,
    targetSummary: targetLines.split("\n")[0],
    impactSummary: impactLines.join("；"),
    riskReason: isHighRisk ? getHostI18n().t("ai.chat.changesOrDeletesSiyuanDataAutomaticRollbackIsUnavailable") : undefined,
    warnings: isHighRisk ? [getHostI18n().t("ai.chat.highRiskActionVerifyTheTargetIdOrPath")] : undefined,
    missingPreviewReason: /目标由工具参数指定|: [A-Za-z0-9_-]{8,}/.test(targetLines) && !/(title|name|path|label|oldLabel|newLabel):/i.test(targetLines)
      ? getHostI18n().t("ai.chat.noTargetTitleOrPathWasSuppliedVerifyThe")
      : undefined,
    sections: [
      { label: getHostI18n().t("ai.settings.actions"), value: operationLabel },
      { label: getHostI18n().t("workspaces.habits.goal"), value: targetLines },
      { label: getHostI18n().t("ai.permission.impact2"), value: impactLines.join("\n") },
    ],
  };
}

// ── web_fetch.http_post confirmation preview ──

/** Redact sensitive header keys and values for safe display. */
function redactHeadersForPreview(headers: Record<string, string> | undefined): Record<string, string> {
  if (!headers || Object.keys(headers).length === 0) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    out[k] = SENSITIVE_HEADER_KEYS.has(k.toLowerCase()) || SENSITIVE_QUERY_KEYS.test(k)
      ? "[REDACTED]"
      : sanitizePreviewText(v, 160);
  }
  return out;
}

/** Recursively redact sensitive keys in a JSON body. */
function redactJsonBodyForPreview(value: unknown, depth: number = 0): unknown {
  if (depth > 5) return "[嵌套过深，已省略]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return sanitizePreviewText(value, 200);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.slice(0, 10).map((v) => redactJsonBodyForPreview(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_HEADER_KEYS.has(k.toLowerCase()) || SENSITIVE_QUERY_KEYS.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactJsonBodyForPreview(v, depth + 1);
      }
    }
    return out;
  }
  return "[unknown]";
}

function buildWebHttpPostPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const url = typeof args.url === "string" ? args.url : "";
  const headers = args.headers && typeof args.headers === "object" ? args.headers as Record<string, string> : undefined;
  const jsonBody = args.jsonBody !== undefined ? args.jsonBody : undefined;
  const textBody = typeof args.textBody === "string" ? args.textBody : undefined;
  const timeoutMs = typeof args.timeoutMs === "number" ? args.timeoutMs : undefined;
  const responseMode = typeof args.responseMode === "string" ? args.responseMode : "json";
  const maxChars = typeof args.maxChars === "number" ? args.maxChars : undefined;

  const safeHeaders = redactHeadersForPreview(headers);
  const bodyType = jsonBody !== undefined ? "jsonBody" : (textBody !== undefined ? "textBody" : getHostI18n().t("widget.tasks.none"));
  let bodyPreview = "";
  let bodyCharCount = 0;

  if (jsonBody !== undefined) {
    const redacted = redactJsonBodyForPreview(jsonBody);
    const raw = JSON.stringify(redacted, null, 2);
    bodyPreview = raw.length > 500 ? `${raw.slice(0, 497)}...` : raw;
    bodyCharCount = raw.length;
  } else if (textBody !== undefined) {
    bodyPreview = sanitizePreviewText(textBody, 500);
    bodyCharCount = textBody.length;
  }

  let urlDisplay = url;
  try {
    const parsed = new URL(url);
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (SENSITIVE_QUERY_KEYS.test(key)) parsed.searchParams.set(key, "[REDACTED]");
    }
    urlDisplay = `${parsed.protocol}//${parsed.hostname}${parsed.pathname}`;
    if (parsed.search) urlDisplay += parsed.search;
    urlDisplay = urlDisplay.replace(/%5BREDACTED%5D/gi, "[REDACTED]");
  } catch {
    urlDisplay = sanitizePreviewText(url, 240);
  }

  const sections: Array<{ label: string; value: string }> = [
    { label: getHostI18n().t("ai.permission.httpMethod"), value: "POST" },
    { label: "URL", value: urlDisplay },
  ];

  if (Object.keys(safeHeaders).length > 0) {
    sections.push({ label: getHostI18n().t("ai.permission.headersRedacted"), value: JSON.stringify(safeHeaders, null, 2) });
  }

  sections.push({ label: getHostI18n().t("ai.permission.bodyType"), value: bodyType });
  sections.push({ label: getHostI18n().t("ai.permission.bodyLength"), value: String(bodyCharCount) });
  if (bodyPreview) {
    sections.push({ label: getHostI18n().t("ai.permission.bodyPreviewRedacted"), value: bodyPreview });
  }

  if (timeoutMs) sections.push({ label: getHostI18n().t("notifications.center.timeout"), value: `${timeoutMs}ms` });
  sections.push({ label: getHostI18n().t("ai.permission.responseMode"), value: responseMode });
  if (maxChars) sections.push({ label: getHostI18n().t("ai.permission.responseTruncation"), value: getHostI18n().t("ai.tools.characters", { value: String(maxChars) }) });
  sections.push({
    label: getHostI18n().t("ai.permission.risks"),
    value: getHostI18n().t("ai.chat.thisPostSendsDataToAnExternalServerVerify"),
  });

  const argsPreview: Record<string, unknown> = {
    url: urlDisplay,
    bodyType,
    bodyCharCount,
    responseMode,
  };

  return {
    toolName: tool.name,
    title: tool.title,
    readOnly: false,
    risk: "medium",
    argsPreview,
    summary: getHostI18n().t("ai.chat.postCharacters", { value: String(urlDisplay), detail: String(bodyType), context: String(bodyCharCount) }),
    operationLabel: getHostI18n().t("ai.chat.sendHttpPost"),
    targetSummary: urlDisplay,
    impactSummary: getHostI18n().t("ai.chat.sendsCharactersTo", { value: String(bodyType), detail: String(bodyCharCount) }),
    riskReason: getHostI18n().t("ai.chat.thisSendsDataToAnExternalServerAndMay"),
    warnings: [getHostI18n().t("ai.chat.verifyTheUrlHeadersAndBodySensitiveFieldsAre")],
    sections,
  };
}

function buildHomepageManagePreview(
  tool: NativeTool,
  args: Record<string, unknown>,
  action: string,
): ToolPermissionPreview {
  if (action === "update_settings" || action === "update_buttons") {
    return buildHomepageSettingsPreview(tool, args, action);
  }
  const surface = args.surface === "mobile-homepage" ? getHostI18n().t("mobile.mobileHomepage") : getHostI18n().t("ai.chat.desktopHomepage");
  const widgetId = typeof args.widgetId === "string" ? sanitizePreviewText(args.widgetId, 80) : "";
  const widgetType = typeof args.expectedLabel === "string" ? sanitizePreviewText(args.expectedLabel, 80)
    : typeof args.widgetType === "string" ? sanitizePreviewText(args.widgetType, 80)
    : typeof args.expectedType === "string" ? sanitizePreviewText(args.expectedType, 80) : "";
  const labels: Record<string, string> = {
    add_widget: getHostI18n().t("ai.chat.addHomepageWidget"), update_widget: getHostI18n().t("ai.chat.changeWidgetContentSettings"), update_widget_style: getHostI18n().t("ai.chat.changeWidgetAppearance"), move_widget: getHostI18n().t("ai.chat.moveHomepageWidget"),
    remove_widget: getHostI18n().t("ai.chat.removeHomepageWidget"), update_layout: getHostI18n().t("ai.chat.changeHomepageLayout"), create_section: getHostI18n().t("ai.chat.createHomepageSection"),
    rename_section: getHostI18n().t("ai.chat.renameHomepageSection"), reorder_sections: getHostI18n().t("ai.chat.reorderHomepageSections"), remove_section: getHostI18n().t("ai.chat.deleteHomepageSection"),
    set_section_mode: getHostI18n().t("ai.chat.changeSectionMode"), set_active_section: getHostI18n().t("ai.chat.setActiveSection"),
  };
  const warnings: string[] = [];
  if (action === "remove_widget") warnings.push(getHostI18n().t("ai.chat.removesTheWidgetInstanceAndKeepsItsBusinessData"));
  if (action === "remove_section") warnings.push(getHostI18n().t("ai.chat.removesTheSectionAndMovesItsWidgetsToA"));

  const safePatch = action === "update_widget" || action === "update_widget_style" ? redactSensitiveObject(args.patch) : undefined;
  const stylePatch = action === "update_widget_style" && args.patch && typeof args.patch === "object"
    ? args.patch as Record<string, unknown>
    : {};
  const safeExpectedValues = action === "update_widget" ? redactSensitiveObject(args.expectedValues) : undefined;
  const target = widgetId ? `${widgetType || getHostI18n().t("shell.widget.generic")}（${widgetId}）` : widgetType || String(args.sectionId ?? surface);
  const sections = [
    { label: getHostI18n().t("ai.permission.scope"), value: surface },
    ...(widgetType ? [{ label: getHostI18n().t("ai.permission.widgetType"), value: widgetType }] : []),
    ...(widgetId ? [{ label: getHostI18n().t("ai.permission.widgetId"), value: widgetId }] : []),
    ...(args.sectionId ? [{ label: getHostI18n().t("ai.permission.section"), value: sanitizePreviewText(args.sectionId, 80) }] : []),
    ...(typeof args.expectedIndex === "number" ? [{ label: getHostI18n().t("ai.permission.currentPosition"), value: String(args.expectedIndex) }] : []),
    ...(args.expectedSectionId !== undefined ? [{ label: getHostI18n().t("ai.permission.currentSection"), value: String(args.expectedSectionId ?? getHostI18n().t("ai.chat.noSection")) }] : []),
    ...(typeof args.position === "number" ? [{ label: getHostI18n().t("ai.permission.insertPosition"), value: String(args.position) }] : []),
    ...(typeof args.targetIndex === "number" ? [{ label: getHostI18n().t("ai.permission.destinationPosition"), value: String(args.targetIndex) }] : []),
    ...(args.targetSectionId !== undefined || stylePatch.targetSectionId !== undefined ? [{ label: getHostI18n().t("ai.permission.destinationSection"), value: String(args.targetSectionId ?? stylePatch.targetSectionId) }] : []),
    ...(typeof args.expectedWidgetCount === "number" ? [{ label: getHostI18n().t("ai.permission.widgetsInSection"), value: String(args.expectedWidgetCount) }] : []),
    ...(args.expectedReceivingSectionId !== undefined ? [{ label: getHostI18n().t("ai.permission.receivingSection"), value: String(args.expectedReceivingSectionId ?? getHostI18n().t("widget.tasks.none")) }] : []),
    ...(typeof args.expectedWidgetLayoutNumber === "number" ? [{ label: getHostI18n().t("ai.permission.currentColumnCount"), value: String(args.expectedWidgetLayoutNumber) }] : []),
    ...(typeof args.widgetLayoutNumber === "number" ? [{ label: getHostI18n().t("ai.permission.newColumnCount"), value: String(args.widgetLayoutNumber) }] : []),
    ...(typeof args.expectedWidgetGap === "number" ? [{ label: getHostI18n().t("ai.permission.currentSpacing"), value: String(args.expectedWidgetGap) }] : []),
    ...(typeof args.widgetGap === "number" ? [{ label: getHostI18n().t("ai.permission.newSpacing"), value: String(args.widgetGap) }] : []),
    ...(safeExpectedValues ? [{ label: getHostI18n().t("ai.permission.currentValueRedacted"), value: JSON.stringify(safeExpectedValues, null, 2) }] : []),
    ...(safePatch ? [{ label: getHostI18n().t("ai.permission.newValueRedacted"), value: JSON.stringify(safePatch, null, 2) }] : []),
  ];
  return makePreview({
    tool,
    risk: action === "remove_widget" || action === "remove_section" ? "high" : "medium",
    argsPreview: { action, surface: args.surface ?? getHostI18n().t("workspaces.countdown.automatic"), widgetType, widgetId, sectionId: compactPreviewValue(args.sectionId), targetIndex: args.targetIndex },
    operationLabel: labels[action] ?? getHostI18n().t("ai.chat.editHomepage"),
    targetSummary: target || surface,
    impactSummary: action === "update_widget" ? getHostI18n().t("ai.chat.changesOnlyDisplaySettingsAllowedByTheWidgetAdapter") : action === "update_widget_style" ? getHostI18n().t("ai.chat.changesWidgetSizeAppearanceOrSection") : getHostI18n().t("ai.chat.updatesTheCurrentHomepageData"),
    riskReason: action.startsWith("remove_") ? getHostI18n().t("ai.chat.thisChangesTheHomepageStructureVerifyTheTargetAnd") : getHostI18n().t("ai.chat.changesTheHomepageLayoutOrWidgetSettings"),
    warnings,
    sections,
  });
}

function buildHomepageSettingsPreview(
  tool: NativeTool,
  args: Record<string, unknown>,
  action: string,
): ToolPermissionPreview {
  if (action === "update_buttons") {
    const ops = Array.isArray(args.ops) ? args.ops : [];
    const opLabels: Record<string, string> = { toggle: getHostI18n().t("ai.chat.toggleButtonVisibility"), rename: getHostI18n().t("ai.chat.renameButton"), remove: getHostI18n().t("ai.chat.deleteButton"), reorder: getHostI18n().t("ai.chat.reorderButtons") };
    return makePreview({
      tool,
      risk: "medium",
      argsPreview: { action, expectedViewRevision: args.expectedViewRevision, ops: redactSensitiveObject(ops) },
      operationLabel: getHostI18n().t("ai.chat.changeShortcuts"),
      targetSummary: getHostI18n().t("ai.chat.desktopHomepageShortcuts"),
      impactSummary: getHostI18n().t("ai.chat.changesOrReordersShortcutsAndRefreshesOpenHomepages"),
      riskReason: getHostI18n().t("ai.chat.builtInCoreButtonsSupportVisibilityChangesOnlyReorder"),
      sections: [
        ...(typeof args.expectedViewRevision === "number" ? [{ label: getHostI18n().t("ai.permission.expectedViewRevision"), value: String(args.expectedViewRevision) }] : []),
        ...ops.map((op, index) => {
          const raw = op && typeof op === "object" ? op as Record<string, unknown> : {};
          return { label: getHostI18n().t("ai.permission.run", { value: index + 1 }), value: `${opLabels[String(raw.op)] ?? String(raw.op)}${raw.label ? `：${sanitizePreviewText(String(raw.label), 40)}` : ""}${raw.id !== undefined ? `（id ${raw.id}）` : ""}` };
        }),
      ],
      warnings: ops.some((op) => op && typeof op === "object" && (op as Record<string, unknown>).op === "remove")
        ? [getHostI18n().t("ai.chat.deletesTheShortcutOnlyNotesAndWidgetsAreKept") ]
        : undefined,
    });
  }
  if (action !== "update_settings") {
    return makePreview({
      tool,
      risk: "low",
      argsPreview: { action },
      operationLabel: action === "list_buttons" ? getHostI18n().t("ai.chat.viewShortcuts") : getHostI18n().t("ai.chat.viewHomepageSettings"),
      targetSummary: action === "list_buttons" ? getHostI18n().t("ai.chat.desktopHomepageShortcuts") : getHostI18n().t("ai.chat.desktopHomepageSettings"),
      impactSummary: getHostI18n().t("ai.chat.readsHomepageSettings"),
      riskReason: getHostI18n().t("ai.chat.readOnly"),
      sections: [],
    });
  }
  const patch = args.patch && typeof args.patch === "object"
    ? args.patch as Record<string, unknown>
    : {};
  const hasOwnLabel = (key: string) => Object.prototype.hasOwnProperty.call(SETTINGS_FIELD_LABELS, key);
  const updatedFields = Object.keys(patch)
    .filter((key): key is string => hasOwnLabel(key))
    .map((key) => ({ label: SETTINGS_FIELD_LABELS[key], value: sanitizePreviewText(String(patch[key]), 200) }));
  const unknownFields = Object.keys(patch).filter((key) => !hasOwnLabel(key));
  return makePreview({
    tool,
    risk: "medium",
    argsPreview: { action, expectedViewRevision: args.expectedViewRevision, patch: redactSensitiveObject(patch) },
    operationLabel: getHostI18n().t("ai.chat.editHomepageSettings"),
    targetSummary: getHostI18n().t("ai.chat.desktopHomepageSettings"),
    impactSummary: getHostI18n().t("ai.chat.updatesDesktopBannerTitleFooterBackgroundEffectsOrGreeting"),
    riskReason: getHostI18n().t("ai.chat.onlyApprovedSettingsCanBeChangedAdvancedSettingsRequire"),
    warnings: unknownFields.length > 0 ? [getHostI18n().t("ai.chat.fieldsOutsideTheAgentAllowlist", { value: String(unknownFields.join("、")) })] : undefined,
    sections: [
      ...(typeof args.expectedViewRevision === "number" ? [{ label: getHostI18n().t("ai.permission.expectedViewRevision"), value: String(args.expectedViewRevision) }] : []),
      ...updatedFields,
    ],
  });
}

function buildHomepageComponentsPreview(
  tool: NativeTool,
  args: Record<string, unknown>,
  action: string,
): ToolPermissionPreview {
  const [prefix, ...rest] = action.split(".");
  const innerAction = rest.join(".");
  const instanceRoute = getHomepageComponentRouteByPrefix(prefix);
  const instanceAction = instanceRoute && rest[0] === "instance" ? rest[1] ?? "" : "";
  // 组件实例操作：复用 homepage_manage 的实例预览（只接受组件专属 dotted action）。
  if (instanceAction) {
    const instanceActionMap: Record<string, string> = {
      add: "add_widget",
      update: "update_widget",
      update_style: "update_widget_style",
      move: "move_widget",
      remove: "remove_widget",
    };
    const instanceArgs = instanceAction === "add"
      ? { ...args, widgetType: instanceRoute.type, expectedLabel: instanceRoute.label }
      : { ...args, expectedType: instanceRoute.type };
    return withHomepageComponentsIdentity(
      buildHomepageManagePreview({ ...tool, name: "homepage_manage" }, instanceArgs, instanceActionMap[instanceAction] ?? instanceAction),
      tool,
      action,
    );
  }
  // 组件业务操作：复用旧组件工具的专用预览，但最终身份必须保留 homepage_components 与完整 dotted action。
  const route = getHomepageComponentRouteByPrefix(prefix);
  const legacyName = route?.kind === "business" ? route.businessTool : undefined;
  if (legacyName) {
    return withHomepageComponentsIdentity(
      buildHomepageComponentPreview({ ...tool, name: legacyName }, args, innerAction),
      tool,
      action,
    );
  }
  return makePreview({
    tool,
    risk: "medium",
    argsPreview: { action, ...(redactSensitiveObject(args) as Record<string, unknown>) },
    operationLabel: getHostI18n().t("ai.chat.homepageWidgetAction", { value: String(action) }),
    targetSummary: getHostI18n().t("ai.permission.homepageWidget"),
    impactSummary: getHostI18n().t("ai.chat.updatesTheWidgetOrItsBusinessData"),
    riskReason: getHostI18n().t("ai.chat.thisChangesWidgetDataVerifyTheTargetAndRevision"),
    sections: [],
  });
}

/** 把旧工具预览的身份改写为 homepage_components，并保留完整 dotted action。 */
function withHomepageComponentsIdentity(
  preview: ToolPermissionPreview,
  tool: NativeTool,
  action: string,
): ToolPermissionPreview {
  return {
    ...preview,
    toolName: "homepage_components",
    title: tool.title ?? getHostI18n().t("ai.permission.homepageWidget"),
    argsPreview: { ...(preview.argsPreview ?? {}), action },
  };
}

function buildHomepageComponentPreview(tool: NativeTool, args: Record<string, unknown>, action: string): ToolPermissionPreview {
  if (tool.name === "homepage_music") {
    const playback = ["play", "pause", "resume", "next", "previous", "seek", "set_volume"].includes(action);
    const deletePlaylist = action === "delete_playlist";
    const labels: Record<string, string> = { create_playlist: getHostI18n().t("ai.chat.createServerPlaylist"), rename_playlist: getHostI18n().t("ai.chat.renameServerPlaylist"), delete_playlist: getHostI18n().t("ai.chat.deleteServerPlaylist"), add_to_playlist: getHostI18n().t("ai.chat.addSongToServerPlaylist"), remove_from_playlist: getHostI18n().t("ai.chat.removeSongFromServerPlaylist"), favorite: getHostI18n().t("ai.chat.saveServerSongToFavorites"), unfavorite: getHostI18n().t("ai.chat.removeServerSongFromFavorites"), play: getHostI18n().t("ai.chat.playSong"), pause: getHostI18n().t("ai.chat.pause"), resume: getHostI18n().t("ai.chat.resume"), next: getHostI18n().t("mobile.music.nextTrack"), previous: getHostI18n().t("mobile.music.previousTrack"), seek: getHostI18n().t("ai.chat.seek"), set_volume: getHostI18n().t("ai.chat.setVolume") };
    const target = String(args.trackId ?? args.playlistId ?? args.name ?? getHostI18n().t("ai.chat.currentPlayer"));
    return makePreview({ tool, risk: deletePlaylist ? "high" : playback ? "low" : "medium", operationLabel: labels[action] ?? getHostI18n().t("ai.chat.updateMusicData"), targetSummary: sanitizePreviewText(target, 120), impactSummary: playback ? getHostI18n().t("ai.chat.controlsAnOpenPlayerAnInactivePlayerIsNot") : getHostI18n().t("ai.chat.updatesAPlaylistOrFavoritesOnTheServer"), argsPreview: redactSensitiveObject(args) as Record<string, unknown>, sections: [
      ...(args.name ? [{ label: getHostI18n().t("ai.permission.playlistName"), value: sanitizePreviewText(args.name, 120) }] : []),
      ...(args.playlistId ? [{ label: "Playlist ID", value: sanitizePreviewText(args.playlistId, 120) }] : []),
      ...(args.trackId ? [{ label: "Track ID", value: sanitizePreviewText(args.trackId, 120) }] : []),
      ...(typeof args.volume === "number" ? [{ label: getHostI18n().t("widget.media.volume"), value: String(args.volume) }] : []),
      ...(typeof args.seconds === "number" ? [{ label: getHostI18n().t("ai.permission.goTo"), value: getHostI18n().t("ai.chat.seconds", { value: String(args.seconds) }) }] : []),
    ], warnings: deletePlaylist ? [getHostI18n().t("ai.chat.permanentlyDeletesTheServerPlaylist")] : undefined });
  }
  if (tool.name === "homepage_review") {
    const plan = args.plan && typeof args.plan === "object" ? args.plan as Record<string, unknown> : args;
    const remove = action === "remove";
    return makePreview({ tool, risk: remove ? "high" : "medium", operationLabel: remove ? getHostI18n().t("ai.chat.removeReviewPlan") : action === "schedule" ? getHostI18n().t("ai.chat.scheduleReview") : getHostI18n().t("ai.chat.updateReviewPlan"), targetSummary: sanitizePreviewText(args.targetId ?? getHostI18n().t("ai.chat.reviewTarget"), 120), impactSummary: remove ? getHostI18n().t("ai.chat.removesOnlyThePluginReviewPlanTheSiyuanDocument") : getHostI18n().t("ai.chat.updatesTheReviewIndexAndAddsAReviewLog"), argsPreview: redactSensitiveObject(args) as Record<string, unknown>, sections: [
      ...(args.targetType ? [{ label: getHostI18n().t("workspaces.habits.goalType"), value: String(args.targetType) }] : []),
      ...(plan.nextDate ? [{ label: getHostI18n().t("workspaces.review.nextReview"), value: String(plan.nextDate) }] : []),
      ...(plan.plan ? [{ label: getHostI18n().t("workspaces.diary.plan"), value: String(plan.plan) }] : []),
    ], warnings: remove ? [getHostI18n().t("ai.chat.removesOnlyThePluginReviewPlanTheSiyuanDocument")] : undefined });
  }
  if (tool.name === "homepage_favorites") {
    const deleteGroup = action === "delete_group";
    const remove = action === "remove";
    const warnings = deleteGroup ? [getHostI18n().t("ai.chat.movesFavoritesToUngroupedTheirSiyuanDocumentsAreKept", { value: String(args.expectedItemCount ?? 0) })] : remove ? [getHostI18n().t("ai.chat.removesTheFavoriteTheSiyuanDocumentIsKept")] : undefined;
    return makePreview({ tool, risk: deleteGroup ? "high" : "medium", operationLabel: deleteGroup ? getHostI18n().t("ai.chat.deleteFavoritesGroup") : remove ? getHostI18n().t("ai.chat.removeFavorite") : getHostI18n().t("ai.chat.updateFavorites"), targetSummary: sanitizePreviewText(args.docId ?? args.groupId ?? args.name ?? getHostI18n().t("ai.chat.favorites"), 120), impactSummary: deleteGroup ? getHostI18n().t("ai.chat.deletesTheGroupAndMovesItsFavoritesToUngrouped") : getHostI18n().t("ai.chat.updatesTheFavoritesIndex"), argsPreview: redactSensitiveObject(args) as Record<string, unknown>, sections: deleteGroup ? [{ label: getHostI18n().t("ai.permission.moveToUngrouped"), value: String(args.expectedItemCount ?? 0) }] : [], warnings });
  }
  if (tool.name === "homepage_anniversary") {
    const patch = args.patch && typeof args.patch === "object" ? args.patch as Record<string, unknown> : {};
    const values = action === "update" || action === "update_category" ? patch : args;
    const permanent = action === "delete_permanently";
    const deleteCategory = action === "delete_category";
    const labels: Record<string, string> = { add: getHostI18n().t("ai.chat.addCountdownEvent"), update: getHostI18n().t("ai.chat.editCountdownEvent"), archive: getHostI18n().t("ai.chat.archiveCountdownEvent"), restore: getHostI18n().t("ai.chat.restoreCountdownEvent"), delete_permanently: getHostI18n().t("ai.chat.permanentlyDeleteCountdownEvent"), create_category: getHostI18n().t("ai.chat.createCountdownCategory"), update_category: getHostI18n().t("ai.chat.updateCountdownCategory"), archive_category: getHostI18n().t("ai.chat.archiveCountdownCategory"), delete_category: getHostI18n().t("ai.chat.deleteCountdownCategory") };
    const target = String(args.eventId ?? args.categoryId ?? values.name ?? getHostI18n().t("ai.chat.countdownEvents"));
    const warnings = permanent ? [getHostI18n().t("ai.chat.thisPermanentlyDeletesTheEvent")] : deleteCategory ? [getHostI18n().t("ai.chat.movesEventsTo", { value: String(args.expectedEventCount ?? 0), detail: String(args.moveToCategoryId ? `分类 ${args.moveToCategoryId}` : "未分组") })] : undefined;
    return makePreview({ tool, risk: permanent || deleteCategory ? "high" : "medium", operationLabel: labels[action] ?? getHostI18n().t("ai.chat.updateCountdownEvent"), targetSummary: sanitizePreviewText(target, 120), impactSummary: permanent ? getHostI18n().t("ai.chat.permanentlyDeletesTheEventItCannotBeRecovered") : deleteCategory ? getHostI18n().t("ai.chat.deletesTheCategoryAndMovesItsEvents") : getHostI18n().t("ai.chat.writesCountdownData"), argsPreview: redactSensitiveObject({ ...args, patch: values }) as Record<string, unknown>, sections: [
      ...(values.name ? [{ label: getHostI18n().t("workspaces.habits.name"), value: sanitizePreviewText(values.name, 120) }] : []),
      ...(values.date ? [{ label: getHostI18n().t("widget.tasks.date"), value: String(values.date) }] : []),
      ...(values.kind ? [{ label: getHostI18n().t("widget.viz.type"), value: String(values.kind) }] : []),
      ...(deleteCategory ? [{ label: getHostI18n().t("ai.permission.eventsAffected"), value: String(args.expectedEventCount ?? 0) }, { label: getHostI18n().t("ai.permission.destination"), value: String(args.moveToCategoryId ?? getHostI18n().t("widget.time.ungrouped")) }] : []),
    ], warnings });
  }
  if (tool.name === "homepage_fixed_assets") {
    const values = action === "update" && args.patch && typeof args.patch === "object" ? args.patch as Record<string, unknown> : args;
    const target = String(args.assetId ?? values.name ?? getHostI18n().t("widget.fixedAssets.title"));
    return makePreview({
      tool,
      risk: action === "archive" ? "high" : "medium",
      operationLabel: action === "add" ? getHostI18n().t("ai.chat.addFixedAsset") : action === "update" ? getHostI18n().t("ai.chat.editFixedAsset") : getHostI18n().t("ai.chat.archiveFixedAsset"),
      targetSummary: sanitizePreviewText(target, 120),
      impactSummary: action === "archive" ? getHostI18n().t("ai.chat.archivesTheRecordSoItCanBeRestoredLater") : getHostI18n().t("ai.chat.writesFixedAssetsData"),
      argsPreview: redactSensitiveObject({ ...args, patch: values }) as Record<string, unknown>,
      sections: [
        ...(values.name ? [{ label: getHostI18n().t("workspaces.habits.name"), value: sanitizePreviewText(values.name, 120) }] : []),
        ...(typeof values.purchasePrice === "number" ? [{ label: getHostI18n().t("ai.permission.purchasePrice"), value: String(values.purchasePrice) }] : []),
        ...(typeof values.extraCost === "number" ? [{ label: getHostI18n().t("ai.permission.extraCost"), value: String(values.extraCost) }] : []),
        ...(values.purchaseDate ? [{ label: getHostI18n().t("workspaces.money.purchaseDate"), value: String(values.purchaseDate) }] : []),
        ...(values.category ? [{ label: getHostI18n().t("workspaces.review.category2"), value: String(values.category) }] : []),
      ],
      warnings: action === "archive" ? [getHostI18n().t("ai.chat.archivesTheRecord")] : undefined,
    });
  }
  if (tool.name === "homepage_accounting") {
    const labels: Record<string, string> = { add_record: getHostI18n().t("ai.chat.addTransaction"), update_record: getHostI18n().t("ai.chat.editTransaction"), archive_record: getHostI18n().t("ai.chat.archiveTransaction"), add_account: getHostI18n().t("ai.chat.addAccount"), update_account: getHostI18n().t("ai.chat.editAccount"), archive_account: getHostI18n().t("ai.chat.archiveAccount") };
    const patch = args.patch && typeof args.patch === "object" ? args.patch as Record<string, unknown> : {};
    const values = action === "update_record" || action === "update_account" ? patch : args;
    const direction = values.direction === "income" ? getHostI18n().t("workspaces.money.income") : values.direction === "transfer" ? getHostI18n().t("workspaces.money.transfer") : getHostI18n().t("ai.chat.expense");
    const amount = typeof values.amount === "number" ? `${values.amount} ${values.currency ?? "CNY"}` : "";
    const target = String(args.recordId ?? args.accountId ?? values.title ?? values.name ?? getHostI18n().t("ai.chat.accounting"));
    const sections = [
      ...(values.direction ? [{ label: getHostI18n().t("widget.viz.type"), value: direction }] : []),
      ...(amount ? [{ label: getHostI18n().t("ai.permission.amount"), value: amount }] : []),
      ...(values.date ? [{ label: getHostI18n().t("widget.tasks.date"), value: String(values.date) }] : []),
      ...(values.categoryPrimary ? [{ label: getHostI18n().t("workspaces.review.category2"), value: String(values.categoryPrimary) }] : []),
      ...(values.account ? [{ label: getHostI18n().t("workspaces.money.accounts"), value: String(values.account) }] : []),
      ...(values.title ? [{ label: getHostI18n().t("widget.viz.heading"), value: sanitizePreviewText(values.title, 120) }] : []),
    ];
    return makePreview({ tool, risk: action === "archive_record" || action === "archive_account" ? "high" : "medium", operationLabel: labels[action] ?? getHostI18n().t("ai.chat.updateAccountingData"), targetSummary: sanitizePreviewText(target, 120), impactSummary: action.startsWith("archive_") ? getHostI18n().t("ai.chat.archivesTheRecordSoItCanBeRestoredLater") : getHostI18n().t("ai.chat.writesAccountingData"), argsPreview: redactSensitiveObject({ ...args, patch: values }) as Record<string, unknown>, sections, warnings: action.startsWith("archive_") ? [getHostI18n().t("ai.chat.archivesTheRecord")] : undefined });
  }
  if (tool.name === "homepage_quick_note" && action === "write") {
    const content = typeof args.content === "string" ? sanitizePreviewText(args.content, 300) : "";
    return makePreview({ tool, operationLabel: getHostI18n().t("ai.chat.appendQuickNote"), targetSummary: getHostI18n().t("ai.chat.configuredQuickNoteDestination"), impactSummary: getHostI18n().t("ai.chat.appendsCharactersUsingYourSettings", { value: String(content.length) }), argsPreview: { content: content ? getHostI18n().t("ai.chat.characters2", { value: String(content.length) }) : "" }, sections: [{ label: getHostI18n().t("ai.permission.contentPreview"), value: content }], warnings: [getHostI18n().t("ai.chat.usesTheConfiguredDestinationAndTimestampFormat")] });
  }
  if (tool.name === "homepage_focus" && action === "record_session") {
    return makePreview({ tool, operationLabel: getHostI18n().t("ai.chat.logFocusSession"), targetSummary: getHostI18n().t("ai.chat.to", { value: String(args.startedAt ?? ""), detail: String(args.endedAt ?? "") }), impactSummary: getHostI18n().t("ai.chat.focusedForSecondsStatus", { value: String(args.actualFocusSeconds ?? 0), detail: String(args.status ?? "") }), argsPreview: { startedAt: args.startedAt, endedAt: args.endedAt, actualFocusSeconds: args.actualFocusSeconds, status: args.status }, sections: [{ label: getHostI18n().t("ai.permission.plannedDuration"), value: getHostI18n().t("ai.chat.seconds", { value: String(args.plannedSeconds ?? 0) }) }, { label: getHostI18n().t("ai.permission.actualDuration"), value: getHostI18n().t("ai.chat.seconds", { value: String(args.actualFocusSeconds ?? 0) }) }, { label: getHostI18n().t("workspaces.diary.status"), value: String(args.status ?? "") }] });
  }
  return makePreview({ tool, operationLabel: getHostI18n().t("ai.chat.updateWidgetData"), targetSummary: tool.title, argsPreview: redactSensitiveObject(args) as Record<string, unknown> });
}

export function buildToolPermissionPreview(tool: NativeTool, args: Record<string, unknown>): ToolPermissionPreview {
  const action = typeof args.action === "string" ? args.action : "";
  const nestedArgs = args.args && typeof args.args === "object"
    ? args.args as Record<string, unknown>
    : {};
  if (tool.name === "diary_task" && action) {
    if (action === "ensure_structure") return buildManageDiaryStructurePreview(tool, nestedArgs);
    if (action === "manage_task") return buildManageDiaryTaskPreview(tool, nestedArgs);
    if (action === "manage_record") return buildManageDiaryRecordPreview(tool, nestedArgs);
    if (action === "manage_review") return buildManageDiaryReviewPreview(tool, nestedArgs);
  }
  if (tool.name === "homepage_components" && action) {
    return buildHomepageComponentsPreview(tool, nestedArgs, action);
  }
  if (tool.name === "homepage_manage" && action) {
    return buildHomepageManagePreview(tool, nestedArgs, action);
  }
  if (tool.name === "web_fetch" && action === "http_post") {
    return buildWebHttpPostPreview(tool, nestedArgs);
  }
  if (tool.name === "skill_manage" && action === "install") {
    return buildSkillInstallPreview(tool, nestedArgs);
  }
  if (tool.name === "skill_manage" && (action === "uninstall" || action === "reindex")) {
    return buildSkillMaintenancePreview(tool, nestedArgs, action);
  }
  if (tool.name === "notebrain_file" && (action === "write_file" || action === "delete_path")) {
    return buildNotebrainFileWritePreview(tool, nestedArgs, action);
  }
  if (tool.name === "mcp_manage" && (action === "save_server" || action === "delete_server" || action === "sync_tools")) {
    return buildMcpManagementPreview(tool, nestedArgs, action);
  }
  if (tool.name.startsWith("mcp__")) {
    return buildMcpToolPreview(tool, args);
  }

  if (tool.name === "memory_manage" && action === "forget") {
    const id = typeof nestedArgs.id === "string" ? nestedArgs.id : "";
    return makePreview({
      tool,
      risk: "high",
      argsPreview: { action, id },
      operationLabel: getHostI18n().t("ai.chat.permanentlyForgetAMemory"),
      targetSummary: id ? getHostI18n().t("ai.chat.memory", { value: String(id) }) : getHostI18n().t("ai.chat.memoryNotIdentified"),
      impactSummary: getHostI18n().t("ai.chat.removesThisMemoryFromAllAgentEntryPoints"),
      riskReason: getHostI18n().t("ai.chat.thisGlobalDeletionCannotBeUndone"),
      summary: getHostI18n().t("ai.chat.permanentlyDeleteFromTheMemoryCenter", { value: String(id || "一条记忆") }),
    });
  }

  if (tool.name === "update_attribute_view_cell") {
    return buildUpdateAttributeViewCellPreview(tool, args);
  }
  if (tool.name === "add_attribute_view_key") {
    return buildAddAttributeViewKeyPreview(tool, args);
  }
  if (tool.name === "add_attribute_view_rows") {
    return buildAddAttributeViewRowsPreview(tool, args);
  }
  if (tool.name === "remove_attribute_view_key") {
    return buildRemoveAttributeViewKeyPreview(tool, args);
  }
  if (tool.name === "remove_attribute_view_rows") {
    return buildRemoveAttributeViewRowsPreview(tool, args);
  }
  if (tool.name === "clear_attribute_view_cell") {
    return buildClearAttributeViewCellPreview(tool, args);
  }

  if (tool.name === "manage_diary_structure") {
    return buildManageDiaryStructurePreview(tool, args);
  }
  if (tool.name === "manage_diary_review") {
    return buildManageDiaryReviewPreview(tool, args);
  }
  if (tool.name === "manage_diary_task") {
    return buildManageDiaryTaskPreview(tool, args);
  }
  if (tool.name === "manage_diary_record") {
    return buildManageDiaryRecordPreview(tool, args);
  }
  if (TASK_DIARY_WRITE_TOOLS.has(tool.name)) {
    return buildGenericTaskDiaryWritePreview(tool, args);
  }

  if (tool.name in SIYUAN_ACTION_PREVIEW_TITLES) {
    return buildSiyuanActionPreview(tool, args);
  }

  if (action && Object.keys(nestedArgs).length > 0) {
    const safeArgs = redactSensitiveObject(nestedArgs) as Record<string, unknown>;
    return makePreview({
      tool,
      argsPreview: { action, args: safeArgs },
      operationLabel: action,
      targetSummary: tool.title,
      impactSummary: getHostI18n().t("ai.chat.runAndSaveTheResultingData", { value: String(action) }),
      sections: [{ label: getHostI18n().t("ai.permission.arguments"), value: JSON.stringify(safeArgs, null, 2) }],
    });
  }

  const argsPreview: Record<string, unknown> = {};
  const safeParts: string[] = [];
  for (const [key, value] of Object.entries(args)) {
    if (SAFE_ARG_KEYS.has(key)) {
      argsPreview[key] = compactValue(value);
      safeParts.push(`${key}=${compactValue(value)}`);
    }
  }
  return {
    toolName: tool.name,
    title: tool.title,
    readOnly: tool.readOnly,
    risk: tool.readOnly ? "low" : HIGH_RISK_NAMES.has(tool.name) ? "high" : "medium",
    argsPreview,
    summary: safeParts.length > 0 ? safeParts.join(", ") : undefined,
  };
}
