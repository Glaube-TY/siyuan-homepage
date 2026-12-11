<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  const translate = useI18n().t;
  import { createEventDispatcher, onDestroy, tick } from "svelte";
  import ChatMessageItem from "./chat-message-item.svelte";
  import { kbSessionStore } from "../../stores/kb-session-store";
  import type { ChatMessage } from "../../types/chat";
  import type { KbAssistantActionAlignment, KbChatAppearanceStyle, KbChatAvatarSettings } from "../../types/settings";
  import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";

  export let messages: ChatMessage[] = [];
  export let conversationId: string = "";
  export let assistantActionAlignment: KbAssistantActionAlignment = "left";
  export let workbenchDisplayMode: "collapsed" | "expanded" | "auto" = "collapsed";
  export let reasoningDisplayMode: "collapsed" | "expanded" | "auto" = "collapsed";
  export let chatAppearanceStyle: KbChatAppearanceStyle = "default";
  export let userAvatar: KbChatAvatarSettings = { kind: "default" };
  export let assistantAvatar: KbChatAvatarSettings = { kind: "default" };
  export let readOnly: boolean = false;

  export let emptyTitle: string = translate("ai.chat.startAConversation");
  export let emptyDescription: string = translate("ai.chat.openADocumentToStartAskingQuestions");
  export let preferEmptyCopy: boolean = false;

  // 根据样式推导空态文案与图标（default 保持原有 props）
  const STYLE_EMPTY_META: Record<
    Exclude<KbChatAppearanceStyle, "default">,
    { title: string; desc: string; icon: string | null }
  > = {
    minimal: { title: translate("ai.chat.howCanIHelp"), desc: translate("ai.chat.askAQuestionAboutYourKnowledgeBase"), icon: null },
    prose: { title: translate("ai.chat.organizeYourKnowledgeBase"), desc: translate("ai.chat.exploreConnectionsInYourNotes"), icon: null },
    card: { title: translate("ai.chat.whatWouldYouLikeToDiscuss"), desc: translate("ai.chat.organizeIdeasFindSourcesOrDraftContent"), icon: "iconNotebrain" },
  };

  $: displayEmptyTitle = preferEmptyCopy || chatAppearanceStyle === "default"
    ? emptyTitle
    : STYLE_EMPTY_META[chatAppearanceStyle].title;
  $: displayEmptyDescription = preferEmptyCopy || chatAppearanceStyle === "default"
    ? emptyDescription
    : STYLE_EMPTY_META[chatAppearanceStyle].desc;
  $: displayEmptyIconName = chatAppearanceStyle === "default"
    ? "iconNotebrain"
    : STYLE_EMPTY_META[chatAppearanceStyle].icon;

  // 快捷建议问题
  export let suggestedQuestions: string[] = [];

  // 从 store 订阅 asking 状态
  $: asking = $kbSessionStore.asking;

  // 最后一条消息
  $: lastMessage = messages[messages.length - 1] ?? null;

  // 内部推导：最后一条消息是否为 assistant
  $: lastAssistantMessageId = lastMessage?.role === "assistant" ? lastMessage.id : null;

  // 内部推导：最后一条消息是否为 error
  $: lastErrorMessageId = lastMessage?.role === "error" ? lastMessage.id : null;

  // 内部推导：是否可以重新生成
  // 需要存在至少一条 user 消息，且最后一条消息是 assistant，且当前不是 asking 状态
  $: hasUserMessage = messages.some((m) => m.role === "user");
  $: canRegenerate = !readOnly && !asking && lastMessage?.role === "assistant" && hasUserMessage;

  // 内部推导：是否可以重试（最后一条消息是 error）
  $: canRetry = !readOnly && !asking && lastMessage?.role === "error" && hasUserMessage;

  const dispatch = createEventDispatcher<{
    regenerate: void;
    retry: void;
    quoteSelection: { text: string };
    editUserMessage: { text: string };
    deleteTurn: { assistantMessageId: string };
    resumeAgent: { assistantMessageId: string };
    sendSuggestedQuestion: string;
  }>();

  /**
   * 处理快捷建议问题点击
   */
  function handleSuggestedQuestion(question: string) {
    dispatch('sendSuggestedQuestion', question);
  }

  let scrollContainer: HTMLElement;

  // 记录最后一条消息的 id，用于判断是否是新增消息
  let lastMessageId: string | null = null;

  // 底部阈值：距离底部多少像素内视为"在底部附近"
  const BOTTOM_THRESHOLD = 80;
  let followStreamToBottom = true;
  let autoScrollRaf: number | undefined;
  let lastConversationId: string | null = null;
  let followRequestId = 0;
  let previousAsking = false;
  let destroyed = false;

  /**
   * 检查当前是否在底部附近
   */
  function isNearBottom(): boolean {
    if (!scrollContainer) return true;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
    const distanceToBottom = scrollHeight - scrollTop - clientHeight;
    return distanceToBottom <= BOTTOM_THRESHOLD;
  }

  /**
   * 滚动到底部
   */
  function scrollToBottom() {
    if (scrollContainer) {
      scrollContainer.scrollTop = scrollContainer.scrollHeight;
    }
  }

  function cancelAutoScroll(): void {
    if (autoScrollRaf === undefined) return;
    cancelAnimationFrame(autoScrollRaf);
    autoScrollRaf = undefined;
  }

  function scheduleScrollToBottom(): void {
    if (!scrollContainer || !followStreamToBottom) return;
    if (autoScrollRaf !== undefined) return;
    autoScrollRaf = requestAnimationFrame(() => {
      autoScrollRaf = undefined;
      if (followStreamToBottom) scrollToBottom();
    });
  }

  /**
   * 处理滚动事件
   * 用于追踪用户滚动位置（预留，当前主要依赖 isNearBottom 判断）
   */
  function handleScroll() {
    followStreamToBottom = isNearBottom();
    if (!followStreamToBottom) {
      followRequestId += 1;
      cancelAutoScroll();
    }
    if (asking && followStreamToBottom) {
      if (scrollNavRaf !== undefined) {
        cancelAnimationFrame(scrollNavRaf);
        scrollNavRaf = undefined;
      }
      setActiveTurnToLatest();
      return;
    }
    if (scrollNavRaf) cancelAnimationFrame(scrollNavRaf);
    scrollNavRaf = requestAnimationFrame(() => {
      updateActiveTurnFromScroll();
      scrollNavRaf = undefined;
    });
  }

  // ===== 问答导航 =====
  interface TurnNavItem {
    messageId: string;
    index: number;
    preview: string;
  }

  // 基于 messages 派生问答导航项（只取 user 消息，不写入 store）
  $: turnNavItems = ((): TurnNavItem[] => {
    let idx = 0;
    return messages
      .filter((m) => m.role === "user" && m.content?.trim())
      .map((m) => {
        idx += 1;
        const raw = m.content.trim().replace(/\s+/g, " ");
        const preview = raw.length > 50 ? raw.slice(0, 50) + "…" : raw;
        return { messageId: m.id, index: idx, preview };
      });
  })();

  const MAX_NAV_ITEMS = 10;

  // 消息变化后：若 active 不在当前列表中，默认设为最后一轮
  $: if (turnNavItems.length > 0) {
    const exists = turnNavItems.some((t) => t.messageId === activeTurnMessageId);
    if (!exists) {
      activeTurnMessageId = turnNavItems[turnNavItems.length - 1]?.messageId;
    }
  }

  // 当前视口正在查看的用户问题轮次
  let activeTurnMessageId: string | undefined;
  let scrollNavRaf: number | undefined;

  function setActiveTurnToLatest(): void {
    const latestTurnMessageId = turnNavItems[turnNavItems.length - 1]?.messageId;
    if (latestTurnMessageId && latestTurnMessageId !== activeTurnMessageId) {
      activeTurnMessageId = latestTurnMessageId;
    }
  }

  async function forceFollowToBottom(expectedConversationId = conversationId): Promise<void> {
    followStreamToBottom = true;
    cancelAutoScroll();
    if (scrollNavRaf !== undefined) {
      cancelAnimationFrame(scrollNavRaf);
      scrollNavRaf = undefined;
    }
    const requestId = ++followRequestId;
    await tick();
    if (
      destroyed
      || requestId !== followRequestId
      || expectedConversationId !== conversationId
      || !followStreamToBottom
    ) return;
    setActiveTurnToLatest();
    if (messages.length > 0) scheduleScrollToBottom();
  }

  function syncAskingFollowState(nextAsking: boolean): void {
    const startedAsking = nextAsking && !previousAsking;
    previousAsking = nextAsking;
    if (startedAsking) void forceFollowToBottom();
  }

  $: syncAskingFollowState(asking);

  function observeMessages(node: HTMLElement) {
    if (typeof ResizeObserver === "undefined") return { destroy() {} };
    const observer = new ResizeObserver(() => {
      if (followStreamToBottom) scheduleScrollToBottom();
    });
    observer.observe(node);
    return {
      destroy() {
        observer.disconnect();
      },
    };
  }

  $: if (conversationId !== lastConversationId) {
    lastConversationId = conversationId;
    lastMessageId = null;
    void forceFollowToBottom(conversationId);
  }

  // 新增 user 消息代表用户开始了最新一轮，不继承此前浏览历史的位置。
  $: if (messages.length > 0 && scrollContainer) {
    const currentLastMessage = messages[messages.length - 1];
    if (currentLastMessage.id !== lastMessageId) {
      lastMessageId = currentLastMessage.id;
      if (currentLastMessage.role === "user") {
        void forceFollowToBottom();
      } else if (followStreamToBottom) {
        scheduleScrollToBottom();
      }
    }
  }

  // 根据 activeTurnMessageId 截取附近最多 10 个导航项
  $: visibleTurnNavItems = ((): TurnNavItem[] => {
    if (turnNavItems.length <= MAX_NAV_ITEMS) return turnNavItems;
    const activeIndex = turnNavItems.findIndex(
      (t) => t.messageId === activeTurnMessageId
    );
    const center = activeIndex >= 0 ? activeIndex : turnNavItems.length - 1;
    const half = Math.floor(MAX_NAV_ITEMS / 2);
    let start = center - half;
    if (start < 0) start = 0;
    if (start > turnNavItems.length - MAX_NAV_ITEMS) {
      start = turnNavItems.length - MAX_NAV_ITEMS;
    }
    return turnNavItems.slice(start, start + MAX_NAV_ITEMS);
  })();

  // 当前高亮的消息 id（点击跳转后的短暂高亮）
  let highlightedUserMessageId: string | null = null;
  let highlightedAssistantMessageId: string | null = null;
  let highlightTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * 根据当前滚动位置计算正在查看的用户问题轮次
   */
  function updateActiveTurnFromScroll() {
    if (!scrollContainer || turnNavItems.length === 0) return;
    const viewportCenter =
      scrollContainer.scrollTop + scrollContainer.clientHeight / 2;

    let bestId: string | undefined = turnNavItems[0]?.messageId;
    for (const item of turnNavItems) {
      const anchor = scrollContainer.querySelector(
        `.message-anchor[data-message-id="${item.messageId}"]`
      ) as HTMLElement | null;
      if (!anchor) continue;
      if (anchor.offsetTop <= viewportCenter) {
        bestId = item.messageId;
      } else {
        break;
      }
    }
    activeTurnMessageId = bestId;
  }

  /**
   * 滚动到指定消息并短暂高亮该轮问答
   */
  function scrollToMessage(messageId: string) {
    followStreamToBottom = false;
    followRequestId += 1;
    cancelAutoScroll();
    activeTurnMessageId = messageId;
    const target = scrollContainer?.querySelector(
      `.message-anchor[data-message-id="${messageId}"]`
    ) as HTMLElement | null;
    if (!target) return;

    target.scrollIntoView({ behavior: "smooth", block: "center" });

    // 高亮 user 消息
    highlightedUserMessageId = messageId;

    // 找到该 user 消息后面的第一条 assistant 消息，一并高亮
    const userIndex = messages.findIndex((m) => m.id === messageId);
    if (userIndex >= 0) {
      for (let i = userIndex + 1; i < messages.length; i++) {
        if (messages[i].role === "assistant") {
          highlightedAssistantMessageId = messages[i].id;
          break;
        }
      }
    }

    // 约 1600ms 后清除高亮
    if (highlightTimer) {
      clearTimeout(highlightTimer);
    }
    highlightTimer = setTimeout(() => {
      highlightedUserMessageId = null;
      highlightedAssistantMessageId = null;
    }, 1600);
  }

  onDestroy(() => {
    destroyed = true;
    followRequestId += 1;
    if (highlightTimer) {
      clearTimeout(highlightTimer);
    }
    if (scrollNavRaf) {
      cancelAnimationFrame(scrollNavRaf);
    }
    cancelAutoScroll();
  });

</script>

<div class={`chat-message-list style-${chatAppearanceStyle}`}>
  <div class="chat-scroll-viewport" bind:this={scrollContainer} on:scroll={handleScroll}>
    {#if messages.length === 0}
      <div class="empty-state">
        {#if displayEmptyIconName}
          <div class="empty-icon"><SiyuanIcon name={displayEmptyIconName} size={48} /></div>
        {/if}
        <div class="empty-title">{displayEmptyTitle}</div>
        <div class="empty-desc">{displayEmptyDescription}</div>
        <!-- 快捷建议问题 -->
        {#if suggestedQuestions.length > 0}
          <div class="suggested-questions">
            {#each suggestedQuestions as question}
              <button
                type="button"
                class="suggested-question-btn"
                on:click={() => handleSuggestedQuestion(question)}
                disabled={asking}
              >
                {question}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {:else}
      <div class="messages" use:observeMessages>
        {#each messages as message (message.id)}
          <!-- 消息项：传入消息数据和状态标识 -->
          <div
            class="message-anchor"
            data-message-id={message.id}
            class:is-highlighted={message.id === highlightedUserMessageId || message.id === highlightedAssistantMessageId}
          >
            <svelte:component
              this={ChatMessageItem}
              {message}
              isLastAssistant={message.id === lastAssistantMessageId}
              isLastError={message.id === lastErrorMessageId}
              {canRegenerate}
              {canRetry}
              {asking}
              {readOnly}
              {assistantActionAlignment}
              {workbenchDisplayMode}
              {reasoningDisplayMode}
              {chatAppearanceStyle}
              {userAvatar}
              {assistantAvatar}
              on:regenerate={() => dispatch('regenerate')}
              on:retry={() => dispatch('retry')}
              on:quoteSelection={(e) => dispatch('quoteSelection', e.detail)}
              on:editUserMessage={(e) => dispatch('editUserMessage', e.detail)}
              on:deleteTurn={(e) => dispatch('deleteTurn', e.detail)}
              on:resumeAgent={(e) => dispatch('resumeAgent', e.detail)}
            />
          </div>
        {/each}
      </div>
    {/if}
  </div>

  {#if messages.length > 0 && visibleTurnNavItems.length >= 2}
    <nav class="conversation-jump-rail" aria-label={translate("ai.chat.conversationTurns")}>
      {#each visibleTurnNavItems as item (item.messageId)}
        {@const jumpLabel = translate("ai.chat.jumpToTurn", { value: String(item.index), detail: String(item.preview) })}
        <button
          type="button"
          class="jump-item"
          class:active={item.messageId === activeTurnMessageId || item.messageId === highlightedUserMessageId}
          aria-current={item.messageId === activeTurnMessageId ? "location" : undefined}
          aria-label={jumpLabel}
          title={jumpLabel}
          on:click={() => scrollToMessage(item.messageId)}
        >
          <span class="jump-dot" aria-hidden="true"></span>
        </button>
      {/each}
    </nav>
  {/if}
</div>

<style lang="scss">
  @use '../panels/_kb-tokens' as *;

  .chat-message-list {
    flex: 1;
    min-height: 0;
    position: relative;
    overflow: hidden;
    padding: 0;
  }

  .chat-scroll-viewport {
    height: 100%;
    overflow-y: auto;
    padding: $kb-space-xl $kb-space-md $kb-space-md;
    box-sizing: border-box;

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

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    color: var(--b3-theme-on-surface-light);
    text-align: center;
  }

  .empty-icon {
    font-size: 48px;
    margin-bottom: $kb-space-lg;
    opacity: 0.6;
  }

  .empty-title {
    font-size: $kb-fs-xxl;
    font-weight: 500;
    margin-bottom: $kb-space-sm;
  }

  .empty-desc {
    font-size: $kb-fs-md;
    opacity: 0.8;
  }

  .suggested-questions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: $kb-space-sm;
    margin-top: $kb-space-2xl;
    max-width: 400px;
  }

  .suggested-question-btn {
    padding: $kb-space-sm $kb-space-lg;
    background: var(--b3-theme-surface);
    border: 1px solid var(--b3-theme-surface-lighter);
    border-radius: $kb-radius-xl;
    cursor: pointer;
    font-size: $kb-fs-md;
    color: var(--b3-theme-on-surface);
    transition:
      background $kb-dur-fast $kb-ease-out,
      border-color $kb-dur-fast $kb-ease-out,
      box-shadow $kb-dur-fast $kb-ease-out,
      transform $kb-dur-fast $kb-ease-out;
    box-shadow: $kb-shadow-none;

    &:hover:not(:disabled) {
      background: var(--b3-theme-background-light);
      border-color: var(--b3-theme-primary);
      box-shadow: $kb-shadow-card;
      transform: translateY(-1px);
    }

    &:active:not(:disabled) {
      transform: translateY(0) scale(0.97);
    }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  .messages {
    display: flex;
    flex-direction: column;
    gap: $kb-space-lg;
    padding: $kb-space-sm 10px $kb-space-sm 0;
    position: relative;
  }

  .chat-message-list.style-minimal,
  .chat-message-list.style-prose,
  .chat-message-list.style-card {
    .chat-scroll-viewport {
      padding: $kb-space-2xl $kb-space-lg 18px;
    }

    .messages {
      margin: 0 auto;
      padding: 8px 0 16px;
      gap: 18px;
    }

    .empty-state {
      height: auto;
      min-height: 0;
      justify-content: flex-start;
      padding: 12vh 0 32px;
    }

    .empty-icon {
      font-size: 28px;
      margin-bottom: $kb-space-md;
      opacity: 0.5;
    }

    .empty-title {
      font-size: 32px;
      font-weight: 500;
      line-height: 1.25;
    }

    .empty-desc {
      font-size: 15px;
      font-weight: 400;
      opacity: 0.75;
    }

    .suggested-questions {
      margin-top: 40px;
    }
  }

  .chat-message-list.style-minimal {
    .chat-scroll-viewport {
      background: var(--b3-theme-background, #fff);
    }

    .messages {
      width: min(100%, 760px);
    }

    .empty-state {
      width: min(100%, 760px);
      margin: 0 auto;
      align-items: center;
      text-align: center;
    }

    .empty-title {
      letter-spacing: -0.02em;
    }
  }

  .chat-message-list.style-prose {
    .chat-scroll-viewport {
      background: var(--b3-theme-background, #fff);
    }

    .messages {
      width: min(100%, 780px);
    }

    .empty-state {
      width: min(100%, 720px);
      margin: 0 auto;
      align-items: center;
      text-align: center;
      padding-top: 14vh;
    }

    .empty-title {
      font-size: 38px;
      font-weight: 400;
      color: var(--b3-theme-on-surface, #1f2329);
    }

    .empty-desc {
      font-size: 16px;
      opacity: 0.65;
    }
  }

  .chat-message-list.style-card {
    .chat-scroll-viewport {
      background: var(--b3-theme-background, #fff);
    }

    .messages {
      width: min(100%, 760px);
    }

    .empty-state {
      width: min(100%, 600px);
      margin: 0 auto;
      align-items: center;
      text-align: center;
      padding-top: 12vh;
    }

    .empty-title {
      font-size: 28px;
      font-weight: 500;
      color: var(--b3-theme-on-surface, #1f2329);
    }

    .empty-desc {
      opacity: 0.8;
    }
  }

  .message-anchor {
    transition: box-shadow $kb-dur-normal $kb-ease-out;
    border-radius: $kb-radius-lg;

    &.is-highlighted {
      box-shadow: 0 0 0 1px color-mix(in srgb, var(--b3-theme-primary, Highlight) 46%, transparent);
    }
  }

  .conversation-jump-rail {
    position: absolute;
    right: 4px;
    top: 50%;
    transform: translateY(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    z-index: 5;
    width: 24px;
  }

  .jump-item {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 20px;
    padding: 0;
    background: transparent;
    border: 0;
    cursor: pointer;
    border-radius: $kb-radius-md;

    &:hover,
    &:focus-visible {
      background: var(--b3-list-hover, var(--b3-theme-surface, Canvas));
    }

    &:focus-visible {
      outline: 2px solid var(--b3-theme-primary, Highlight);
      outline-offset: -2px;
    }

    &.active .jump-dot,
    &:hover .jump-dot {
      background: var(--b3-theme-primary, Highlight);
    }
  }

  .jump-dot {
    display: block;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--b3-theme-on-background, CanvasText) 52%, transparent);
  }

  @media (max-width: 480px) {
    .conversation-jump-rail {
      display: none;
    }
  }
</style>
