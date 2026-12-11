import { getHostI18n } from "@/i18n/pluginI18n";
import type { NativeTool } from "../tools/native-tool";
import { buildToolPermissionPreview } from "./write-preview-builder";
import { RegisteredConfirmationBridge, type ToolConfirmationBridge } from "./confirmation-bridge";
import type { ToolPermissionDecision, ToolPermissionPreview } from "./tool-preview";

export interface ToolPermissionGate {
  check(params: {
    tool: NativeTool;
    args: Record<string, unknown>;
    onPermissionRequired?: (preview: ToolPermissionPreview) => void;
  }): Promise<{
    decision: ToolPermissionDecision;
    preview: ToolPermissionPreview;
  }>;
}

/**
 * Default permission gate — for readOnly tools returns allow immediately,
 * for write tools delegates to the bridge.
 *
 * `autoAllowedToolNames`: trusted entries that skip the confirmation dialog.
 * Each entry may be either:
 *   - A bare tool name: trusted at tool level.
 *     Used for direct tools without action and for backwards compatibility.
 *   - A "toolName:actionName" pair (e.g. "siyuan_doc_edit:delete_blocks"):
 *     trusted at action level. Only matched when args.action === actionName.
 *
 * Trusted entries still go through preview (to obtain confirmationId),
 * safety checks, duplicate-write guards and validateInputForPreview.
 * A safety/deny verdict returned by preview is never bypassed by trust.
 */
export class DefaultToolPermissionGate implements ToolPermissionGate {
  private readonly autoAllowedNames: Set<string>;

  constructor(
    private readonly bridge: ToolConfirmationBridge = new RegisteredConfirmationBridge(),
    autoAllowedToolNames?: string[],
    private readonly unattendedWritePolicy: "deny" | "safe" = "deny",
  ) {
    this.autoAllowedNames = new Set(autoAllowedToolNames ?? []);
  }

  async check(params: {
    tool: NativeTool;
    args: Record<string, unknown>;
    onPermissionRequired?: (preview: ToolPermissionPreview) => void;
  }): Promise<{
    decision: ToolPermissionDecision;
    preview: ToolPermissionPreview;
  }> {
    const preview = buildToolPermissionPreview(params.tool, params.args);

    if (params.tool.readOnly) {
      return { decision: { type: "allow" }, preview };
    }

    // Write tools: always run preview to obtain confirmationId
    if (params.tool.preview) {
      try {
        const previewData = await params.tool.preview(params.args);
        const data = previewData && typeof previewData === "object"
          ? previewData as Record<string, unknown>
          : undefined;
        if (data?.displayMode) preview.displayMode = data.displayMode as ToolPermissionPreview["displayMode"];
        if (typeof data?.confirmationId === "string") preview.confirmationId = data.confirmationId;
        if (data?.editDiffPreview) preview.editDiffPreview = data.editDiffPreview as ToolPermissionPreview["editDiffPreview"];
        if (data?.arrowFlow) preview.arrowFlow = data.arrowFlow as ToolPermissionPreview["arrowFlow"];
        if (data?.argsPreview && typeof data.argsPreview === "object") {
          preview.argsPreview = data.argsPreview as Record<string, unknown>;
        }
        if (typeof data?.summary === "string") preview.summary = data.summary;
        if (typeof data?.title === "string") preview.title = data.title;
        if (typeof data?.risk === "string") preview.risk = data.risk as ToolPermissionPreview["risk"];
        if (typeof data?.operationLabel === "string") preview.operationLabel = data.operationLabel;
        if (typeof data?.targetSummary === "string") preview.targetSummary = data.targetSummary;
        if (typeof data?.impactSummary === "string") preview.impactSummary = data.impactSummary;
        if (typeof data?.riskReason === "string") preview.riskReason = data.riskReason;
        if (Array.isArray(data?.warnings)) preview.warnings = data.warnings.filter((item): item is string => typeof item === "string");
        if (typeof data?.missingPreviewReason === "string") preview.missingPreviewReason = data.missingPreviewReason;
        if (Array.isArray(data?.sections)) {
          preview.sections = data.sections.filter((item): item is { label: string; value: string } => (
            !!item
            && typeof item === "object"
            && typeof (item as { label?: unknown }).label === "string"
            && typeof (item as { value?: unknown }).value === "string"
          ));
        }
        if (data?.permissionAction === "deny") {
          return {
            decision: {
              type: "deny",
              reason: typeof data.permissionReason === "string" ? data.permissionReason : getHostI18n().t("ai.permission.theToolPermissionPolicyDeniedThisAction"),
              reasonCode: typeof data.permissionReasonCode === "string" ? data.permissionReasonCode : undefined,
            },
            preview,
          };
        }
        if (data?.permissionAction === "allow") {
          return { decision: { type: "allow" }, preview };
        }
      } catch (err) {
        // preview failure on a trusted tool cannot blindly execute
        preview.summary = err instanceof Error
          ? getHostI18n().t("ai.permission.couldNotBuildThePreview", { value: String(err.message) })
          : getHostI18n().t("ai.permission.couldNotBuildThePreview2");
        return { decision: { type: "deny", reason: getHostI18n().t("ai.permission.theActionWasBlockedBecauseItsPreviewFailed") }, preview };
      }
    }

    // Tool-level trusted (e.g. MCP trusted): auto-allow after preview
    // Preview still ran above to obtain confirmationId, edit diffs, safety checks.
    if (params.tool.safety?.requiresConfirmation === false) {
      return { decision: { type: "allow" }, preview };
    }

    // User-trusted entries: auto-allow after preview.
    // Resolve args.action for aggregate tools so trust can be configured at action level.
    const actionName = typeof params.args.action === "string" ? params.args.action : undefined;
    const toolLevelTrusted = this.autoAllowedNames.has(params.tool.name);
    const actionLevelTrusted = actionName
      ? this.autoAllowedNames.has(`${params.tool.name}:${actionName}`)
      : false;
    if (toolLevelTrusted || actionLevelTrusted) {
      return { decision: { type: "allow" }, preview };
    }

    if (this.unattendedWritePolicy === "safe") {
      return { decision: decideUnattendedWrite(preview), preview };
    }

    // Default: show confirmation dialog
    params.onPermissionRequired?.(preview);
    const decision = await this.bridge.request(preview);
    return { decision, preview };
  }
}

export function decideUnattendedWrite(preview: ToolPermissionPreview): ToolPermissionDecision {
  return preview.risk === "high"
    ? { type: "deny", reason: getHostI18n().t("ai.permission.highRiskWritesRequireUserApprovalAndCannotRun"), reasonCode: "automation_high_risk_write_denied" }
    : { type: "allow" };
}
