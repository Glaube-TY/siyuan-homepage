import { getHostI18n } from "@/i18n/pluginI18n";
/**
 * 将 Agent Workbench 内部错误码 / 错误消息映射为用户可读提示。
 *
 * 原则：
 * - 内部错误码和服务商原始错误只进入 debug/trace
 * - 用户可见错误使用词典
 */

export interface UserFacingAgentError {
  title: string;
  message: string;
  suggestion?: string;
}

export interface CompletedStepsSummary {
  text: string;
}

export interface AgentTurnDisplayError {
  title: string;
  message: string;
  suggestion?: string;
  completedStepsSummary?: string;
}

function appendBudgetDiagnostic(base: string, message: string | undefined): string {
  const marker = "【预算诊断】";
  const start = message?.indexOf(marker) ?? -1;
  return start >= 0 ? `${base} ${message!.slice(start, start + 520)}` : base;
}

/**
 * 根据内部错误码 / 错误消息映射为用户可读错误。
 */
export function mapAgentErrorToUserFacing(input: {
  agentErrorCode?: string;
  message?: string;
}): UserFacingAgentError {
  const code = (input.agentErrorCode ?? "").toLowerCase();

  // 超时
  if (code.includes("agent_timeout") || code.includes("provider_timeout") || code.includes("stream_idle_timeout")) {
    return {
      title: getHostI18n().t("ai.errors.modelTimedOut"),
      message: getHostI18n().t("ai.errors.theModelDidNotRespondInTimeThisRun"),
      suggestion: getHostI18n().t("ai.errors.retryOrSwitchToAMoreResponsiveModel"),
    };
  }

  // 没有可执行内容
  if (code.includes("empty_content") || code.includes("empty_response")) {
    return {
      title: getHostI18n().t("ai.errors.modelReturnedNoUsableContent"),
      message: getHostI18n().t("ai.errors.theModelReturnedNoUsableContentThisRunStopped"),
      suggestion: getHostI18n().t("ai.errors.retryOrSwitchToAMoreReliableChatModel"),
    };
  }

  if (code === "irreducible_context_overflow") {
    return {
      title: getHostI18n().t("ai.errors.contextWindowIsTooSmall"),
      message: appendBudgetDiagnostic(getHostI18n().t("ai.errors.agentSBaseContextExceedsTheModelWindowNo"), input.message),
      suggestion: getHostI18n().t("ai.errors.shortenTheQuestionRemoveAttachmentsOrChooseALarger"),
    };
  }

  if (code === "provider_toolset_budget_exceeded") {
    return {
      title: getHostI18n().t("ai.errors.toolDefinitionsExceedTheContextBudget"),
      message: appendBudgetDiagnostic(getHostI18n().t("ai.errors.theToolDefinitionsCannotFitInTheContextWindow"), input.message),
      suggestion: getHostI18n().t("ai.errors.useAgentToolHelpToActivateOnlyTheNeeded"),
    };
  }

  if (code === "context_budget_exceeded" || code === "conversation_context_budget_exceeded") {
    return {
      title: getHostI18n().t("ai.errors.conversationContextIsTooLong"),
      message: appendBudgetDiagnostic(getHostI18n().t("ai.errors.theHistoryCouldNotBeCompactedToFitThe"), input.message),
      suggestion: getHostI18n().t("ai.errors.shortenTheQuestionOrChooseALargerContextWindow"),
    };
  }

  // 输出被截断
  if (code.includes("output_truncated")) {
    return {
      title: getHostI18n().t("ai.errors.modelOutputWasTruncated"),
      message: getHostI18n().t("ai.errors.theModelReachedItsOutputLimitThisRunStopped"),
      suggestion: getHostI18n().t("ai.errors.increaseTheOutputLimitInModelSettingsAndRetry"),
    };
  }

  // 内容被过滤
  if (code.includes("content_filtered")) {
    return {
      title: getHostI18n().t("ai.errors.modelOutputWasFiltered"),
      message: getHostI18n().t("ai.errors.theProviderFilteredTheOutputThisRunStopped"),
      suggestion: getHostI18n().t("ai.errors.retryWithAModelSuitedToAgentOrSplit"),
    };
  }

  // 终稿证据与校验错误
  if (code === "missing_citation_reference") {
    return {
      title: getHostI18n().t("ai.errors.sourceCitationsCouldNotBeVerified"),
      message: getHostI18n().t("ai.errors.theAnswerUsedExternalSourcesWithoutValidCitationsThis"),
      suggestion: getHostI18n().t("ai.errors.retryAndAskTheModelToIncludeExplicitCitations"),
    };
  }

  if (code === "final_answer_validation_failed") {
    return {
      title: getHostI18n().t("ai.errors.finalAnswerDidNotPassValidation"),
      message: getHostI18n().t("ai.errors.theFinalAnswerDidNotPassTheConsistencyAnd"),
      suggestion: getHostI18n().t("ai.errors.retryOrChooseAModelSuitedToAgentTasks"),
    };
  }

  if (code === "required_web_search_failed") {
    return {
      title: getHostI18n().t("ai.errors.webSearchReturnedNoResults"),
      message: getHostI18n().t("ai.errors.webSearchFoundNoUsableResultsRetryOrChange"),
      suggestion: getHostI18n().t("ai.errors.tryAnotherSearchPhraseOrCheckTheFallbackProvider"),
    };
  }

  if (code === "required_web_not_used") {
    return {
      title: getHostI18n().t("ai.errors.webSearchDidNotFinish"),
      message: getHostI18n().t("ai.errors.thisQuestionRequiredWebSearchButTheModelDid"),
      suggestion: getHostI18n().t("ai.errors.retryOrChooseAModelThatSupportsAgentTool"),
    };
  }

  // 终稿 Composer 连续空流（已自动恢复一次仍失败）
  if (code === "final_answer_composer_empty") {
    return {
      title: getHostI18n().t("ai.errors.couldNotGenerateAFinalAnswer"),
      message: getHostI18n().t("ai.errors.finishedToolActionsStillApplyTheModelDidNot"),
      suggestion: getHostI18n().t("ai.errors.askForASummaryOfTheResultsBeforeAttempting"),
    };
  }

  // Agent 工具调用不兼容
  if (code.includes("native_tool") || code.includes("required_tool_choice") || code.includes("tool_call_not_supported")) {
    return {
      title: getHostI18n().t("ai.errors.modelDoesNotSupportAgentToolCalls"),
      message: getHostI18n().t("ai.errors.theModelCouldNotCompleteAgentToolCallsThis"),
      suggestion: getHostI18n().t("ai.errors.retryOrChooseAModelThatPassesTheAgent"),
    };
  }

  // HTTP 错误
  if (code.includes("http_401") || code === "provider_auth_failed") {
    return {
      title: getHostI18n().t("widget.media.authenticationFailed"),
      message: getHostI18n().t("ai.errors.theProviderRejectedTheApiKey"),
    };
  }
  if (code.includes("http_403")) {
    return {
      title: getHostI18n().t("ai.errors.permissionDenied"),
      message: getHostI18n().t("ai.errors.theApiKeyDoesNotGrantAccessToThis"),
    };
  }
  if (code.includes("http_429") || code === "provider_rate_limited") {
    return {
      title: getHostI18n().t("ai.errors.rateLimitReached"),
      message: getHostI18n().t("ai.errors.theProviderRateLimitOrQuotaWasReachedTry"),
    };
  }
  if (code.includes("http_5xx")) {
    return {
      title: getHostI18n().t("ai.errors.providerTemporarilyUnavailable"),
      message: getHostI18n().t("ai.errors.theProviderIsTemporarilyUnavailableTryLater"),
    };
  }
  if (code.includes("http_xxx") || code === "provider_http_error") {
    return {
      title: getHostI18n().t("ai.errors.modelRequestFailed"),
      message: getHostI18n().t("ai.errors.theModelRequestFailedThisRunStopped"),
      suggestion: getHostI18n().t("ai.errors.retryOrCheckTheModelSettings"),
    };
  }
  if (code.includes("network_error")) {
    return {
      title: getHostI18n().t("ai.errors.modelRequestFailed"),
      message: getHostI18n().t("ai.errors.theModelRequestFailedThisRunStopped"),
      suggestion: getHostI18n().t("ai.errors.retryOrCheckTheModelSettings"),
    };
  }

  // 安全边界错误
  if (code === "forbidden_field" || code === "forbidden_flow_control") {
    return {
      title: getHostI18n().t("ai.errors.theModelReturnedDisallowedFields"),
      message: getHostI18n().t("ai.errors.theModelReturnedDisallowedFieldsThisRunStopped"),
    };
  }

  // 工具参数不完整
  if (code.includes("invalid_args")) {
    return {
      title: getHostI18n().t("ai.errors.toolArgumentsAreIncomplete"),
      message: getHostI18n().t("ai.errors.invalidToolArgumentsTheActionDidNotFinish"),
      suggestion: getHostI18n().t("ai.errors.provideTheMissingInformationAndRetry"),
    };
  }

  // 模型调用失败
  if (code === "agent_model_call_failed") {
    return {
      title: getHostI18n().t("ai.errors.modelReturnedNoUsableContent2"),
      message: getHostI18n().t("ai.errors.theModelReturnedNoUsableContentThisRunStopped2"),
      suggestion: getHostI18n().t("ai.errors.retryOrSwitchToAMoreReliableModel"),
    };
  }

  // 模型输出格式不正确
  if (code === "invalid_agent_decision") {
    return {
      title: getHostI18n().t("ai.errors.invalidModelOutputFormat"),
      message: getHostI18n().t("ai.errors.theOutputDoesNotMatchTheExpectedAgentFormat"),
      suggestion: getHostI18n().t("ai.errors.retryOrChooseAMoreReliableChatModel"),
    };
  }

  if (code === "provider_output_truncated") {
    return {
      title: getHostI18n().t("ai.errors.answerReachedTheOutputLimit"),
      message: getHostI18n().t("ai.errors.theAnswerReachedTheOutputLimitAndMayBe"),
      suggestion: getHostI18n().t("ai.errors.askAgentToContinueOrIncreaseTheMaximumOutput"),
    };
  }

  if (code === "pseudo_tool_markup_blocked") {
    return {
      title: getHostI18n().t("ai.errors.incompatibleToolCallFormat"),
      message: getHostI18n().t("ai.errors.theModelReturnedUnsupportedToolCallsThisRunStopped"),
      suggestion: getHostI18n().t("ai.errors.retryIfItHappensAgainSelectAModelThat"),
    };
  }

  if (code === "agent_continuation_missing") {
    return {
      title: getHostI18n().t("ai.errors.theModelDidNotContinue"),
      message: getHostI18n().t("ai.errors.theModelDescribedItsNextStepWithoutMakingA"),
      suggestion: getHostI18n().t("ai.errors.retryIfItHappensAgainSelectAModelThat2"),
    };
  }

  // 模型主动停止
  if (code === "agent_stopped") {
    return {
      title: getHostI18n().t("ai.errors.theModelStopped"),
      message: getHostI18n().t("ai.errors.theModelEndedThisRun"),
    };
  }

  // 联网未使用
  if (code === "required_web_not_used") {
    return {
      title: getHostI18n().t("ai.errors.webSearchWasNotUsed"),
      message: getHostI18n().t("ai.errors.thisRunRequiredWebSearchTheModelDidNot"),
      suggestion: getHostI18n().t("ai.errors.retryOrExplicitlyAskTheModelToSearchThe"),
    };
  }

  // 工具调用超限
  if (code === "tool_call_limit_reached" || code === "tool_call_limit_exceeded") {
    return {
      title: getHostI18n().t("ai.errors.toolCallLimitReached"),
      message: getHostI18n().t("ai.errors.theRunReachedItsSafeToolCallLimit"),
      suggestion: getHostI18n().t("ai.errors.retrySplitTheTaskOrIncreaseThePerTurn"),
    };
  }

  // 重复调用未注册工具
  if (code === "repeated_unknown_tool") {
    return {
      title: getHostI18n().t("ai.errors.repeatedCallToAnUnregisteredTool"),
      message: getHostI18n().t("ai.errors.theModelCalledAnUnregisteredToolRepeatedlyThisRun"),
      suggestion: getHostI18n().t("ai.errors.syncMcpToolsOrAskAiToCheckMcp"),
    };
  }

  if (code === "tool_not_active") {
    return {
      title: getHostI18n().t("ai.errors.toolIsNotActive"),
      message: getHostI18n().t("ai.errors.theToolWasUnavailableInThisTurnNoCall"),
      suggestion: getHostI18n().t("ai.errors.activateTheToolWithAgentToolHelp"),
    };
  }

  if (code === "tool_activation_budget_exceeded") {
    return {
      title: getHostI18n().t("ai.errors.toolActivationExceedsTheContextBudget"),
      message: getHostI18n().t("ai.errors.theAvailableContextCannotHoldThisToolNoProvider"),
      suggestion: getHostI18n().t("ai.errors.shortenTheQuestionFinishTheCurrentStepOrChoose"),
    };
  }

  if (code === "trajectory_repetition_detected") {
    return {
      title: getHostI18n().t("ai.errors.stoppedAfterRepeatedExploration"),
      message: getHostI18n().t("ai.errors.theModelRepeatedSimilarSearchesOrReadsThisRun"),
      suggestion: getHostI18n().t("ai.errors.narrowTheScopeNameADocumentOrAskFor"),
    };
  }

  // 写入前置条件变化
  if (code === "write_precondition_changed") {
    return {
      title: getHostI18n().t("ai.errors.theTargetHasChanged"),
      message: getHostI18n().t("ai.errors.theTargetChangedAfterConfirmationTheWriteDidNot"),
      suggestion: getHostI18n().t("ai.errors.readTheCurrentContentAndTryAgain"),
    };
  }

  // 写入目标不存在
  if (code === "write_target_not_found") {
    return {
      title: getHostI18n().t("ai.errors.theTargetNoLongerExists"),
      message: getHostI18n().t("ai.errors.theTargetBlockNoLongerExistsNothingWasWritten"),
    };
  }

  // 写入部分完成
  if (code === "write_partial_failed") {
    return {
      title: getHostI18n().t("ai.errors.writePartiallyCompleted"),
      message: getHostI18n().t("ai.errors.someChangesMayHaveAppliedReopenTheDocumentTo"),
    };
  }

  // 用户取消
  if (code === "user_aborted") {
    return {
      title: getHostI18n().t("ai.errors.actionCancelled"),
      message: getHostI18n().t("ai.errors.youStoppedTheReply"),
    };
  }

  // 用户拒绝写入
  if (code === "user_rejected") {
    return {
      title: getHostI18n().t("ai.errors.actionCancelled"),
      message: getHostI18n().t("ai.errors.youRejectedTheWriteThisRunStopped"),
    };
  }

  // 重复写入阻止
  if (code === "duplicate_write_call_blocked" || code === "duplicate_read_call_blocked") {
    return {
      title: getHostI18n().t("ai.errors.duplicateCallBlocked"),
      message: getHostI18n().t("ai.errors.theSameToolCallWasSubmittedTwiceInThis"),
      suggestion: getHostI18n().t("ai.errors.checkThePreviousResultBeforeContinuing"),
    };
  }

  // 写入失败
  if (code === "write_operation_failed") {
    return {
      title: getHostI18n().t("ai.errors.writeFailed"),
      message: getHostI18n().t("ai.errors.couldNotFinishWritingToTheDocument"),
    };
  }

  // 未知异常
  if (code === "agent_workbench_unexpected_error") {
    return {
      title: getHostI18n().t("ai.errors.runIncomplete"),
      message: getHostI18n().t("ai.errors.theRunStoppedAfterAnUnexpectedError"),
      suggestion: getHostI18n().t("ai.errors.retryNowOrTryAgainLater"),
    };
  }

  // 默认
  return {
    title: getHostI18n().t("ai.errors.runIncomplete"),
    message: getHostI18n().t("ai.errors.theModelDidNotReturnUsableContentThisRun"),
  };
}

/**
 * 从本轮事件中提取已完成工具步骤的短摘要。
 * 区分只读步骤和写入步骤，让用户清楚知道哪些操作已执行。
 * 不影响 Agent、不进入 observation。
 */
export function buildCompletedStepsSummary(events: Array<{
  type: string;
  ok?: boolean;
  result?: { ok?: boolean; code?: string; errorCode?: string };
  toolCallId?: string;
  readOnly?: boolean;
  toolName?: string;
  code?: string;
}>): CompletedStepsSummary | undefined {
  // Build a map: toolCallId -> readOnly from native tool_start events.
  const readOnlyMap = new Map<string, boolean>();
  for (const e of events) {
    if (e.type === "tool_start" && e.toolCallId && typeof e.readOnly === "boolean") {
      readOnlyMap.set(e.toolCallId, e.readOnly);
    }
  }

  let readOnlySuccess = 0;
  let writeSuccess = 0;
  let failedTools = 0;
  const readOnlyToolNames = new Set<string>();
  const writeToolNames = new Set<string>();
  const failureCodes = new Set<string>();

  for (const e of events) {
    if (e.type === "error") {
      const code = e.code;
      if (code) failureCodes.add(code);
      continue;
    }
    const ok = e.ok === true || e.result?.ok === true;
    if (e.type !== "tool_result" || !e.toolCallId) continue;
    const ro = readOnlyMap.get(e.toolCallId);
    if (ok) {
      if (ro === false) {
        writeSuccess++;
        if (e.toolName) writeToolNames.add(e.toolName);
      } else {
        // readOnly === true or no matching tool_start (fallback to read-only)
        readOnlySuccess++;
        if (e.toolName) readOnlyToolNames.add(e.toolName);
      }
    } else {
      failedTools++;
      const code = e.result?.code ?? e.result?.errorCode;
      if (code) failureCodes.add(code);
    }
  }

  const lines: string[] = [];
  if (readOnlySuccess > 0) {
    lines.push(getHostI18n().t("ai.errors.readOnlyStepsCompleted", { value: String(readOnlySuccess), detail: String(readOnlyToolNames.size > 0 ? `：${Array.from(readOnlyToolNames).slice(0, 5).join("、")}` : "") }));
  }
  if (writeSuccess > 0) {
    lines.push(getHostI18n().t("ai.errors.writeStepsCompleted", { value: String(writeSuccess), detail: String(writeToolNames.size > 0 ? `：${Array.from(writeToolNames).slice(0, 5).join("、")}` : "") }));
    lines.push(getHostI18n().t("ai.errors.checkTheToolResultAndSiyuanContentTheseActions"));
  }
  if (failedTools > 0 || failureCodes.size > 0) {
    const { t } = getHostI18n();
    const codes = Array.from(failureCodes).slice(0, 5).join(", ");
    const detail = codes ? t("ai.errors.primaryCodes", { codes }) : "";
    lines.push(t("ai.errors.toolFailures", { value: failedTools, detail }));
  }
  if (["tool_call_limit_reached", "tool_call_limit_exceeded", "repeated_unknown_tool", "trajectory_repetition_detected"].some((c) => failureCodes.has(c))) {
    lines.push(getHostI18n().t("ai.errors.narrowTheScopeNameADocumentOrAskFor2"));
  }

  return lines.length > 0 ? { text: lines.join("\n") } : undefined;
}
