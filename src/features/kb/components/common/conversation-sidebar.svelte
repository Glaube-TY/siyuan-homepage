<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  const translate = useI18n().t;
  import { createEventDispatcher } from "svelte";
  import { showMessage } from "siyuan";
  import type { KbConversationSession } from "../../types/chat";
  import { isCurrentConversationRecord } from "../../types/conversation-record";
  import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
  import { inputDialogSync, confirmDialogBoolean, safeConfirmContent } from "@/libs/dialog";
  import {
    searchConversations,
    splitHighlightSegments,
    type ConversationSearchResult,
  } from "./conversation-search";

  // Props
  export let conversations: KbConversationSession[] = [];
  export let activeConversationId: string = "";
  export let open: boolean = true;
  export let mobile = false;
  // 禁用状态（回答生成中）
  export let disabled: boolean = false;
  // 展示模式：sidebar=内嵌侧栏（260px + 自带标题/关闭按钮）；dialog=弹窗内铺满（标题/关闭按钮由 svelteDialog 提供）
  export let presentation: "sidebar" | "dialog" = "sidebar";

  const dispatch = createEventDispatcher<{
    create: void;
    switch: string;
    rename: { id: string; title: string };
    delete: string;
    close: void;
  }>();

  // 搜索状态（纯内存、只读，不持久化）
  let searchQuery = "";

  /** 列表项统一结构：非搜索时直接展示全部会话，搜索时展示结果 */
  type SidebarListItem = {
    conversation: KbConversationSession;
    matchSource: ConversationSearchResult["matchSource"];
    matchSnippet?: string;
    matchedUserMessageId?: string;
  };

  $: isSearching = searchQuery.trim().length > 0;
  // 只在 conversations 或 searchQuery 变化时重新计算结果
  $: searchResults = searchConversations(conversations, searchQuery);
  $: displayItems = buildDisplayItems(isSearching, searchResults, conversations)
    .sort((a, b) => b.conversation.updatedAt - a.conversation.updatedAt);

  /** 列表项统一结构：非搜索时直接展示全部会话，搜索时展示结果 */
  function buildDisplayItems(
    searching: boolean,
    results: ConversationSearchResult[],
    all: KbConversationSession[],
  ): SidebarListItem[] {
    return searching
      ? results
      : all.map((conversation) => ({ conversation, matchSource: "title" as const }));
  }

  // 处理搜索框键盘事件（Escape 清空）
  function handleSearchKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      searchQuery = "";
    }
  }

  // 清除搜索
  function clearSearch() {
    searchQuery = "";
  }

  // 格式化时间显示
  function formatTime(timestamp: number): string {
    const date = new Date(timestamp);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();

    if (isToday) {
      return date.toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
      });
    }

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) {
      return translate("workspaces.money.yesterday");
    }

    return date.toLocaleDateString("zh-CN", {
      month: "short",
      day: "numeric",
    });
  }

  // 处理新建会话
  function handleCreate() {
    if (disabled) return;
    dispatch("create");
  }

  // 处理切换会话
  // 始终派发事件（含点击当前 active 会话），由调用方决定行为：
  // - tab/mobile：kbSessionStore.switchConversation 对相同 id 是空操作，行为不变；
  // - Dock 弹窗：点击当前会话时直接关闭弹窗返回聊天。
  function handleSwitch(id: string) {
    if (disabled) return;
    dispatch("switch", id);
  }

  // 处理重命名
  async function handleRename(id: string, currentTitle: string): Promise<void> {
    if (disabled) return;
    if (!isCurrentConversationRecord(conversations.find((conversation) => conversation.id === id))) return;

    const newTitle = await inputDialogSync({
      title: translate("ai.chat.renameConversation"),
      placeholder: translate("ai.chat.enterANewName"),
      defaultText: currentTitle,
      width: "420px",
      height: "220px",
    });

    const nextTitle = newTitle?.trim();
    if (!nextTitle || nextTitle === currentTitle) return;

    dispatch("rename", { id, title: nextTitle });
  }

  // 处理删除
  async function handleDelete(id: string, title: string): Promise<void> {
    if (disabled) return;
    // 至少保留一个会话，由 store 保证，这里只做确认
    if (conversations.length <= 1) {
      showMessage(translate("ai.chat.keepAtLeastOneConversation"), 3000);
      return;
    }

    const confirmed = await confirmDialogBoolean({
      title: translate("ai.chat.deleteConversation"),
      content: safeConfirmContent(translate("ai.chat.deleteConversationQuestion", { title })),
      width: "420px",
    });

    if (confirmed) {
      dispatch("delete", id);
    }
  }

  // 处理关闭侧边栏
  function handleClose() {
    dispatch("close");
  }
</script>

{#if open}
  <aside class="conversation-sidebar" class:dialog-presentation={presentation === "dialog"} class:disabled class:mobile>
    <!-- 头部（dialog 模式下由 svelteDialog 提供标题与关闭按钮，不重复渲染） -->
    {#if presentation !== "dialog"}
      <div class="sidebar-header">
        <h3 class="sidebar-title">{translate("ai.chat.conversationHistory")}</h3>
        <button type="button" class="close-btn" on:click={handleClose} title={translate("common.close")} aria-label={translate("ai.chat.closeConversationHistory")}>
          <span class="close-icon"><SiyuanIcon name="iconClose" size={14} /></span>
        </button>
      </div>
    {/if}

    <!-- 新建会话按钮 + 搜索 -->
    <div class="sidebar-actions">
      <button
        type="button"
        class="new-conversation-btn"
        on:click={handleCreate}
        disabled={disabled}
        title={disabled ? translate("ai.chat.waitForTheCurrentAnswerBeforeSwitchingConversations") : translate("ai.chat.newConversation")}
      >
        <span class="btn-icon"><SiyuanIcon name="iconAdd" size={14} /></span>
        <span>{translate("ai.chat.newConversation")}</span>
      </button>

      <!-- 历史会话搜索框（回答生成中也可操作，只读搜索） -->
      <div class="search-box">
        <span class="search-icon"><SiyuanIcon name="iconSearch" size={14} /></span>
        <input
          type="text"
          class="search-input"
          placeholder={translate("ai.chat.searchConversations")}
          bind:value={searchQuery}
          on:keydown={handleSearchKeydown}
        />
        {#if isSearching}
          <button
            type="button"
            class="search-clear-btn"
            on:click={clearSearch}
            title={translate("ai.chat.clearSearch")}
            aria-label={translate("ai.chat.clearSearch")}
          >
            <SiyuanIcon name="iconClose" size={12} />
          </button>
        {/if}
      </div>
      {#if isSearching}
        <div class="search-result-count">{searchResults.length} {translate("ai.chat.results")}</div>
      {/if}
    </div>

    <!-- 会话列表 -->
    <div class="conversation-list">
      {#if conversations.length === 0}
        <div class="empty-state">{translate("ai.chat.noConversationsYet")}</div>
      {:else if isSearching && searchResults.length === 0}
        <div class="empty-state">{translate("ai.chat.noMatchingConversations")}</div>
        <div class="empty-hint">{translate("ai.chat.tryAnotherSearchTerm")}</div>
      {:else}
        {#each displayItems as item (item.conversation.id)}
          <div
            class="conversation-item"
            class:active={item.conversation.id === activeConversationId}
            class:disabled
            on:click={() => handleSwitch(item.conversation.id)}
            role="button"
            tabindex={disabled ? -1 : 0}
            aria-disabled={disabled}
            title={disabled ? translate("ai.chat.waitForTheCurrentAnswerBeforeSwitchingConversations") : item.conversation.title}
            on:keydown={(e) => {
              if (disabled) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleSwitch(item.conversation.id);
              }
            }}
          >
            <div class="conversation-info">
              <div class="conversation-title">
                {#if isSearching}
                  {#each splitHighlightSegments(item.conversation.title, searchQuery) as seg}
                    {#if seg.highlighted}
                      <mark class="search-highlight">{seg.text}</mark>
                    {:else}
                      {seg.text}
                    {/if}
                  {/each}
                {:else}
                  {item.conversation.title}
                {/if}
                {#if item.conversation.kind === "legacy"}<span class="legacy-badge">{translate("ai.chat.legacyArchive")}</span>{/if}
              </div>
              {#if isSearching && item.matchSource === "user_message" && item.matchSnippet}
                <div class="conversation-snippet">
                  {#each splitHighlightSegments(item.matchSnippet, searchQuery) as seg}
                    {#if seg.highlighted}
                      <mark class="search-highlight">{seg.text}</mark>
                    {:else}
                      {seg.text}
                    {/if}
                  {/each}
                </div>
              {/if}
              <div class="conversation-meta">
                <span class="message-count">{item.conversation.messages.length} {translate("ai.chat.messages")}</span>
                <span class="update-time">{formatTime(item.conversation.updatedAt)}</span>
              </div>
            </div>
            <div class="conversation-actions">
              <button
                type="button"
                class="action-btn rename-btn"
                aria-label={translate("ai.chat.renameConversation")}
                on:click|stopPropagation={() => handleRename(item.conversation.id, item.conversation.title)}
                title={disabled ? translate("ai.chat.waitForTheCurrentAnswerBeforeSwitchingConversations") : translate("widget.media.rename")}
                disabled={disabled || !isCurrentConversationRecord(item.conversation)}
              >
                <SiyuanIcon name="iconEdit" size={mobile ? 15 : 12} />
              </button>
              <button
                type="button"
                class="action-btn delete-btn"
                aria-label={translate("ai.chat.deleteConversation")}
                on:click|stopPropagation={() => handleDelete(item.conversation.id, item.conversation.title)}
                title={disabled ? translate("ai.chat.waitForTheCurrentAnswerBeforeSwitchingConversations") : translate("common.delete")}
                disabled={disabled || conversations.length <= 1}
              >
                <SiyuanIcon name="iconTrashcan" size={mobile ? 15 : 12} />
              </button>
            </div>
          </div>
        {/each}
      {/if}
    </div>
  </aside>
{/if}

<style lang="scss">
  @use '../panels/_kb-tokens' as *;

  .conversation-sidebar {
    width: 260px;
    min-width: 260px;
    height: 100%;
    background: var(--b3-theme-background);
    border-right: 1px solid var(--b3-theme-surface-lighter);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  // dialog 模式：铺满弹窗内容区，去掉固定 260px 与左侧 border
  .conversation-sidebar.dialog-presentation {
    width: 100%;
    min-width: 0;
    border-right: none;
  }

  .conversation-sidebar.disabled {
    opacity: 0.8;
  }

  .sidebar-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: $kb-space-md $kb-space-lg;
    border-bottom: 1px solid var(--b3-theme-surface-lighter);
  }

  .sidebar-title {
    margin: 0;
    font-size: $kb-fs-lg;
    font-weight: 600;
    color: var(--b3-theme-on-background);
  }

  .close-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--b3-theme-on-surface);
    cursor: pointer;
    border-radius: $kb-radius-md;
    transition:
      background $kb-dur-normal $kb-ease-out,
      color $kb-dur-fast $kb-ease-out;

    &:hover {
      background: var(--b3-theme-surface-lighter);
      color: var(--b3-theme-on-surface);
    }
  }

  .close-icon {
    font-size: $kb-fs-lg;
  }

  .sidebar-actions {
    padding: $kb-space-md $kb-space-lg;
    border-bottom: 1px solid var(--b3-theme-surface-lighter);
  }

  .new-conversation-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: $kb-space-xs;
    width: 100%;
    padding: $kb-space-sm $kb-space-md;
    border: 1px solid var(--b3-theme-primary);
    border-radius: $kb-radius-md;
    background: var(--b3-theme-primary);
    color: white;
    font-size: $kb-fs-md;
    cursor: pointer;
    transition:
      opacity $kb-dur-normal $kb-ease-out,
      box-shadow $kb-dur-fast $kb-ease-out,
      transform $kb-dur-fast $kb-ease-out;
    box-shadow: $kb-shadow-none;

    &:hover:not(:disabled) {
      opacity: 0.9;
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

  .btn-icon {
    font-size: $kb-fs-lg;
    font-weight: 300;
  }

  // ---- 历史会话搜索 ----

  .search-box {
    display: flex;
    align-items: center;
    gap: $kb-space-xs;
    margin-top: $kb-space-md;
    padding: 0 $kb-space-sm;
    height: 32px;
    background: var(--b3-theme-surface);
    border: 1px solid var(--b3-theme-surface-lighter);
    border-radius: $kb-radius-md;
    transition:
      border-color $kb-dur-fast $kb-ease-out,
      box-shadow $kb-dur-fast $kb-ease-out;

    &:focus-within {
      border-color: var(--b3-theme-primary);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--b3-theme-primary) 15%, transparent);
    }
  }

  .search-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: var(--b3-theme-on-surface-light);
    font-size: $kb-fs-lg;
  }

  .search-input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: none;
    background: transparent;
    outline: none;
    font-size: $kb-fs-md;
    color: var(--b3-theme-on-background);

    &::placeholder {
      color: var(--b3-theme-on-surface-light);
    }
  }

  .search-clear-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    border-radius: $kb-radius-sm;
    transition:
      background $kb-dur-fast $kb-ease-out,
      color $kb-dur-fast $kb-ease-out;

    &:hover {
      background: var(--b3-theme-surface-lighter);
      color: var(--b3-theme-on-surface);
    }
  }

  .search-result-count {
    margin-top: $kb-space-xs;
    font-size: $kb-fs-xs;
    color: var(--b3-theme-on-surface-light);
  }

  .search-highlight {
    background: color-mix(in srgb, var(--b3-theme-primary) 22%, transparent);
    color: var(--b3-theme-primary);
    border-radius: 2px;
    padding: 0 1px;
  }

  .conversation-snippet {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin-top: $kb-space-xs;
    font-size: $kb-fs-xs;
    line-height: 1.5;
    color: var(--b3-theme-on-surface-light);
    word-break: break-all;
  }

  .empty-hint {
    padding: 0 $kb-space-lg $kb-space-lg;
    text-align: center;
    font-size: $kb-fs-xs;
    color: var(--b3-theme-on-surface-light);
  }

  .conversation-list {
    flex: 1;
    overflow-y: auto;
    padding: $kb-space-sm;

    &::-webkit-scrollbar {
      width: 4px;
    }
    &::-webkit-scrollbar-track {
      background: transparent;
    }
    &::-webkit-scrollbar-thumb {
      background: color-mix(in srgb, var(--b3-theme-on-surface) 15%, transparent);
      border-radius: 2px;
      &:hover {
        background: color-mix(in srgb, var(--b3-theme-on-surface) 25%, transparent);
      }
    }
  }

  .empty-state {
    padding: $kb-space-3xl $kb-space-lg;
    text-align: center;
    color: var(--b3-theme-on-surface-light);
    font-size: $kb-fs-md;
  }

  .conversation-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px $kb-space-md;
    margin-bottom: $kb-space-xs;
    border-radius: $kb-radius-md;
    cursor: pointer;
    transition:
      background $kb-dur-normal $kb-ease-out,
      box-shadow $kb-dur-fast $kb-ease-out;
    outline: none;
    box-shadow: $kb-shadow-none;

    &:hover {
      background: var(--b3-theme-surface);
    }

    &.active {
      background: color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
      border-left: 3px solid var(--b3-theme-primary);
      box-shadow: $kb-shadow-card;
    }

    &:focus-visible {
      box-shadow: 0 0 0 2px var(--b3-theme-primary-light, rgba(66, 133, 244, 0.3));
    }

    &.disabled {
      cursor: not-allowed;
      opacity: 0.6;
      &:hover {
        background: transparent;
      }
    }
  }

  .conversation-info {
    flex: 1;
    min-width: 0;
    margin-right: $kb-space-sm;
  }

  .conversation-title {
    font-size: $kb-fs-md;
    font-weight: 500;
    color: var(--b3-theme-on-background);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .conversation-item.active .conversation-title {
    color: var(--b3-theme-primary);
  }

  .conversation-meta {
    display: flex;
    align-items: center;
    gap: $kb-space-sm;
    margin-top: $kb-space-xs;
    font-size: $kb-fs-xs;
    color: var(--b3-theme-on-surface-light);
  }

  .conversation-actions {
    display: flex;
    align-items: center;
    gap: $kb-space-xs;
    opacity: 0;
    transition: opacity $kb-dur-normal $kb-ease-out;
  }

  .conversation-item:hover .conversation-actions {
    opacity: 1;
  }

  .action-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--b3-theme-on-surface);
    cursor: pointer;
    border-radius: $kb-radius-md;
    font-size: $kb-fs-sm;
    transition:
      background $kb-dur-normal $kb-ease-out,
      color $kb-dur-fast $kb-ease-out;

    &:hover {
      background: var(--b3-theme-surface-lighter);
    }

    &:active {
      transform: scale(0.92);
    }

    &:disabled {
      opacity: 0.3;
      cursor: not-allowed;
    }
  }

  .delete-btn:hover {
    color: #d32f2f;
  }

  .conversation-sidebar.mobile {
    min-width: 0;
    box-sizing: border-box;
    opacity: 1;
    padding-top: max(12px, var(--siyuan-homepage-mobile-safe-area-top, env(safe-area-inset-top)));

    .sidebar-header {
      padding-block: 4px;
    }

    .close-btn,
    .search-clear-btn,
    .action-btn {
      width: 44px;
      height: 44px;
    }

    .new-conversation-btn {
      min-height: 44px;
      color: var(--b3-theme-on-primary);
    }

    .search-box {
      height: 44px;
    }

    .search-input {
      font-size: 16px;
    }

    .conversation-list {
      min-height: 0;
      padding-bottom: max(12px, env(safe-area-inset-bottom));
    }

    .conversation-item {
      min-height: 52px;
      box-sizing: border-box;
      padding-block: 4px;
    }

    .conversation-actions {
      opacity: 1;
    }
  }
</style>
