import { getHostI18n } from "@/i18n/pluginI18n";
import type { AgentWorkbenchEvent } from "../contracts/turn-event";
import {
  inspectAgentRunResume,
  type AgentRunCheckpoint,
} from "../../agent-core/session/agent-run-checkpoint";

export const PROVIDER_OUTPUT_TRUNCATED_ERROR_CODE = "provider_output_truncated";

export function getFinalWorkbenchDoneStatus(
  events: readonly AgentWorkbenchEvent[] | undefined,
): "answer_ready" | "failed" | "cancelled" | undefined {
  if (!events) return undefined;
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.type === "done") return event.status;
  }
  return undefined;
}

export function hasSettledWorkbenchTerminal(
  events: readonly AgentWorkbenchEvent[] | undefined,
): boolean {
  const status = getFinalWorkbenchDoneStatus(events);
  return status === "answer_ready" || status === "failed";
}

export function hasWorkbenchErrorCode(
  events: readonly AgentWorkbenchEvent[] | undefined,
  code: string,
): boolean {
  return events?.some((event) => event.type === "error" && event.code === code) ?? false;
}

export function isProviderOutputTruncatedWorkbench(
  events: readonly AgentWorkbenchEvent[] | undefined,
): boolean {
  return hasWorkbenchErrorCode(events, PROVIDER_OUTPUT_TRUNCATED_ERROR_CODE);
}

export interface WorkbenchRunPresentation {
  active: boolean;
  label: string;
  status: "idle" | "preparing" | "waiting_model" | "executing_tool" | "waiting_confirmation" | "retrying" | "finalizing" | "completed" | "failed" | "cancelled";
}

export function getWorkbenchRunPresentation(
  events: readonly AgentWorkbenchEvent[] | undefined,
): WorkbenchRunPresentation {
  const doneStatus = getFinalWorkbenchDoneStatus(events);
  if (doneStatus === "answer_ready") return { active: false, label: getHostI18n().t("ai.errors.completed"), status: "completed" };
  if (doneStatus === "failed") return { active: false, label: getHostI18n().t("ai.errors.failed"), status: "failed" };
  if (doneStatus === "cancelled") return { active: false, label: getHostI18n().t("notifications.center.delivery.cancelled"), status: "cancelled" };

  const hasRunStarted = events?.some((event) => event.type === "run_started") ?? false;
  const last = [...(events ?? [])].reverse().find((event) => event.type !== "usage");
  if (!last) return { active: false, label: getHostI18n().t("ai.errors.preparing"), status: "idle" };
  if (last.type === "error") return { active: false, label: getHostI18n().t("ai.errors.failed"), status: "failed" };
  if (!hasRunStarted) return { active: false, label: getHostI18n().t("ai.errors.interrupted"), status: "idle" };
  if (last.type === "permission_required") return { active: true, label: getHostI18n().t("ai.errors.awaitingConfirmation"), status: "waiting_confirmation" };
  if (last.type === "tool_start") return { active: true, label: getHostI18n().t("ai.errors.runningATool"), status: "executing_tool" };
  if (last.type === "tool_call_delta") return { active: true, label: getHostI18n().t("ai.errors.preparingATool"), status: "preparing" };
  if (last.type === "model_started") return { active: true, label: getHostI18n().t("ai.errors.waitingForTheModel"), status: "waiting_model" };
  if (last.type === "assistant_final") return { active: true, label: getHostI18n().t("ai.errors.finishingTheAnswer"), status: "finalizing" };
  if (last.type === "notice") {
    if (/重试|retry/i.test(last.message)) return { active: true, label: getHostI18n().t("ai.errors.retrying"), status: "retrying" };
    if (/压缩|整理上下文/.test(last.message)) return { active: true, label: getHostI18n().t("ai.errors.compactingContext"), status: "preparing" };
    return { active: true, label: last.message, status: "preparing" };
  }
  if (last.type === "tool_result" || last.type === "permission_resolved") {
    return { active: true, label: getHostI18n().t("ai.errors.continuing"), status: "waiting_model" };
  }
  return { active: true, label: getHostI18n().t("ai.errors.preparing2"), status: "preparing" };
}

export interface AgentRecoveryPresentation {
  resumable: boolean;
  title: string;
  summary: string;
}

export function getAgentRecoveryPresentation(
  checkpoint: AgentRunCheckpoint,
  events: readonly AgentWorkbenchEvent[] | undefined,
): AgentRecoveryPresentation {
  const decision = inspectAgentRunResume(checkpoint);
  const completedTools = events?.filter((event) => event.type === "tool_result" && event.result.ok).length ?? 0;
  const prefix = completedTools > 0 ? getHostI18n().t("ai.errors.toolStepsCompleted", { value: String(completedTools) }) : getHostI18n().t("ai.errors.noToolStepsCompletedYet");

  if (decision.resumable) {
    return {
      resumable: true,
      title: getHostI18n().t("ai.errors.canResumeFromASafeCheckpoint"),
      summary: getHostI18n().t("ai.errors.noActionsRequireReplayOrHaveUnknownResultsResume", { value: String(prefix) }),
    };
  }

  const reason = decision.reason === "no_progress"
    ? getHostI18n().t("ai.errors.theModelReturnedNoUsableOutputAfterResumingRetry")
    : decision.reason === "side_effect_unknown"
    ? getHostI18n().t("ai.errors.thePreviousActionHasAnUnknownResultResumeIs")
    : decision.reason === "confirmation_pending"
      ? getHostI18n().t("ai.errors.thePendingConfirmationExpiredWhenTheRunStopped")
      : decision.reason === "tool_pending"
        ? getHostI18n().t("ai.errors.plannedToolCallsWerePendingWhenTheRunStopped")
        : getHostI18n().t("ai.errors.thisRunHasEnded");
  return {
    resumable: false,
    title: decision.reason === "no_progress" ? getHostI18n().t("ai.errors.resumeMadeNoProgress") : getHostI18n().t("ai.errors.confirmAgain"),
    summary: `${prefix}${reason}`,
  };
}
