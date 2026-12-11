<script lang="ts">
  const translate = useI18n().t;
  import { useI18n } from "@/i18n/svelteI18n";
  import { onMount, onDestroy } from "svelte";
  import { kbSessionStore, getNewAbortController } from "../../stores/kb-session-store";
  import ChatMessageList from "../common/chat-message-list.svelte";
  import ChatInputBar from "../common/chat-input-bar.svelte";
  import ConversationSidebar from "../common/conversation-sidebar.svelte";
  import {
    ConversationManagerController,
    canMutateConversations,
    resolveConversationPanelView,
  } from "../common/conversation-manager";
  import { openConversationManagerDialog } from "../common/open-conversation-manager-dialog";
  import KbSettingsPanel from "./kb-settings-panel.svelte";
  import type { ExtendedKbSessionState } from "../../types/session";
  import type { ChatMode } from "../../constants/chat-modes";
  import { CHAT_MODES, DEFAULT_CHAT_MODE, getChatModeLabel } from "../../constants/chat-modes";
  import { askByMode } from "../../services/orchestration/ask-by-mode";
  import { pushAgentDebugEvent } from "../../services/agent-workbench/debug/workbench-debug";
  import { getCurrentDocumentId, resolveDocMetaForAttachment } from "../../services/siyuan/current-doc-service";
  import {
    writeLastKnownState,
    readLastKnownState,
    checkpointTurnJournal,
    processApprovalTransition,
    readTurnJournal,
    clearLastKnownState,
  } from "../../services/agent-workbench/runtime/in-flight-turn-journal";
  import { showMessage } from "siyuan";
  import { getKbSettings, KB_SETTINGS_CHANGED_EVENT } from "../../services/settings/kb-settings-service";
  import { DEFAULT_CHAT_APPEARANCE_SETTINGS } from "../../constants/default-settings";
  import {
    buildChatModelOptions,
    findDefaultChatModelOption,
  } from "../../services/settings/chat-model-options";
  import {
    buildChatModelKey,
    type ChatModelOption,
    type ChatModelSelection,
  } from "../../types/chat-model-selection";
  import type { KbAssistantActionAlignment, KbChatAppearanceSettings } from "../../types/settings";
  import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
  import { closeOnMobileBack, registerMobileDialogNavigation } from "@/libs/mobileDialogNavigation";
  import DocContentEditConfirmationModal from "../common/doc-content-edit-confirmation-modal.svelte";
  import { writeTextToClipboard } from "@/libs/clipboard";
  import AgentToolPermissionModal from "../common/agent-tool-permission-modal.svelte";
  import { openEditDiffPreviewDialog } from "../common/edit-diff-dialog";
  import type { DocContentEditArrowFlow, EditDiffPreview } from "../../services/doc-content-edit/doc-content-edit-types";
  import { registerDocContentEditConfirmationHandler } from "../../services/doc-content-edit/doc-content-edit-confirmation-bridge";
  import { removeDocContentEditConfirmation } from "../../services/doc-content-edit/doc-content-edit-confirmation-store";
  import { RegisteredConfirmationBridge } from "../../services/agent-core/permissions/confirmation-bridge";
  import {
    buildAskDraftFromPayload,
    setSelectionAskPayloadHandler,
    type SelectionAskPayload,
  } from "../../services/selection-ai/selection-ai-chat-bridge";
  import type { AttachedKbDoc } from "../../types/chat";
  import { isCurrentConversationRecord } from "../../types/conversation-record";
  import { detachTemporaryWorkbenchUsages } from "../../services/agent-workbench/tools/homepage/temporary-workbench-store";
  import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";

  const { t: entryMessage } = useI18n();

  export let placement: "dock" | "tab" | "mobile" = "dock";
  export let onOpenSettings: (() => void) | undefined = undefined;
  export let onOpenWidgetSettings: (() => void) | undefined = undefined;
  export let onClose: (() => void) | undefined = undefined;
  let sessionHydrationReady = false;
  let sessionHydrationFailed = false;
  let kbSettingsLoadState: "loading" | "ready" | "error" = "loading";
  let compactDesktop = false;

  /** 当前面板实例的稳定路由 ID；不会在会话切换时变化。 */
  const panelInstanceId = `kb-panel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  function createPanelTurnId(): string {
    return `kb-turn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  // Web search state
  let webSearchEnabled = false;
  // 输入区"联网搜索"按钮状态由 store 驱动（会话级持久化）。
  // webSearchEnabled=false 时 UI 临时显示 off，但不覆盖 store 中保存的会话偏好。
  $: storedWebAccessMode = $kbSessionStore.webAccessMode ?? "off";
  $: effectiveWebAccessMode = webSearchEnabled ? storedWebAccessMode : "off";

  // Quick prompts state
  let quickPromptsEnabled = false;
  let quickPromptsDocId = "";
  let workbenchDisplayMode: "collapsed" | "expanded" | "auto" = "collapsed";
  let reasoningDisplayMode: "collapsed" | "expanded" | "auto" = "collapsed";
  let chatAppearance: KbChatAppearanceSettings = DEFAULT_CHAT_APPEARANCE_SETTINGS;

  const TAB_CHAT_MODES: ChatMode[] = ["whole_kb"];
  const CURRENT_DOCUMENT_REQUIRED_MODES: ChatMode[] = [
    "current_notebook",
    "current_doc_with_children",
    "current_doc_neighborhood",
  ];

  // 使用 $ 前缀自动订阅 store 状态
  $: asking = $kbSessionStore.asking;
  let resumeAgentInFlight = false;
  $: messages = $kbSessionStore.messages;
  $: storedSelectedMode = $kbSessionStore.selectedMode;
  $: draftQuestion = $kbSessionStore.draftQuestion;
  $: selectedChatModelSelection = $kbSessionStore.selectedChatModelSelection;

  // 聊天模型选择相关状态
  let chatModelOptions: ChatModelOption[] = [];
  let selectedChatModelKey = "";
  let assistantActionAlignment: KbAssistantActionAlignment = "left";
  let chatInputBarRef: ChatInputBar;

  let composerAttachedDocIds: string[] = [];

  // 文档内容编辑确认弹窗状态
  let docContentEditModalOpen = false;
  let activeDocContentEditConfirmationId: string | null = null;
  let docContentEditConfirmationResolve:
    | ((value: { status: "confirmed" | "rejected"; message: string }) => void)
    | null = null;

  // Native Agent 权限确认弹窗状态
  let nativePermissionModalOpen = false;
  let nativePermissionPreview: {
    toolName: string;
    title: string;
    risk: "low" | "medium" | "high";
    summary?: string;
    operationLabel?: string;
    targetSummary?: string;
    impactSummary?: string;
    riskReason?: string;
    warnings?: string[];
    missingPreviewReason?: string;
    argsPreview: Record<string, unknown>;
    displayMode?: "summary" | "block_diff" | "arrow_flow";
    confirmationId?: string;
    editDiffPreview?: EditDiffPreview;
    arrowFlow?: DocContentEditArrowFlow;
    /** 结构化详情段落（如 URL/Headers/Body），来源于 ToolPermissionPreview.sections */
    sections?: Array<{ label: string; value: string }>;
  } | null = null;
  let nativePermissionResolve:
    | ((decision: { type: "allow" | "deny"; reason?: string }) => void)
    | null = null;

  function getSelectedContextWindowTokens(): number | undefined {
    const opt = chatModelOptions.find((o) => o.key === selectedChatModelKey);
    return opt?.contextWindowTokens;
  }

  function refreshContextUsageSafe(reason?: string) {
    void kbSessionStore.refreshContextUsage({
      composerAttachedDocIds,
      contextWindowTokens: getSelectedContextWindowTokens(),
      reason,
    });
  }

  /**
   * 判断消息是否可复制（有实质内容）
   * 排除空 assistant pending 气泡（content 为空 + agentStatus 存在）
   */
  function isCopyableMessage(msg: typeof messages[number]): boolean {
    if (msg.role === "user" || msg.role === "error") return !!msg.content.trim();
    if (msg.role === "assistant") return !!msg.content.trim();
    return false;
  }

  // 是否有消息可复制
  $: hasMessagesToCopy = messages.some(isCopyableMessage);

  // 复制对话按钮状态
  let isCopiedAll = false;
  let copyAllTimeout: ReturnType<typeof setTimeout> | null = null;

  // 会话侧边栏状态
  let conversationSidebarOpen = false;
  let mobileSettingsOpen = false;
  let mobileSettingsPanel: { requestMobileBack: () => boolean } | undefined;

  // Dock 会话管理弹窗（单实例，通过统一 svelteDialog 打开）
  let conversationManagerOpen = false;
  const conversationManager = new ConversationManagerController((onClosed) =>
    openConversationManagerDialog({ onClosed }),
  );

  // 由 placement + 内嵌侧栏 + 弹窗状态推导面板展示决策（Dock 用弹窗，tab/mobile 用内嵌侧栏）
  $: conversationPanelView = resolveConversationPanelView({
    placement,
    sidebarOpen: conversationSidebarOpen,
    managerOpen: conversationManagerOpen,
  });

  // 从 store 获取会话列表和当前活跃会话 ID（使用 ExtendedKbSessionState 类型）
  $: conversationListLabel = entryMessage(conversationPanelView.toolbarActive ? "mobile.ai.closeConversationList" : "mobile.ai.openConversationList");
  $: conversations = ($kbSessionStore as ExtendedKbSessionState).conversations ?? [];
  $: activeConversationId = ($kbSessionStore as ExtendedKbSessionState).activeConversationId ?? "";
  $: activeConversation = conversations.find((conversation) => conversation.id === activeConversationId);
  // Unknown/corrupt records are fail-closed like Legacy archives.
  $: legacyReadOnly = !isCurrentConversationRecord(activeConversation);
  $: needsChatModel = compactDesktop && sessionHydrationReady && !legacyReadOnly && kbSettingsLoadState === "ready" && chatModelOptions.length === 0;
  $: composerPlaceholder = sessionHydrationReady && legacyReadOnly
    ? entryMessage("mobile.ai.legacyReadOnly")
    : sessionHydrationFailed
      ? entryMessage("mobile.ai.couldNotReadConversation")
      : !sessionHydrationReady || kbSettingsLoadState === "loading"
        ? entryMessage("mobile.ai.loadingConversation")
        : kbSettingsLoadState === "error"
          ? entryMessage("mobile.ai.couldNotReadSettings")
          : needsChatModel ? entryMessage("mobile.ai.configureChatModel") : placement === "mobile" ? entryMessage("mobile.ai.ask") : entryMessage("mobile.ai.askOnDesktop");

  $: availableModes = placement === "tab" ? TAB_CHAT_MODES : undefined;

  /**
   * 解析当前有效的 selectedMode
   * - allowedModes 为 undefined 时表示不限制模式，尊重 storedMode
   * - allowedModes 有值时，必须在列表内才有效
   * - 无效时回退到 allowedModes[0] 或 DEFAULT_CHAT_MODE
   */
  function resolveEffectiveSelectedMode(
    storedMode: ChatMode | undefined,
    allowedModes: ChatMode[] | undefined
  ): ChatMode {
    const fallback = allowedModes?.[0] ?? DEFAULT_CHAT_MODE;
    const candidate = storedMode ?? fallback;
    if (allowedModes?.length) {
      return allowedModes.includes(candidate) ? candidate : fallback;
    }
    return CHAT_MODES.some((m) => m.id === candidate) ? candidate : fallback;
  }

  $: selectedMode = resolveEffectiveSelectedMode(storedSelectedMode, availableModes);

  // 空状态快捷建议问题
  $: suggestedQuestions = placement === "mobile"
    ? [entryMessage("mobile.ai.summarizeDocument"), entryMessage("mobile.ai.extractMainPoints"), entryMessage("mobile.ai.findReferences"), entryMessage("mobile.ai.outlineFromSources")]
    : placement === "tab"
    ? ["查找相关资料", translate("ai.chat.outlineRelatedIdeas"), translate("ai.chat.summarizeKnowledgeBaseTopics"), "基于资料生成大纲"]
    : ["总结当前文档", "提炼核心观点", "查找相关资料", "基于资料生成大纲"];

  /**
   * 规范化当前 send payload，并使用和 selectedMode 一致的校验逻辑。
   */
  function normalizeSendPayload(
    detail: { question: string; mode?: ChatMode; thinkingMode?: import("../../types/session").ThinkingMode; attachedDocIds?: string[]; attachedDocs?: import("../../types/chat").AttachedKbDoc[]; webAccessMode?: "off" | "smart" | "required" }
  ): { question: string; mode: ChatMode; thinkingMode: import("../../types/session").ThinkingMode; attachedDocIds?: string[]; attachedDocs?: import("../../types/chat").AttachedKbDoc[]; webAccessMode?: "off" | "smart" | "required" } {
    const storeThinkingMode = $kbSessionStore.thinkingMode ?? "off";
    const question = detail.question;
    const payloadMode = detail.mode;
    const payloadThinkingMode = detail.thinkingMode ?? storeThinkingMode;
    const attachedDocIds = detail.attachedDocIds;
    const attachedDocs = detail.attachedDocs;
    const submittedWebAccessMode = detail.webAccessMode;
    if (payloadMode && CHAT_MODES.some((m) => m.id === payloadMode)) {
      if (!availableModes || availableModes.includes(payloadMode)) {
        return { question, mode: payloadMode, thinkingMode: payloadThinkingMode, attachedDocIds, attachedDocs, webAccessMode: submittedWebAccessMode };
      }
    }
    return { question, mode: selectedMode, thinkingMode: payloadThinkingMode, attachedDocIds, attachedDocs, webAccessMode: submittedWebAccessMode };
  }

  async function handleSend(e: CustomEvent<{ question: string; mode?: ChatMode; thinkingMode?: import("../../types/session").ThinkingMode; attachedDocIds?: string[]; attachedDocs?: import("../../types/chat").AttachedKbDoc[]; webAccessMode?: "off" | "smart" | "required" }>) {
    if (!sessionHydrationReady || kbSettingsLoadState !== "ready") return;
    if (asking) return;
    const payload = normalizeSendPayload(e.detail);
    const { question, mode: effectiveMode, thinkingMode: submittedThinkingMode, attachedDocIds, attachedDocs, webAccessMode: submittedWebAccessMode } = payload;

    const actualWebAccessMode = webSearchEnabled
      ? (submittedWebAccessMode ?? storedWebAccessMode)
      : "off";

    if (!question.trim()) return;

    if (effectiveMode !== storedSelectedMode) {
      kbSessionStore.setSelectedMode(effectiveMode);
    }

    if (submittedThinkingMode !== ($kbSessionStore.thinkingMode ?? "off")) {
      kbSessionStore.setThinkingMode(submittedThinkingMode);
    }

    // 联网搜索按钮状态由 store 持久化：仅全局 webSearchEnabled=true 时，用户选择的 submittedWebAccessMode 才写回 store
    if (
      webSearchEnabled &&
      submittedWebAccessMode &&
      submittedWebAccessMode !== storedWebAccessMode
    ) {
      kbSessionStore.setWebAccessMode(submittedWebAccessMode);
    }

    if (import.meta.env.DEV) {
      console.debug("[KbMainPanel] send payload mode resolved", {
        storedSelectedMode,
        selectedMode,
        payloadMode: e.detail.mode,
        effectiveMode,
        placement,
        availableModes,
        attachedDocCount: attachedDocIds?.length ?? 0,
        webAccessMode: actualWebAccessMode,
      });
    }

    kbSessionStore.setDraftQuestion("");
    await handleAskByMode(effectiveMode, question, submittedThinkingMode, attachedDocIds, attachedDocs, actualWebAccessMode);
  }

  /**
   * 处理快捷建议问题点击
   */
  async function handleSuggestedQuestion(e: CustomEvent<string>) {
    if (asking) return;
    const question = e.detail;
    await handleAskByMode(selectedMode, question, $kbSessionStore.thinkingMode ?? "off", undefined, undefined, effectiveWebAccessMode);
  }

  /**
   * 处理输入框内容变化，同步更新草稿
   */
  function handleInputChange(e: CustomEvent<string>) {
    const value = e.detail;
    kbSessionStore.setDraftQuestion(value);
  }

  function handleComposerAttachedDocsChange(e: CustomEvent<{ docIds: string[] }>) {
    composerAttachedDocIds = e.detail.docIds;
    refreshContextUsageSafe("attached_docs_change");
  }

  async function handleCompressionRequest() {
    if (asking) return;
    const result = await kbSessionStore.executeCompression();
    if (!result.success && result.error) {
      console.warn("[KbMainPanel] Compression skipped:", result.error);
      showMessage(result.error, 4000);
      pushAgentDebugEvent(
        "CONTEXT_COMPACTION_MANUAL_SKIPPED",
        { reason: result.error },
        "info",
      );
    } else if (result.success && result.beforeInputTokens !== undefined && result.afterInputTokens !== undefined) {
      showMessage(
        translate("ai.chat.contextCompactedFromToTokensThroughTurn", { value: (result.beforeInputTokens.toLocaleString()) ?? "", detail: (result.afterInputTokens.toLocaleString()) ?? "", limit: (result.coveredThroughTurnIndex ?? "最新") ?? "" }),
        4000,
      );
    }
    refreshContextUsageSafe("compression_applied");
  }

  async function cancelPendingDocContentEditConfirmation(message = "用户已取消操作。"): Promise<void> {
    const confirmationId = activeDocContentEditConfirmationId;

    if (docContentEditConfirmationResolve) {
      docContentEditConfirmationResolve({ status: "rejected", message });
      docContentEditConfirmationResolve = null;
    }

    if (confirmationId) {
      try {
        await removeDocContentEditConfirmation(confirmationId);
      } catch {
        // best effort
      }
    }

    docContentEditModalOpen = false;
    activeDocContentEditConfirmationId = null;
  }

  async function cleanupNativePermissionConfirmation(confirmationId?: string): Promise<void> {
    if (!confirmationId) return;
    try {
      await removeDocContentEditConfirmation(confirmationId);
    } catch {
      pushAgentDebugEvent(
        "NATIVE_PERMISSION_CONFIRMATION_CLEANUP_FAILED",
        { hasConfirmationId: true },
        "warn",
      );
    }
  }

  async function persistConversationCheckpoint(): Promise<{ success: boolean; error?: string }> {
    const result = await kbSessionStore.persistConversationsNow();
    return result?.success
      ? { success: true }
      : { success: false, error: result?.errors.join("；") || translate("ai.chat.couldNotSaveTheConversation") };
  }

  async function handleStop() {
    kbSessionStore.stop();
    void cancelPendingDocContentEditConfirmation("用户已取消操作。");
    void cancelPendingNativePermission("用户已取消操作。");
    kbSessionStore.markLatestAssistantManuallyStopped();
    const persisted = await persistConversationCheckpoint();
    if (!persisted.success) {
      kbSessionStore.update((state) => ({
        ...state,
        error: translate("ai.chat.stoppedTheReplyButCouldNotSaveTheConversation", { value: String(persisted.error || "请稍后重试。") }),
      }));
    }
    refreshContextUsageSafe("stop");
  }

  /** 批准结算共享边界：调用生产 runtime 批准转换 → 写 last-known → 返回可放行/拒绝。 */
  async function persistApprovalCheckpoint(params: {
    toolName: string;
    action?: string;
    innerAction?: string;
    argsPreview?: Record<string, unknown>;
    confirmationId?: string;
  }): Promise<boolean> {
    const activeConversationId = ($kbSessionStore as ExtendedKbSessionState).activeConversationId ?? "";
    const digestParts: string[] = [];
    if (params.action) digestParts.push(`action:${params.action}`);
    if (params.innerAction) digestParts.push(`innerAction:${params.innerAction}`);
    if (params.confirmationId) digestParts.push(`confirmationId:${params.confirmationId}`);
    const argsDigest = digestParts.length > 0 ? digestParts.join("|") : undefined;

    // 读取当前 checkpoint 传入批准转换
    const journal = readTurnJournal();
    const cp = journal?.agentRunCheckpoint;

    const approved = await processApprovalTransition({
      conversationId: activeConversationId,
      toolName: params.toolName,
      action: params.action,
      innerAction: params.innerAction,
      argsDigest,
      confirmationId: params.confirmationId,
      agentRunCheckpoint: cp,
    });

    writeLastKnownState({
      asking: $kbSessionStore.asking,
      activeConversationId,
      nativePermissionModalOpen: false,
      nativePermissionToolName: params.toolName,
      nativePermissionTitle: undefined,
      nativePermissionAction: params.action,
      nativePermissionArgsPreview: params.argsPreview ?? {},
      permissionConfirmClicked: true,
      lastJournalEvent: "permission_confirm_clicked",
      updatedAt: Date.now(),
    });

    return approved;
  }

  async function handleNativePermissionConfirm() {
    const toolName = nativePermissionPreview?.toolName ?? "";
    const action = nativePermissionPreview?.argsPreview?.["action"] as string | undefined;
    const innerAction = nativePermissionPreview?.argsPreview?.["innerAction"] as string | undefined;
    const argsPreview = nativePermissionPreview?.argsPreview ?? {};
    const confirmationId = nativePermissionPreview?.confirmationId;

    const approved = await persistApprovalCheckpoint({
      toolName,
      action,
      innerAction,
      argsPreview,
      confirmationId,
    });

    if (nativePermissionResolve) {
      nativePermissionResolve(
        approved
          ? { type: "allow" }
          : { type: "deny", reason: "批准持久化失败，写入已安全阻止。请重新读取状态后再操作。" },
      );
      nativePermissionResolve = null;
    }
    nativePermissionModalOpen = false;
    nativePermissionPreview = null;
  }

  function handleNativePermissionCancel() {
    const toolName = nativePermissionPreview?.toolName ?? "";
    const action = nativePermissionPreview?.argsPreview?.["action"] as string | undefined;
    const innerAction = nativePermissionPreview?.argsPreview?.["innerAction"] as string | undefined;
    const confirmationId = nativePermissionPreview?.confirmationId;
    const digestParts: string[] = [];
    if (action) digestParts.push(`action:${action}`);
    if (innerAction) digestParts.push(`innerAction:${innerAction}`);
    if (confirmationId) digestParts.push(`confirmationId:${confirmationId}`);
    const argsDigest = digestParts.length > 0 ? digestParts.join("|") : undefined;
    checkpointTurnJournal({
      eventType: "permission_cancel_clicked",
      toolName,
      action,
      innerAction,
      argsDigest,
      confirmationId,
      permissionState: "denied",
    });
    void asyncFlushJournal();
    void persistConversationCheckpoint();
    if (nativePermissionResolve) {
      nativePermissionResolve({ type: "deny", reason: "用户取消了操作。" });
      nativePermissionResolve = null;
    }
    nativePermissionModalOpen = false;
    nativePermissionPreview = null;
    void cleanupNativePermissionConfirmation(confirmationId);
  }

  function cancelPendingNativePermission(reason = "用户已取消操作。") {
    const confirmationId = nativePermissionPreview?.confirmationId;
    if (nativePermissionResolve) {
      nativePermissionResolve({ type: "deny", reason });
      nativePermissionResolve = null;
    }
    nativePermissionModalOpen = false;
    nativePermissionPreview = null;
    void cleanupNativePermissionConfirmation(confirmationId);
  }

  function handleQuoteSelection(e: CustomEvent<{ text: string }>) {
    if (asking) return;
    const text = e.detail.text.slice(0, 2000);
    const draft = `> ${text}\n\n继续追问：`;
    kbSessionStore.setDraftQuestion(draft);
    chatInputBarRef?.focusTextarea();
  }

  function handleEditUserMessage(e: CustomEvent<{ text: string }>) {
    if (asking || legacyReadOnly) return;
    kbSessionStore.setDraftQuestion(e.detail.text);
    chatInputBarRef?.focusTextarea();
  }

  function handleDeleteTurn(e: CustomEvent<{ assistantMessageId: string }>) {
    if (asking) return;
    const deleted = kbSessionStore.deleteTurnByAssistantId(e.detail.assistantMessageId);
    if (deleted) {
      refreshContextUsageSafe("delete_turn");
    }
  }

  async function handleSelectionAskPayload(payload: SelectionAskPayload) {
    if (asking) {
      showMessage(translate("ai.chat.waitForTheCurrentAnswerBeforeAskingAboutASelection"), 3000);
      return;
    }

    kbSessionStore.createConversation();
    kbSessionStore.setSelectedMode("whole_kb");

    let docs: AttachedKbDoc[] = [];
    if (payload.docId) {
      try {
        const meta = await resolveDocMetaForAttachment(payload.docId);
        docs = [{
          docId: meta.docId,
          title: meta.title,
          box: meta.box,
          path: meta.path,
          source: "current_doc",
          createdAt: Date.now(),
        }];
      } catch {
        docs = [{
          docId: payload.docId,
          title: translate("ai.chat.currentDocument"),
          source: "current_doc",
          createdAt: Date.now(),
        }];
      }
    }

    composerAttachedDocIds = docs.map((doc) => doc.docId);
    chatInputBarRef?.setAttachedDocs(docs);
    kbSessionStore.setDraftQuestion(buildAskDraftFromPayload(payload));
    refreshContextUsageSafe("selection_ai_ask");

    setTimeout(() => {
      chatInputBarRef?.focusTextarea();
    }, 0);
  }

  function handleDocContentEditConfirmed(e: CustomEvent<{ status: "success"; message: string }>) {
    if (docContentEditConfirmationResolve) {
      docContentEditConfirmationResolve({ status: "confirmed", message: e.detail.message });
      docContentEditConfirmationResolve = null;
    }
    docContentEditModalOpen = false;
    activeDocContentEditConfirmationId = null;
  }

  function handleDocContentEditCancelled(e: CustomEvent<{ status: "rejected"; message: string }>) {
    if (docContentEditConfirmationResolve) {
      docContentEditConfirmationResolve({ status: "rejected", message: e.detail.message });
      docContentEditConfirmationResolve = null;
    }
    docContentEditModalOpen = false;
    activeDocContentEditConfirmationId = null;
  }

  function handleDocContentEditModalClose() {
    void cancelPendingDocContentEditConfirmation("用户已取消操作。");
  }

  /**
   * 重新生成最后一条 assistant 回答
   * 删除最后一条 assistant，复用其前一条 user message，避免重复追加 user
   */
  async function handleRegenerate() {
    if (asking) {
      return;
    }

    const lastMessage = messages[messages.length - 1];
    if (lastMessage?.role !== "assistant") {
      return;
    }

    let precedingUserMessage = null;
    for (let i = messages.length - 2; i >= 0; i--) {
      if (messages[i].role === "user") {
        precedingUserMessage = messages[i];
        break;
      }
    }

    if (!precedingUserMessage) {
      return;
    }

    const chatModelSelection = await ensureValidChatModelSelection();
    if (!chatModelSelection) {
      appendChatModelUnavailableError();
      return;
    }

    const requestContext = precedingUserMessage.requestContext;
    const rawMode = requestContext?.originalMode as ChatMode | undefined;
    const effectiveMode = rawMode && CHAT_MODES.some((m) => m.id === rawMode) ? rawMode : selectedMode;
    if (!ensureCurrentDocumentModeAvailable(effectiveMode)) {
      return;
    }

    void detachTemporaryWorkbenchUsages({
      conversationId: activeConversationId,
      messageId: lastMessage.id,
    }).catch(() => undefined);

    kbSessionStore.deleteTurnByAssistantId(lastMessage.id);

    const reusedThinkingMode = requestContext?.thinkingMode as import("../../types/session").ThinkingMode | undefined;
    const hasThinkingMode = !!reusedThinkingMode;
    // 当前 UI 状态优先，旧 requestContext 仅作 fallback
    const effectiveThinkingMode = $kbSessionStore.thinkingMode ?? reusedThinkingMode ?? "off";
    const thinkingModeSource = $kbSessionStore.thinkingMode ? "store" : hasThinkingMode ? "requestContext" : "default_off";

    const reusedWebAccessMode = webSearchEnabled
      ? (requestContext?.webAccessMode ?? storedWebAccessMode)
      : "off";

    if (requestContext) {
      pushAgentDebugEvent("REGENERATE_REQUEST_CONTEXT_REUSED_SAFE", {
        originalMode: requestContext.originalMode,
        effectiveScopeMode: requestContext.effectiveScopeMode,
        hasCustomDocs: Array.isArray(requestContext.customDocIds) && requestContext.customDocIds.length > 0,
        docCount: requestContext.customDocIds?.length ?? 0,
        requestContextWebAccessMode: requestContext?.webAccessMode,
        storedWebAccessMode,
        webSearchEnabled,
        effectiveTurnWebAccessMode: reusedWebAccessMode,
        hasExplicitWebAccessMode: !!requestContext?.webAccessMode,
      }, "info");
    } else {
      pushAgentDebugEvent("REGENERATE_REQUEST_CONTEXT_REUSED_SAFE", {
        originalMode: selectedMode,
        effectiveScopeMode: selectedMode,
        hasCustomDocs: false,
        docCount: 0,
        missingRequestContext: true,
      }, "warn");
    }

    pushAgentDebugEvent("REGENERATE_THINKING_CONTEXT_REUSED_SAFE", {
      hasThinkingMode,
      thinkingModeSource,
      rawValue: reusedThinkingMode,
      normalizedValue: effectiveThinkingMode,
      hasExplicitUserValue: !!$kbSessionStore.thinkingMode,
    }, "info");

    await handleAskByMode(
      effectiveMode,
      precedingUserMessage.content,
      effectiveThinkingMode,
      requestContext?.customDocIds,
      requestContext?.attachedDocs,
      reusedWebAccessMode,
      chatModelSelection,
    );
  }

  async function handleRetry() {
    if (asking) {
      return;
    }

    const recentUserMessage = [...messages].reverse().find((m) => m.role === "user");
    if (!recentUserMessage) {
      return;
    }

    const chatModelSelection = await ensureValidChatModelSelection();
    if (!chatModelSelection) {
      appendChatModelUnavailableError();
      return;
    }

    const lastMessage = messages[messages.length - 1];
    if (lastMessage?.role === "error") {
      kbSessionStore.update((state) => ({
        ...state,
        messages: state.messages.slice(0, -1),
      }));
    }

    const requestContext = recentUserMessage.requestContext;
    const hasRequestContext = !!requestContext;
    const rawMode = requestContext?.originalMode as ChatMode | undefined;
    const effectiveMode = hasRequestContext && rawMode && CHAT_MODES.some((m) => m.id === rawMode)
      ? rawMode
      : selectedMode;
    const customDocIds = requestContext?.customDocIds;
    const attachedDocs = requestContext?.attachedDocs;

    const reusedThinkingMode = requestContext?.thinkingMode as import("../../types/session").ThinkingMode | undefined;
    const hasThinkingMode = !!reusedThinkingMode;
    // 当前 UI 状态优先，旧 requestContext 仅作 fallback
    const effectiveThinkingMode = $kbSessionStore.thinkingMode ?? reusedThinkingMode ?? "off";
    const thinkingModeSource = $kbSessionStore.thinkingMode ? "store" : hasThinkingMode ? "requestContext" : "default_off";
    const reusedWebAccessMode = webSearchEnabled
      ? (requestContext?.webAccessMode ?? storedWebAccessMode)
      : "off";

    pushAgentDebugEvent("RETRY_REQUEST_CONTEXT_REUSED_SAFE", {
      hasRequestContext,
      originalMode: requestContext?.originalMode ?? "unknown",
      effectiveScopeMode: requestContext?.effectiveScopeMode ?? effectiveMode,
      customDocCount: customDocIds?.length ?? attachedDocs?.length ?? 0,
      missingRequestContext: !hasRequestContext,
      requestContextWebAccessMode: requestContext?.webAccessMode,
      storedWebAccessMode,
      webSearchEnabled,
      effectiveTurnWebAccessMode: reusedWebAccessMode,
      hasExplicitWebAccessMode: !!requestContext?.webAccessMode,
    }, "info");

    pushAgentDebugEvent("RETRY_THINKING_CONTEXT_REUSED_SAFE", {
      hasThinkingMode,
      thinkingModeSource,
      rawValue: reusedThinkingMode,
      normalizedValue: effectiveThinkingMode,
      hasExplicitUserValue: !!$kbSessionStore.thinkingMode,
    }, "info");

    await handleAskByModeWithExistingUser(
      effectiveMode,
      recentUserMessage.content,
      recentUserMessage.id,
      chatModelSelection,
      customDocIds,
      attachedDocs,
      effectiveThinkingMode,
      reusedWebAccessMode,
    );
  }

  async function handleResumeAgent(e: CustomEvent<{ assistantMessageId: string }>) {
    if (asking || resumeAgentInFlight) return;
    const assistant = messages.find((message) =>
      message.role === "assistant" && message.id === e.detail.assistantMessageId
    );
    if (assistant?.role !== "assistant" || !assistant.agentRecovery) return;
    const user = messages.find((message) =>
      message.role === "user" && message.id === assistant.agentRecovery?.userMessageId
    );
    if (user?.role !== "user") return;

    const requestContext = user.requestContext;
    const rawMode = requestContext?.originalMode as ChatMode | undefined;
    const effectiveMode = rawMode && CHAT_MODES.some((item) => item.id === rawMode)
      ? rawMode
      : selectedMode;
    resumeAgentInFlight = true;
    kbSessionStore.update((state) => ({
      ...state,
      asking: true,
      qaError: "",
      error: "",
    }));
    try {
      await handleAskByModeWithExistingUser(
        effectiveMode,
        user.content,
        user.id,
        undefined,
        requestContext?.customDocIds,
        requestContext?.attachedDocs,
        $kbSessionStore.thinkingMode ?? (requestContext?.thinkingMode as import("../../types/session").ThinkingMode | undefined) ?? "off",
        webSearchEnabled ? (requestContext?.webAccessMode ?? storedWebAccessMode) : "off",
        assistant.agentRecovery,
      );
    } finally {
      resumeAgentInFlight = false;
      if ($kbSessionStore.asking) {
        kbSessionStore.update((state) => ({ ...state, asking: false }));
      }
    }
  }

  // 切换会话侧边栏显示
  function toggleConversationSidebar() {
    if (placement === "dock") {
      // Dock：不展开内嵌侧栏，改为打开/关闭统一会话管理弹窗。
      if (!sessionHydrationReady) {
        showMessage(translate("ai.chat.loadingConversationHistory"), 3000);
        return;
      }
      conversationManager.toggle();
      return;
    }
    conversationSidebarOpen = !conversationSidebarOpen;
  }

  function handleOpenSettings() {
    if (placement === "mobile") {
      mobileSettingsOpen = true;
      conversationSidebarOpen = false;
      return;
    }
    (onOpenSettings ?? (compactDesktop ? onOpenWidgetSettings : undefined))?.();
  }

  function handleCloseMobileSettings() {
    mobileSettingsOpen = false;
  }

  function handleMobileSettingsBack() {
    if (!mobileSettingsPanel?.requestMobileBack()) handleCloseMobileSettings();
  }

  function registerMobileSettingsBack(element: HTMLElement) {
    if (!element.closest(".siyuan-homepage-mobile-overlay-layer")) return;
    return {
      destroy: registerMobileDialogNavigation(handleCloseMobileSettings, handleMobileSettingsBack, element).unregister,
    };
  }

  // 创建新会话（增加 asking 保护）
  function handleCreateConversation() {
    if (!canMutateConversations(asking, sessionHydrationReady)) return;
    kbSessionStore.createConversation();
  }

  // 切换会话（增加 asking 保护）
  function handleSwitchConversation(e: CustomEvent<string>) {
    if (!canMutateConversations(asking, sessionHydrationReady)) return;
    const id = e.detail;
    cancelPendingNativePermission("会话已切换。");
    kbSessionStore.switchConversation(id);
  }

  // 重命名会话（增加 asking 保护）
  function handleRenameConversation(e: CustomEvent<{ id: string; title: string }>) {
    if (!canMutateConversations(asking, sessionHydrationReady)) return;
    const { id, title } = e.detail;
    kbSessionStore.renameConversation(id, title);
  }

  // 删除会话（增加 asking 保护）
  function handleDeleteConversation(e: CustomEvent<string>) {
    if (!canMutateConversations(asking, sessionHydrationReady)) return;
    const id = e.detail;
    kbSessionStore.deleteConversation(id);
  }

  // 关闭会话侧边栏
  function handleCloseConversationSidebar() {
    conversationSidebarOpen = false;
  }

  /**
   * 将消息列表格式化为纯文本对话记录
   */
  function formatConversationToText(msgs: typeof $kbSessionStore.messages): string {
    const lines: string[] = [];

    for (const msg of msgs) {
      switch (msg.role) {
        case "user":
          if (msg.content.trim()) {
            lines.push(`用户：${msg.content}`);
          }
          break;
        case "assistant":
          if (msg.content.trim()) {
            lines.push(`AI：${msg.content}`);
            if (msg.citedReferences?.length) {
              const refNames = msg.citedReferences
                .map((item) => item.displayTitle || item.docTitle || "参考文档")
                .join("、");
              lines.push(`参考：${refNames}`);
            }
          }
          break;
        case "error":
          if (msg.content.trim()) {
            lines.push(`错误：${msg.content}`);
          }
          break;
        case "loading":
          // 忽略 loading 消息
          break;
      }
    }

    return lines.join("\n");
  }

  /**
   * 复制整段对话到剪贴板
   */
  async function handleCopyConversation() {
    if (asking) return;
    if (messages.length === 0) {
      return;
    }

    try {
      const text = formatConversationToText(messages);
      await writeTextToClipboard(text);

      // 显示成功反馈
      isCopiedAll = true;
      if (copyAllTimeout) {
        clearTimeout(copyAllTimeout);
      }
      copyAllTimeout = setTimeout(() => {
        isCopiedAll = false;
      }, 2000);

    } catch (err) {
      console.error("[KbMainPanel] Failed to copy conversation:", err);
    }
  }

  function handleModeChange(e: CustomEvent<ChatMode>) {
    if (asking) return;
    const newMode = e.detail;
    if (availableModes && !availableModes.includes(newMode)) return;
    kbSessionStore.setSelectedMode(newMode);
  }

  function handleThinkingModeChange(e: CustomEvent<import("../../types/session").ThinkingMode>) {
    if (asking) return;
    kbSessionStore.setThinkingMode(e.detail);
  }

  /**
   * 刷新聊天模型选项列表
   * 从 settings 加载可用模型列表，并设置默认选择
   */
  async function refreshChatModelOptions() {
    try {
      const settings = await getKbSettings();
      assistantActionAlignment = settings.assistantActionAlignment;
      chatAppearance = settings.chatAppearance ?? DEFAULT_CHAT_APPEARANCE_SETTINGS;
      const options = buildChatModelOptions(settings);
      chatModelOptions = options;

      // 检查当前选择是否仍然有效（统一使用 buildChatModelKey）
      const currentKey = selectedChatModelSelection
        ? buildChatModelKey(selectedChatModelSelection.providerId, selectedChatModelSelection.modelId)
        : "";

      if (currentKey) {
        const stillValid = options.find((opt) => opt.key === currentKey);
        if (stillValid) {
          selectedChatModelKey = stillValid.key;
          // 当前选择仍然有效，不重写 store
          return;
        }
      }

      // 当前选择无效或不存在，使用默认模型
      const defaultOption = findDefaultChatModelOption(settings, options);
      if (defaultOption) {
        selectedChatModelKey = defaultOption.key;
        kbSessionStore.setSelectedChatModelSelection({
          providerId: defaultOption.providerId,
          modelId: defaultOption.modelId,
        });
      } else {
        // 没有可用模型
        selectedChatModelKey = "";
        kbSessionStore.setSelectedChatModelSelection(undefined);
      }
    } catch (err) {
      console.warn("[KbMainPanel] 刷新聊天模型选项失败:", err);
      // 失败时保持当前 chatModelOptions 不变
      // 如果当前 chatModelOptions 为空，则清空选择
      if (chatModelOptions.length === 0) {
        selectedChatModelKey = "";
        kbSessionStore.setSelectedChatModelSelection(undefined);
      }
    }
  }

  /**
   * 处理模型选择变化
   */
  function handleModelChange(e: CustomEvent<ChatModelSelection>) {
    if (asking) return;
    const selection = e.detail;
    const key = buildChatModelKey(selection.providerId, selection.modelId);
    const option = chatModelOptions.find((opt) => opt.key === key);
    if (option) {
      selectedChatModelKey = option.key;
      kbSessionStore.setSelectedChatModelSelection(selection);
      refreshContextUsageSafe("model_change");
    } else {
      // 不在选项中的 key，忽略，不写入无效选择
      console.warn("[KbMainPanel] handleModelChange: 模型不在可用列表中，已忽略", key);
    }
  }

  /**
   * 确保当前聊天模型选择有效
   * 在发送前校验，如果失效则回退到默认模型
   * @returns 有效的 ChatModelSelection 或 undefined
   */
  async function ensureValidChatModelSelection(): Promise<ChatModelSelection | undefined> {
    try {
      const settings = await getKbSettings();
      const options = buildChatModelOptions(settings);
      chatModelOptions = options;

      const selection = $kbSessionStore.selectedChatModelSelection;

      // 如果当前 selection 存在，检查是否仍然有效
      if (selection) {
        const currentKey = buildChatModelKey(selection.providerId, selection.modelId);
        const found = options.find((opt) => opt.key === currentKey);
        if (found) {
          selectedChatModelKey = found.key;
          return { providerId: found.providerId, modelId: found.modelId };
        }
      }

      // 当前 selection 不存在或失效，回退到默认模型
      const defaultOption = findDefaultChatModelOption(settings, options);
      if (defaultOption) {
        selectedChatModelKey = defaultOption.key;
        const fallbackSelection = {
          providerId: defaultOption.providerId,
          modelId: defaultOption.modelId,
        };
        kbSessionStore.setSelectedChatModelSelection(fallbackSelection);
        return fallbackSelection;
      }

      // 没有任何可用模型
      selectedChatModelKey = "";
      kbSessionStore.setSelectedChatModelSelection(undefined);
      return undefined;
    } catch (err) {
      console.warn("[KbMainPanel] 校验聊天模型选择失败:", err);
      // 返回当前 store 中的 selection，不让发送流程崩溃
      return $kbSessionStore.selectedChatModelSelection;
    }
  }

  /**
   * 追加错误消息
   */
  function appendKbErrorMessage(content: string) {
    kbSessionStore.update((state) => ({
      ...state,
      messages: [
        ...state.messages,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          role: "error" as const,
          content,
          createdAt: Date.now(),
        },
      ],
    }));
    kbSessionStore.syncActiveConversationSnapshot();
  }

  function appendChatModelUnavailableError() {
    appendKbErrorMessage(translate("ai.chat.noModelsAvailableAddAndEnableOneInSettings2"));
  }

  function isCurrentDocumentRequiredMode(mode: ChatMode): boolean {
    return CURRENT_DOCUMENT_REQUIRED_MODES.includes(mode);
  }

  function ensureCurrentDocumentModeAvailable(mode: ChatMode): boolean {
    if (placement === "tab" || !isCurrentDocumentRequiredMode(mode)) {
      return true;
    }

    if (getCurrentDocumentId()) {
      return true;
    }

    appendKbErrorMessage(
      translate("ai.chat.requiresAnOpenNoteOpenANoteOrSearch", { value: String(getChatModeLabel(mode)) })
    );
    return false;
  }

  /**
   * 统一提问入口：调用 orchestration 层
   */
  async function handleAskByMode(mode: ChatMode, question: string, submittedThinkingMode?: import("../../types/session").ThinkingMode, customDocIds?: string[], attachedDocs?: import("../../types/chat").AttachedKbDoc[], submittedWebAccessMode?: "off" | "smart" | "required", prevalidatedChatModelSelection?: ChatModelSelection) {
    if (kbSettingsLoadState !== "ready") {
      appendKbErrorMessage(translate("ai.chat.couldNotLoadKnowledgeBaseSettingsCheckTheStoredSettings"));
      return;
    }
    if (legacyReadOnly) {
      appendKbErrorMessage(translate("ai.chat.thisLegacyConversationIsReadOnlyAndCannotRun"));
      return;
    }
    if (import.meta.env.DEV) {
      console.debug("[KbMainPanel] askByMode called", {
        mode,
        questionPrefix: question.slice(0, 20),
        placement,
        hasCurrentDoc: !!getCurrentDocumentId(),
      });
    }

    if (!ensureCurrentDocumentModeAvailable(mode)) {
      return;
    }

    const chatModelSelection = prevalidatedChatModelSelection || await ensureValidChatModelSelection();
    if (!chatModelSelection) {
      appendChatModelUnavailableError();
      return;
    }

    kbSessionStore.maybeAutoGenerateTitle(question);

    const requestConversationId = activeConversationId;

    const abortController = getNewAbortController();

    const effectiveThinkingMode = submittedThinkingMode ?? $kbSessionStore.thinkingMode ?? "off";

    pushAgentDebugEvent("THINKING_MODE_SOURCE_SAFE", {
      sourceName: "handleAskByMode",
      rawValue: submittedThinkingMode,
      normalizedValue: effectiveThinkingMode,
      hasExplicitUserValue: submittedThinkingMode !== undefined && submittedThinkingMode !== null,
      mode,
    });

    pushAgentDebugEvent("WEB_ACCESS_MODE_SOURCE_SAFE", {
      sourceName: "handleAskByMode",
      rawValue: submittedWebAccessMode,
      normalizedValue: submittedWebAccessMode ?? effectiveWebAccessMode,
      hasExplicitUserValue: submittedWebAccessMode !== undefined && submittedWebAccessMode !== null,
    }, "info");

    const result = await askByMode({
      mode,
      question,
      conversationId: activeConversationId,
      conversationKind: legacyReadOnly ? "legacy" : "current",
      panelInstanceId,
      turnId: createPanelTurnId(),
      getState: () => $kbSessionStore,
      updateState: (updater) => {
        // 防御性保护 - 如果会话已切换，不写入当前会话
        kbSessionStore.update((state) => {
          if (state.activeConversationId !== requestConversationId) {
            console.warn("[KbMainPanel] updateState skipped: conversation switched during request");
            return state;
          }
          return { ...state, ...updater(state) };
        });
      },
      addMessage: (message) => {
        // 防御性保护 - 如果会话已切换，不写入当前会话
        kbSessionStore.update((state) => {
          if (state.activeConversationId !== requestConversationId) {
            console.warn("[KbMainPanel] addMessage skipped: conversation switched during request");
            return state;
          }
          return {
            ...state,
            messages: [...state.messages, message],
          };
        });
      },
      setMessages: (updater) => {
        // 防御性保护 - 如果会话已切换，不写入当前会话
        kbSessionStore.update((state) => {
          if (state.activeConversationId !== requestConversationId) {
            console.warn("[KbMainPanel] setMessages skipped: conversation switched during request");
            return state;
          }
          return {
            ...state,
            messages: updater(state.messages),
          };
        });
      },
      abortSignal: abortController.signal,
      chatModelSelection,
      thinkingMode: effectiveThinkingMode,
      customDocIds,
      attachedDocs,
      contextWindowTokens: getSelectedContextWindowTokens(),
      webAccessMode: submittedWebAccessMode ?? effectiveWebAccessMode,
      persistConversationNow: persistConversationCheckpoint,
    });

    // 只有当前会话仍等于请求归属会话时，才同步状态
    if (activeConversationId === requestConversationId) {
      refreshContextUsageSafe("ask_complete");
    } else {
      console.warn("[KbMainPanel] syncActiveConversationSnapshot skipped: conversation switched during request");
    }

    if (!result.success && result.error) {
      console.error(`[KbMainPanel] Ask failed: ${result.error}`);
    }
  }

  /** 重试与崩溃恢复入口：复用已有 user message。 */
  async function handleAskByModeWithExistingUser(
    mode: ChatMode,
    question: string,
    existingUserMessageId: string,
    prevalidatedChatModelSelection?: ChatModelSelection,
    customDocIds?: string[],
    attachedDocs?: import("../../types/chat").AttachedKbDoc[],
    submittedThinkingMode?: import("../../types/session").ThinkingMode,
    submittedWebAccessMode?: "off" | "smart" | "required",
    recovery?: import("../../types/chat").AgentRecoveryState,
  ) {
    if (kbSettingsLoadState !== "ready") {
      appendKbErrorMessage(translate("ai.chat.couldNotLoadKnowledgeBaseSettingsCheckTheStoredSettings"));
      return;
    }
    if (legacyReadOnly) {
      appendKbErrorMessage(translate("ai.chat.thisLegacyConversationIsReadOnlyAndCannotRun"));
      return;
    }
    if (!ensureCurrentDocumentModeAvailable(mode)) {
      return;
    }

    const chatModelSelection = prevalidatedChatModelSelection || await ensureValidChatModelSelection();
    if (!chatModelSelection) {
      appendChatModelUnavailableError();
      return;
    }

    const requestConversationId = activeConversationId;

    const abortController = getNewAbortController();

    const effectiveThinkingMode = submittedThinkingMode ?? $kbSessionStore.thinkingMode ?? "off";

    pushAgentDebugEvent("THINKING_MODE_SOURCE_SAFE", {
      sourceName: "handleAskByModeWithExistingUser",
      rawValue: submittedThinkingMode,
      normalizedValue: effectiveThinkingMode,
      hasExplicitUserValue: submittedThinkingMode !== undefined && submittedThinkingMode !== null,
    }, "info");

    const effectiveWebAccessModeForTurn = submittedWebAccessMode ?? effectiveWebAccessMode;

    pushAgentDebugEvent("WEB_ACCESS_MODE_SOURCE_SAFE", {
      sourceName: "handleAskByModeWithExistingUser",
      rawValue: submittedWebAccessMode,
      normalizedValue: effectiveWebAccessModeForTurn,
      hasExplicitUserValue: submittedWebAccessMode !== undefined && submittedWebAccessMode !== null,
    }, "info");

    const result = await askByMode({
      mode,
      question,
      conversationId: activeConversationId,
      conversationKind: legacyReadOnly ? "legacy" : "current",
      panelInstanceId,
      turnId: recovery?.checkpoint.identity.runId ?? createPanelTurnId(),
      existingUserMessageId,
      resumeCheckpoint: recovery?.checkpoint,
      thinkingMode: effectiveThinkingMode,
      customDocIds,
      attachedDocs,
      getState: () => $kbSessionStore,
      updateState: (updater) => {
        kbSessionStore.update((state) => {
          if (state.activeConversationId !== requestConversationId) {
            console.warn("[KbMainPanel] updateState skipped: conversation switched during request");
            return state;
          }
          return { ...state, ...updater(state) };
        });
      },
      addMessage: (message) => {
        kbSessionStore.update((state) => {
          if (state.activeConversationId !== requestConversationId) {
            console.warn("[KbMainPanel] addMessage skipped: conversation switched during request");
            return state;
          }
          return {
            ...state,
            messages: [...state.messages, message],
          };
        });
      },
      setMessages: (updater) => {
        kbSessionStore.update((state) => {
          if (state.activeConversationId !== requestConversationId) {
            console.warn("[KbMainPanel] setMessages skipped: conversation switched during request");
            return state;
          }
          return {
            ...state,
            messages: updater(state.messages),
          };
        });
      },
      abortSignal: abortController.signal,
      chatModelSelection,
      contextWindowTokens: getSelectedContextWindowTokens(),
      webAccessMode: effectiveWebAccessModeForTurn,
      persistConversationNow: persistConversationCheckpoint,
    });

    if (activeConversationId === requestConversationId) {
      refreshContextUsageSafe("regenerate_complete");
    }

    if (!result.success && result.error) {
      console.error(`[KbMainPanel] Existing turn retry failed: ${result.error}`);
    }
  }

  /**
   * 处理设置变更事件
   * 只刷新模型选项列表，不中断当前回答
   */
  function handleKbSettingsChanged(event: Event) {
    const detail = (event as CustomEvent).detail;
    const nextSettings = detail?.settings ?? detail;
    if (nextSettings && typeof nextSettings === "object") {
      kbSettingsLoadState = "ready";
    }
    if (nextSettings?.assistantActionAlignment) {
      assistantActionAlignment = nextSettings.assistantActionAlignment;
    }
    if (nextSettings?.chatAppearance) {
      chatAppearance = nextSettings.chatAppearance;
    }
    if (nextSettings?.webSearch?.enabled !== undefined) {
      webSearchEnabled = nextSettings.webSearch.enabled;
      // 全局联网搜索开关关闭时，effectiveWebAccessMode 会自动经 reactive 显示为 "off"
      // 不调用 setWebAccessMode("off") 覆盖会话保存的偏好，避免用户重新开启全局设置后丢失会话偏好
    }
    if (nextSettings?.quickPrompts) {
      quickPromptsEnabled = nextSettings.quickPrompts.enabled ?? false;
      quickPromptsDocId = nextSettings.quickPrompts.docId ?? "";
    }
    if (nextSettings?.workbenchProcessDisplayMode) {
      workbenchDisplayMode = nextSettings.workbenchProcessDisplayMode;
    }
    if (nextSettings?.reasoningProcessDisplayMode) {
      reasoningDisplayMode = nextSettings.reasoningProcessDisplayMode;
    }
    void refreshChatModelOptions();
  }

  function handleBeforeUnload() {
    // 仅作 best-effort 辅助；浏览器/Electron 不保证等待该 Promise。
    void kbSessionStore.persistConversationsNow();

    // 读取上一次 last-known 状态，保留同一会话的 permissionConfirmClicked
    const prev = readLastKnownState();
    const currentConversationId = ($kbSessionStore as ExtendedKbSessionState).activeConversationId ?? "";

    writeLastKnownState({
      asking: $kbSessionStore.asking,
      activeConversationId: currentConversationId,
      nativePermissionModalOpen,
      nativePermissionToolName: nativePermissionPreview?.toolName,
      nativePermissionTitle: nativePermissionPreview?.title,
      nativePermissionAction: nativePermissionPreview?.argsPreview?.["action"] as string | undefined,
      nativePermissionArgsPreview: nativePermissionPreview?.argsPreview,
      // 同一会话的已批准标记不得被覆盖
      ...(prev?.activeConversationId === currentConversationId && prev.permissionConfirmClicked === true
        ? { permissionConfirmClicked: true as const }
        : {}),
      lastJournalEvent: readTurnJournal()?.lastEventType,
      updatedAt: Date.now(),
    });
  }

  function handlePageHidden() {
    if (document.visibilityState === "hidden") {
      void kbSessionStore.persistConversationsNow();
    }
  }

  function handlePageHide() {
    void kbSessionStore.persistConversationsNow();
  }

  onMount(() => {
    // 弹窗开/关变化同步到工具栏 active 状态。
    conversationManager.setOnChange((isOpen) => {
      conversationManagerOpen = isOpen;
    });
    void (async () => {
      try {
        await kbSessionStore.hydrateConversations();
        sessionHydrationReady = true;
      } catch (error) {
        sessionHydrationFailed = true;
        console.warn("[KbMainPanel] 聊天记录恢复失败，已禁用发送：", error);
        return;
      }
      await refreshChatModelOptions();
      try {
        const settings = await getKbSettings();
        webSearchEnabled = settings.webSearch?.enabled ?? false;
        quickPromptsEnabled = settings.quickPrompts?.enabled ?? false;
        quickPromptsDocId = settings.quickPrompts?.docId ?? "";
        workbenchDisplayMode = settings.workbenchProcessDisplayMode ?? "collapsed";
        reasoningDisplayMode = settings.reasoningProcessDisplayMode ?? "collapsed";
        chatAppearance = settings.chatAppearance ?? DEFAULT_CHAT_APPEARANCE_SETTINGS;
        kbSettingsLoadState = "ready";
      } catch (error) {
        kbSettingsLoadState = "error";
        showMessage(translate("ai.chat.couldNotLoadKnowledgeBaseSettingsCheckTheStoredSettings"), 5000, "error");
        console.warn("[KbMainPanel] 知识库设置读取失败，已禁用发送：", error);
      }
      refreshContextUsageSafe("hydrate");
    })();
    window.addEventListener(KB_SETTINGS_CHANGED_EVENT, handleKbSettingsChanged as EventListener);

    // 页面卸载前立即 flush 当前会话持久化
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handlePageHidden);

    // 注册文档内容编辑确认桥 handler
    const unregisterConfirmationHandler = registerDocContentEditConfirmationHandler(panelInstanceId, async (request) => {
      return new Promise((resolve) => {
        activeDocContentEditConfirmationId = request.confirmationId;
        docContentEditModalOpen = true;
        docContentEditConfirmationResolve = resolve;
      });
    });

    // 注册 Native Agent 权限确认桥 handler（根据 displayMode 路由弹窗）
    const unregisterNativeBridge = RegisteredConfirmationBridge.register(panelInstanceId, async (preview) => {
      return new Promise((resolve) => {
        const displayMode = preview.displayMode ?? "summary";

        if (displayMode === "block_diff" && preview.editDiffPreview) {
          // Open block diff dialog via svelteDialog
          nativePermissionPreview = {
            toolName: preview.toolName,
            title: preview.title,
            risk: preview.risk,
            summary: preview.summary,
            operationLabel: preview.operationLabel,
            targetSummary: preview.targetSummary,
            impactSummary: preview.impactSummary,
            riskReason: preview.riskReason,
            warnings: preview.warnings,
            missingPreviewReason: preview.missingPreviewReason,
            argsPreview: preview.argsPreview,
            displayMode,
            confirmationId: preview.confirmationId,
            editDiffPreview: preview.editDiffPreview,
            arrowFlow: preview.arrowFlow,
            sections: preview.sections,
          };
          nativePermissionResolve = resolve;
          openEditDiffPreviewDialog(preview.editDiffPreview).then(async (result) => {
            if (nativePermissionResolve === resolve) {
              nativePermissionResolve = null;
            }
            if (result.type === "deny") {
              void cleanupNativePermissionConfirmation(preview.confirmationId);
              nativePermissionPreview = null;
              resolve(result);
              return;
            }
            // 块差异批准与摘要批准走同一耐久边界；持久化失败时安全拒绝
            const approved = await persistApprovalCheckpoint({
              toolName: preview.toolName,
              action: preview.argsPreview?.["action"] as string | undefined,
              innerAction: preview.argsPreview?.["innerAction"] as string | undefined,
              argsPreview: preview.argsPreview,
              confirmationId: preview.confirmationId,
            });
            nativePermissionPreview = null;
            resolve(approved ? result : { type: "deny", reason: "批准持久化失败，写入已安全阻止。请重新读取状态后再操作。" });
          });
        } else {
          // Summary and arrow flow share the lightweight native permission modal.
          nativePermissionPreview = {
            toolName: preview.toolName,
            title: preview.title,
            risk: preview.risk,
            summary: preview.summary,
            operationLabel: preview.operationLabel,
            targetSummary: preview.targetSummary,
            impactSummary: preview.impactSummary,
            riskReason: preview.riskReason,
            warnings: preview.warnings,
            missingPreviewReason: preview.missingPreviewReason,
            argsPreview: preview.argsPreview,
            displayMode,
            confirmationId: preview.confirmationId,
            editDiffPreview: preview.editDiffPreview,
            arrowFlow: preview.arrowFlow,
            sections: preview.sections,
          };
          nativePermissionModalOpen = true;
          nativePermissionResolve = resolve;
        }
      });
    });

    const unregisterSelectionAskHandler = setSelectionAskPayloadHandler(placement, handleSelectionAskPayload);

    return () => {
      unregisterConfirmationHandler();
      unregisterNativeBridge();
      unregisterSelectionAskHandler();
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handlePageHidden);
    };
  });

  let lastActiveConversationId = "";
  $: if (activeConversationId && activeConversationId !== lastActiveConversationId) {
    lastActiveConversationId = activeConversationId;
    refreshContextUsageSafe("conversation_switch");
  }

  let messagesDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  $: if (messages) {
    if (messagesDebounceTimer) clearTimeout(messagesDebounceTimer);
    messagesDebounceTimer = setTimeout(() => {
      refreshContextUsageSafe("messages_change");
    }, 500);
  }

  onDestroy(() => {
    if (messagesDebounceTimer) clearTimeout(messagesDebounceTimer);
    cancelPendingNativePermission("组件已销毁。");
    // 关闭仍打开的 Dock 会话管理弹窗并清空引用，避免留下孤立组件。
    conversationManager.destroy();
    // best-effort：组件销毁不会等待异步完成，主要保障来自问答生命周期检查点。
    void kbSessionStore.flushPersistence();
    window.removeEventListener(KB_SETTINGS_CHANGED_EVENT, handleKbSettingsChanged as EventListener);
  });
</script>

<div class={`kb-main-panel style-${chatAppearance.style}`} class:empty-chat={messages.length === 0} class:has-sidebar={conversationPanelView.hasSidebar} class:mobile={placement === "mobile"}
  use:observeCompactDesktopWidget={(compact) => { compactDesktop = compact; }}>
  <!-- 会话侧边栏（Dock 不使用内嵌侧栏，会话管理走统一弹窗） -->
  {#if conversationPanelView.renderInlineSidebar}
    {#if placement === "mobile" && conversationSidebarOpen}
      <button type="button" class="mobile-sidebar-backdrop" aria-label={translate("ai.chat.closeConversationDrawer")}
        on:click={handleCloseConversationSidebar} use:closeOnMobileBack={handleCloseConversationSidebar}></button>
    {/if}
    <ConversationSidebar
      {conversations}
      {activeConversationId}
      mobile={placement === "mobile"}
      open={conversationSidebarOpen}
      disabled={asking || !sessionHydrationReady}
      on:create={handleCreateConversation}
      on:switch={handleSwitchConversation}
      on:rename={handleRenameConversation}
      on:delete={handleDeleteConversation}
      on:close={handleCloseConversationSidebar}
    />
  {/if}

  <!-- 主内容区 -->
  <div class="main-content" inert={placement === "mobile" && (conversationSidebarOpen || mobileSettingsOpen)}>
    {#if sessionHydrationReady && legacyReadOnly}
      <div class="legacy-archive-banner" role="status">
        {translate("ai.chat.archivedConversationsSupportViewingSearchingAndDeletion")}
      </div>
    {/if}
    <!-- 顶部工具栏 -->
    <div class="top-toolbar">
      <div class="toolbar-left">
        <button
          type="button"
          class="toolbar-btn"
          on:click={toggleConversationSidebar}
          class:active={conversationPanelView.toolbarActive}
          title={conversationListLabel}
          aria-label={conversationListLabel}
        >
          <span class="btn-icon"><SiyuanIcon name="iconMenu" size={15} /></span>
        </button>
        <button
          type="button"
          class="toolbar-btn"
          on:click={handleCreateConversation}
          disabled={asking || !sessionHydrationReady}
          title={entryMessage("mobile.ai.newConversation")}
          aria-label={entryMessage("mobile.ai.newConversation")}
        >
          <span class="btn-icon"><SiyuanIcon name="iconAdd" size={15} /></span>
        </button>
        <button
          type="button"
          class="toolbar-btn"
          on:click={handleOpenSettings}
          title={entryMessage("mobile.ai.openSettings")}
          aria-label={entryMessage("mobile.ai.openSettings")}
        >
          <span class="btn-icon"><SiyuanIcon name="iconSettings" size={15} /></span>
        </button>
      </div>
      {#if compactDesktop}<span class="classic-kb-title">{entryMessage("widget.notebrain.title")}</span>{/if}
      <div class="toolbar-right">
        <button
          type="button"
          class="toolbar-btn"
          on:click={handleCopyConversation}
          disabled={!hasMessagesToCopy || asking}
          title={asking ? entryMessage("mobile.ai.copyAfterReply") : isCopiedAll ? entryMessage("mobile.ai.copied") : entryMessage("mobile.ai.copyEntireConversation")}
        >
          <span class="btn-icon">
            <SiyuanIcon name={isCopiedAll ? "iconCheck" : "iconCopy"} size={15} />
          </span>
          <span class="btn-label">{isCopiedAll ? entryMessage("mobile.ai.copied") : entryMessage("mobile.ai.copyConversation")}</span>
        </button>
        {#if placement === "mobile" && onClose}
          <button
            type="button"
            class="toolbar-btn mobile-close-btn"
            on:click={onClose}
            title={entryMessage("mobile.ai.closeKnowledgeBase")}
            aria-label={entryMessage("mobile.ai.closeKnowledgeBase")}
          >
            <span class="btn-icon"><SiyuanIcon name="iconClose" size={15} /></span>
          </button>
        {/if}
      </div>
    </div>

    <!-- 聊天区（消息列表 + 输入框） -->
    <div class="chat-wrapper">
      <!-- 聊天消息区域 -->
      <div class="chat-area">
        <ChatMessageList
          {messages}
          conversationId={activeConversationId}
          readOnly={legacyReadOnly}
          on:regenerate={handleRegenerate}
          on:retry={handleRetry}
          on:quoteSelection={handleQuoteSelection}
          on:editUserMessage={handleEditUserMessage}
          on:deleteTurn={handleDeleteTurn}
          on:resumeAgent={handleResumeAgent}
          on:sendSuggestedQuestion={handleSuggestedQuestion}
          {assistantActionAlignment}
          chatAppearanceStyle={chatAppearance.style}
          userAvatar={chatAppearance.userAvatar}
          assistantAvatar={chatAppearance.assistantAvatar}
          suggestedQuestions={needsChatModel ? [] : suggestedQuestions}
          {workbenchDisplayMode}
          {reasoningDisplayMode}
          preferEmptyCopy={needsChatModel}
          emptyTitle={placement === "mobile" ? entryMessage("mobile.ai.startChat") : needsChatModel ? translate("ai.chat.noChatModelConfigured") : translate("mobile.ai.startChat")}
          emptyDescription={placement === "mobile" ? entryMessage("mobile.ai.chooseScopeAndAsk") : needsChatModel ? translate("ai.chat.addAChatModelInAiKnowledgeBaseSettings") : placement === "tab"
            ? translate("ai.chat.aChatTabCanSearchTheEntireKnowledgeBase")
            : translate("mobile.ai.chooseScopeAndAsk")}
        />

        <!-- 输入区 -->
        <ChatInputBar
          bind:this={chatInputBarRef}
          selectedMode={selectedMode}
          value={draftQuestion ?? ""}
          disabled={asking || !sessionHydrationReady || kbSettingsLoadState !== "ready" || legacyReadOnly}
          placeholder={composerPlaceholder}
          asking={asking}
          modelOptions={chatModelOptions}
          selectedModelKey={selectedChatModelKey}
          thinkingMode={$kbSessionStore.thinkingMode ?? "off"}
          contextUsage={$kbSessionStore.contextUsage}
          latestCompactionSnapshot={legacyReadOnly ? undefined : $kbSessionStore.latestCompactionSnapshot}
          uncoveredCompletedTurnCount={$kbSessionStore.contextUsage?.uncoveredCompletedTurnCount ?? 0}
          compactableTurnCount={$kbSessionStore.contextUsage?.compactableTurnCount ?? 0}
          {availableModes}
          webSearchEnabled={webSearchEnabled}
          webAccessMode={effectiveWebAccessMode}
          {quickPromptsEnabled}
          {quickPromptsDocId}
          chatAppearanceStyle={chatAppearance.style}
          mobile={placement === "mobile"}
          on:webAccessModeChange={(e) => { kbSessionStore.setWebAccessMode(e.detail); }}
          on:send={handleSend}
          on:stop={handleStop}
          on:modeChange={handleModeChange}
          on:input={handleInputChange}
          on:modelChange={handleModelChange}
          on:refreshModels={refreshChatModelOptions}
          on:thinkingModeChange={handleThinkingModeChange}
          on:attachedDocsChange={handleComposerAttachedDocsChange}
          on:compressionRequest={handleCompressionRequest}
        />
      </div>
    </div>
  </div>

  {#if placement === "mobile" && mobileSettingsOpen}
    <div class="mobile-settings-overlay" use:registerMobileSettingsBack>
      <KbSettingsPanel bind:this={mobileSettingsPanel} mobile={true} close={handleCloseMobileSettings} />
    </div>
  {/if}
</div>

<DocContentEditConfirmationModal
  open={docContentEditModalOpen}
  confirmationId={activeDocContentEditConfirmationId}
  on:close={handleDocContentEditModalClose}
  on:cancel={handleDocContentEditCancelled}
  on:confirmed={handleDocContentEditConfirmed}
/>

<AgentToolPermissionModal
  open={nativePermissionModalOpen}
  toolName={nativePermissionPreview?.toolName ?? ""}
  title={nativePermissionPreview?.title ?? ""}
  risk={nativePermissionPreview?.risk ?? "medium"}
  summary={nativePermissionPreview?.summary ?? ""}
  operationLabel={nativePermissionPreview?.operationLabel ?? ""}
  targetSummary={nativePermissionPreview?.targetSummary ?? ""}
  impactSummary={nativePermissionPreview?.impactSummary ?? ""}
  riskReason={nativePermissionPreview?.riskReason ?? ""}
  warnings={nativePermissionPreview?.warnings ?? []}
  missingPreviewReason={nativePermissionPreview?.missingPreviewReason ?? ""}
  argsPreview={nativePermissionPreview?.argsPreview ?? {}}
  sections={nativePermissionPreview?.sections ?? []}
  arrowFlow={nativePermissionPreview?.arrowFlow}
  on:confirmed={handleNativePermissionConfirm}
  on:cancel={handleNativePermissionCancel}
/>

<style lang="scss">
  @use './_kb-tokens' as *;

  .kb-main-panel {
    display: flex;
    flex-direction: row;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    background: var(--b3-theme-background);
    position: relative;

    &.style-minimal {
      background: var(--b3-theme-background, #fff);
    }

    &.style-prose {
      background: var(--b3-theme-background, #fff);
    }

    &.style-card {
      background: var(--b3-theme-background, #fff);
    }

    &.style-minimal .main-content,
    &.style-prose .main-content,
    &.style-card .main-content {
      background: transparent;
    }

    // Sidebar open/close transition
    &.has-sidebar {
      :global(.conversation-sidebar) {
        // Sidebar slides in from left with spring-like easing
        animation: sidebar-slide-in 250ms $kb-ease-out both;
      }
    }
  }

  // ---- Non-default chat shell ----
  .kb-main-panel.style-minimal,
  .kb-main-panel.style-prose,
  .kb-main-panel.style-card {
    .top-toolbar {
      background: transparent;
      border-bottom: none;
      box-shadow: none;
      padding: 8px 12px;
      min-height: 32px;
    }

    .toolbar-btn {
      border: none;
      background: transparent;
      color: var(--b3-theme-on-background, CanvasText);

      &:hover:not(:disabled) {
        background: color-mix(in srgb, var(--b3-theme-on-surface, #1f2329) 8%, transparent);
        border-color: transparent;
        box-shadow: none;
        transform: none;
      }

      &:active:not(:disabled) {
        transform: scale(0.97);
      }

      &.active {
        background: color-mix(in srgb, var(--b3-theme-primary, #3577f0) 12%, transparent);
        color: color-mix(in srgb, var(--b3-theme-primary, Highlight) 78%, var(--b3-theme-on-background, CanvasText));
        box-shadow: none;
      }
    }

    .btn-label {
      display: none;
    }

    .chat-wrapper {
      justify-content: center;
    }

    .chat-area {
      max-width: min(100%, 900px);
      margin: 0 auto;
      width: 100%;
      padding: 0;

      :global(.chat-input-wrapper) {
        margin-top: 0;
        padding-top: 0;
        border-top: none;
      }
    }
  }

  .kb-main-panel.style-minimal.empty-chat,
  .kb-main-panel.style-prose.empty-chat,
  .kb-main-panel.style-card.empty-chat {
    .chat-area {
      justify-content: center;
    }

    :global(.chat-message-list) {
      flex: 0 0 auto;
      min-height: 0;
    }

    :global(.chat-scroll-viewport) {
      height: auto;
    }

    :global(.empty-state) {
      height: auto;
      padding: 24px 0;
    }
  }

  @keyframes sidebar-slide-in {
    from {
      opacity: 0;
      transform: translateX(-20px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }

  .main-content {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  // ---- Top Toolbar ----
  .top-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: $kb-space-xs $kb-space-md;
    background: var(--b3-theme-background);
    border-bottom: 1px solid color-mix(in srgb, var(--b3-border-color) 60%, transparent);
    gap: $kb-space-sm;
    flex-shrink: 0;
    min-height: 38px;
    flex-wrap: wrap;
    box-shadow: $kb-shadow-card;
    z-index: 1;
    position: relative;
  }

  .toolbar-left,
  .toolbar-right {
    display: flex;
    align-items: center;
    gap: $kb-space-xs;
    flex-wrap: wrap;
  }

  // ---- Toolbar Button ----
  .toolbar-btn {
    display: flex;
    align-items: center;
    gap: $kb-space-xs;
    padding: $kb-space-xs $kb-space-sm;
    background: transparent;
    border: 1px solid var(--b3-border-color);
    border-radius: $kb-radius-md;
    cursor: pointer;
    font-size: $kb-fs-sm;
    color: var(--b3-theme-on-background, CanvasText);
    transition:
      background $kb-dur-fast $kb-ease-out,
      border-color $kb-dur-fast $kb-ease-out,
      box-shadow $kb-dur-fast $kb-ease-out,
      transform $kb-dur-fast $kb-ease-out;
    box-shadow: $kb-shadow-none;

    &:hover:not(:disabled) {
      background: var(--b3-theme-background-light);
      border-color: color-mix(in srgb, var(--b3-theme-primary) 20%, var(--b3-border-color));
      box-shadow: $kb-shadow-raised;
      transform: translateY(-1px);
    }

    &:focus-visible {
      outline: 2px solid var(--b3-theme-primary, Highlight);
      outline-offset: 2px;
    }

    &:active:not(:disabled) {
      transform: translateY(0) scale(0.97);
      box-shadow: $kb-shadow-card;
    }

    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    &.active {
      background: color-mix(in srgb, var(--b3-theme-primary) 12%, transparent);
      border-color: color-mix(in srgb, var(--b3-theme-primary) 35%, var(--b3-border-color));
      color: color-mix(in srgb, var(--b3-theme-primary, Highlight) 78%, var(--b3-theme-on-background, CanvasText));
      box-shadow: $kb-shadow-card;

      // Liquid glass inner highlight
      box-shadow:
        $kb-shadow-card,
        inset 0 1px 0 rgba(255, 255, 255, 0.4);
    }
  }

  .btn-icon {
    display: flex;
    align-items: center;
    font-size: $kb-fs-sm;
  }

  .btn-label {
    font-size: $kb-fs-sm;
    line-height: 1;
  }

  // ---- Chat Area Layout ----
  .chat-wrapper {
    display: flex;
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: hidden;

    .chat-area {
      flex: 1;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      position: relative;
      // Subtle breathing space
      padding: 0 $kb-space-sm;

      // Input bar as bottom: fixed height, not compressed
      :global(.chat-input-wrapper) {
        flex-shrink: 0;
        width: 100%;
        // Subtle top separator to separate messages from input
        border-top: 1px solid color-mix(in srgb, var(--b3-border-color) 50%, transparent);
        padding-top: $kb-space-xs;
        margin-top: $kb-space-xs;
      }
    }
  }

  // ---- Custom Scrollbar ----
  .chat-area {
    // Webkit scrollbar styling
    &::-webkit-scrollbar {
      width: 5px;
    }

    &::-webkit-scrollbar-track {
      background: transparent;
    }

    &::-webkit-scrollbar-thumb {
      background: color-mix(in srgb, var(--b3-theme-on-surface) 18%, transparent);
      border-radius: 3px;

      &:hover {
        background: color-mix(in srgb, var(--b3-theme-on-surface) 30%, transparent);
      }
    }
  }

  :global(.mobile-kb-chat-dialog .dialog-content) {
    padding: 0;
    overflow: hidden;
  }

  :global(.mobile-kb-chat-dialog .b3-dialog__container) {
    max-width: 100vw;
    max-height: 100dvh;
  }

  .kb-main-panel.mobile {
    flex-direction: column;
    height: 100%;
    background: var(--b3-theme-background);

    &.has-sidebar :global(.conversation-sidebar) {
      position: absolute;
      inset: 0 auto 0 0;
      width: min(86vw, 320px);
      max-width: 320px;
      z-index: 30;
      animation: none;
      box-shadow: 12px 0 28px rgb(0 0 0 / 18%);
    }

    &.has-sidebar .mobile-close-btn {
      visibility: hidden;
    }

    .mobile-sidebar-backdrop {
      position: absolute;
      inset: 0;
      z-index: 29;
      padding: 0;
      border: 0;
      background: rgb(0 0 0 / 42%);
    }

    .top-toolbar {
      min-height: 44px;
      padding: max(6px, var(--siyuan-homepage-mobile-safe-area-top, env(safe-area-inset-top))) 10px 6px;
      gap: 6px;
      flex-wrap: nowrap;
      box-shadow: none;
    }

    .toolbar-left,
    .toolbar-right {
      gap: 6px;
      flex-wrap: nowrap;
    }

    .toolbar-btn {
      min-width: 44px;
      min-height: 44px;
      justify-content: center;
      padding: 0 10px;
      border-radius: 12px;
      transform: none;

      &:hover:not(:disabled) {
        transform: none;
      }
    }

    .mobile-close-btn {
      flex: 0 0 44px;
    }

    .btn-label {
      display: none;
    }

    .chat-wrapper .chat-area {
      padding: 0;

      :global(.chat-input-wrapper) {
        margin-top: 0;
        padding-top: 0;
        padding-bottom: max(8px, env(safe-area-inset-bottom));
      }
    }

    .mobile-settings-overlay {
      position: absolute;
      inset: 0;
      z-index: 60;
      display: flex;
      min-width: 0;
      min-height: 0;
      background: var(--b3-theme-background);
    }
  }

  // ---- Dark Mode ----
  @media (prefers-color-scheme: dark) {
    .kb-main-panel .top-toolbar {
      box-shadow:
        0 1px 3px rgba(0, 0, 0, 0.20),
        0 1px 2px rgba(0, 0, 0, 0.12);
      border-bottom-color: color-mix(in srgb, var(--b3-border-color) 40%, transparent);
    }

    .kb-main-panel .toolbar-btn {
      &.active {
        box-shadow:
          0 1px 3px rgba(0, 0, 0, 0.20),
          0 1px 2px rgba(0, 0, 0, 0.12),
          inset 0 1px 0 rgba(255, 255, 255, 0.08);
      }

      &:hover:not(:disabled) {
        box-shadow:
          0 4px 12px rgba(0, 0, 0, 0.24),
          0 1px 3px rgba(0, 0, 0, 0.12);
      }
    }
  }

  // ---- Reduced Motion ----
  @media (prefers-reduced-motion: reduce) {
    .kb-main-panel.has-sidebar :global(.conversation-sidebar) {
      animation: none;
    }

    .kb-main-panel .toolbar-btn {
      transition: none;
    }
  }
</style>
