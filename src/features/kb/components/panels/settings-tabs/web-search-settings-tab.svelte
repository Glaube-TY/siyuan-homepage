<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  const translate = useI18n().t;
  import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
  import type { KbSettings } from "../../../types/settings";
  import type { WebSearchResult } from "../../../services/agent-workbench/tools/web-search/web-search-provider";
  import { executeWebSearch } from "../../../services/agent-workbench/tools/web-search/web-search-router";
  import { cleanHtmlToMarkdown } from "../../../services/agent-workbench/tools/web-search/impl/html-to-markdown";
  import { requestViaSiyuanProxy } from "../../../services/agent-workbench/tools/web-search/impl/siyuan-proxy-request";
  import { buildReadProxyUrl } from "../../../services/agent-workbench/tools/web-search/impl/proxy-url-utils";
  import { resolveSelectedChatConfig } from "../../../services/settings/chat-provider-config";
  import { getLastSecretDiagnostics, markWebSearchApiKeyCleared } from "../../../services/settings/kb-settings-service";

  export let settings: KbSettings;
  export let onSettingsChange: (() => void) | undefined = undefined;

  // ── Local editable copy of webSearch settings ──
  $: ws = settings.webSearch;

  // ── Decrypt failure state ──
  $: webSearchDecryptFailed = getLastSecretDiagnostics().failedLocations.includes("webSearchApiKey");

  let testSearchQuery = "";
  let testSearchLoading = false;
  let testSearchResult = "";
  let testSearchError = "";
  let testSearchFreshness: "realtime" | "day" | "week" | "month" | "year" | "any" = "any";
  let testSearchTopic: "general" | "news" | "software" | "academic" | "finance" = "general";
  let showAnySearchApiKey = false;
  let showTavilyApiKey = false;
  let webSearchClearRequested = false;

  function notifySettingsChanged(): void {
    onSettingsChange?.();
  }

  function handleClearWebSearchApiKey() {
    markWebSearchApiKeyCleared();
    ws.apiKey = "";
    webSearchClearRequested = true;
    notifySettingsChanged();
  }

  let testReadUrl = "";
  let testReadLoading = false;
  let testReadResult = "";
  let testReadError = "";

  // ── Provider options ──
  const providerOptions = [
    { value: "anysearch", label: translate("ai.search.anysearchRecommended") },
    { value: "custom_json", label: translate("ai.search.customEndpoint") },
    { value: "tavily", label: "Tavily" },
  ] as const;

  // ── Test: search ──
  async function runTestSearch(nativeFirst: boolean) {
    if (!testSearchQuery.trim()) return;
    testSearchLoading = true;
    testSearchResult = "";
    testSearchError = "";
    try {
      const response = await executeWebSearch({
        settings: nativeFirst ? ws : { ...ws, nativeSearchEnabled: false },
        options: {
          query: testSearchQuery.trim(),
          maxResults: ws.maxResults,
          timeoutMs: ws.timeoutMs,
          freshness: testSearchFreshness,
          topic: testSearchTopic,
        },
        activeModel: (() => {
          const selected = resolveSelectedChatConfig(
            settings.chatProviders,
            settings.selectedChatProviderId,
            settings.selectedChatModelId,
          );
          return selected.provider && selected.model
            ? { provider: selected.provider, model: selected.model }
            : undefined;
        })(),
      });
      const lines = [
        translate("ai.settings.route", { value: String(response.route), detail: String(response.provider) }),
        translate("ai.settings.timeRangeTopic", { value: String(response.freshness), detail: String(response.topic) }),
        translate("ai.settings.searchTime", { value: String(response.searchedAt) }),
        ...(response.originalQuery && response.executedQuery && response.originalQuery !== response.executedQuery
          ? [translate("ai.settings.originalQuery", { value: String(response.originalQuery) }), translate("ai.settings.effectiveQuery", { value: String(response.executedQuery) })]
          : []),
        translate("ai.settings.warning", { value: String(response.warnings.length > 0 ? response.warnings.join(", ") : "无") }),
        `fallbackReason: ${response.fallbackReason ?? translate("widget.tasks.none")}`,
        "",
        ...(response.results.length > 0
          ? response.results.map((r: WebSearchResult, i: number) => [
              `${i + 1}. ${r.title}`,
              `   URL: ${r.url}`,
              translate("ai.settings.summary", { value: String(r.snippet ?? "(无)") }),
              ...(r.publishedAt ? [translate("ai.settings.published", { value: String(r.publishedAt) })] : []),
              ...(r.score !== undefined ? [`   score: ${r.score}`] : []),
            ].join("\n"))
          : [translate("ai.settings.noUsableSourcesFound")]),
      ];
      testSearchResult = lines.join("\n");
    } catch (e: unknown) {
      testSearchError = e instanceof Error ? e.message : String(e);
    } finally {
      testSearchLoading = false;
    }
  }

  function handleTestSearch() {
    return runTestSearch(true);
  }

  function handleTestFallbackSearch() {
    return runTestSearch(false);
  }

  // ── Test: read page ──
  async function handleTestRead() {
    if (!testReadUrl.trim()) return;
    testReadLoading = true;
    testReadResult = "";
    testReadError = "";
    try {
      let html: string;
      if (ws.readProxyEndpoint) {
        const proxyUrl = buildReadProxyUrl(ws.readProxyEndpoint, testReadUrl.trim());
        const resp = await requestViaSiyuanProxy(proxyUrl, { method: "GET", headers: [], contentType: "text/html", timeout: ws.timeoutMs });
        html = typeof resp === "string" ? resp : JSON.stringify(resp);
      } else {
        const resp = await requestViaSiyuanProxy(testReadUrl.trim(), { method: "GET", headers: [], contentType: "text/html", timeout: ws.timeoutMs });
        html = typeof resp === "string" ? resp : JSON.stringify(resp);
      }
      const converted = cleanHtmlToMarkdown(html, testReadUrl.trim(), ws.readPageMaxChars);
      testReadResult = [
        translate("ai.settings.title", { value: String(converted.title ?? "(无)") }),
        translate("ai.settings.markdownLengthCharacters", { value: String(converted.markdownChars) }),
        translate("ai.settings.truncated", { value: String(converted.truncated ? "是" : "否") }),
        translate("ai.settings.linkCount", { value: String(converted.links.length) }),
        "",
        translate("ai.settings.first2000Characters"),
        converted.markdown.slice(0, 2000),
      ].join("\n");
    } catch (e: unknown) {
      testReadError = e instanceof Error ? e.message : String(e);
    } finally {
      testReadLoading = false;
    }
  }

</script>

<div class="web-search-settings-tab" on:input={notifySettingsChanged} on:change={notifySettingsChanged}>
  <!-- 基础配置 -->
  <section class="settings-group">
    <h3 class="group-title">{translate("widget.viz.generalSettings")}</h3>

    <div class="setting-row">
      <div class="setting-copy">
        <div class="setting-title">{translate("ai.search.enableWebSearch")}</div>
        <div class="setting-desc">{translate("ai.search.allowsAiKnowledgeBaseRobotAssistantAndAgentsWithThe")}</div>
      </div>
      <div class="setting-control setting-control--switch">
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={ws.enabled} />
      </div>
    </div>

    <div class="setting-row">
      <div class="setting-copy">
        <div class="setting-title">{translate("ai.search.preferNativeProviderSearch")}</div>
        <div class="setting-desc">{translate("ai.search.usesNativeSearchOnSupportedOfficialModelsAndEndpointsOpenrouter")}</div>
      </div>
      <div class="setting-control setting-control--switch">
        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={ws.nativeSearchEnabled} />
      </div>
    </div>

    <div class="setting-row">
      <div class="setting-copy">
        <div class="setting-title">{translate("ai.search.fallbackSearchProvider")}</div>
        <div class="setting-desc">{translate("ai.search.usedWhenTheSelectedModelLacksNativeSearchOrIts")}</div>
      </div>
      <div class="setting-control">
        <select class="b3-select fn__block" bind:value={ws.provider}>
          {#each providerOptions as opt}
            <option value={opt.value}>{opt.label}</option>
          {/each}
        </select>
      </div>
    </div>
  </section>

  <!-- Provider 配置 -->
  <section class="settings-group">
    <h3 class="group-title">{translate("ai.search.providerSettings")}</h3>

    {#if ws.provider === "anysearch"}
      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-title">{translate("ai.search.apiKeyOptional")}</div>
          <div class="setting-desc">{translate("ai.search.usesBearerAuthenticationLeaveBlankForAnonymousSearches")}</div>
        </div>
        <div class="setting-control">
          <div class="api-key-field">
            <input
              type={showAnySearchApiKey ? "text" : "password"}
              class="b3-text-field fn__block api-key-input"
              bind:value={ws.apiKey}
              placeholder={translate("ai.search.leaveBlankForAnonymousSearch")}
            />
            <button
              type="button"
              class="api-key-visibility-button"
              title={showAnySearchApiKey ? translate("ai.providers.hideApiKey") : translate("ai.providers.showApiKey")}
              aria-label={showAnySearchApiKey ? translate("ai.providers.hideApiKey") : translate("ai.providers.showApiKey")}
              on:click={() => (showAnySearchApiKey = !showAnySearchApiKey)}
            >
              <SiyuanIcon name={showAnySearchApiKey ? "iconEye" : "iconEyeoff"} size={16} />
            </button>
          </div>
          <div class="secret-storage-hint">{translate("ai.search.theWebSearchApiKeyIsEncryptedOnThisDevice")}</div>
          {#if webSearchDecryptFailed}
            <span class="input-hint decrypt-warning">{translate("ai.search.couldNotDecryptTheSavedKeyReEnterItThe")}</span>
            <button
              type="button"
              class="clear-secret-btn"
              title={translate("ai.search.clearSavedKeyOnAutosave")}
              on:click={handleClearWebSearchApiKey}
            >
              <SiyuanIcon name="iconTrashcan" size={12} />
              <span>{translate("ai.providers.clearSavedKey")}</span>
            </button>
          {/if}
          {#if webSearchClearRequested}
            <span class="input-hint clear-success">{translate("ai.search.theKeyWillBeClearedOnAutosave")}</span>
          {/if}
          <a href="https://anysearch.com" target="_blank" rel="noopener noreferrer" class="link">{translate("ai.search.openAnysearchAndRequestAnApiKey")}</a>
        </div>
      </div>
      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-title">{translate("ai.search.searchRegion")}</div>
        </div>
        <div class="setting-control">
          <select class="b3-select fn__block" bind:value={ws.anySearchZone}>
            <option value="auto">{translate("ai.search.autoRecommended")}</option>
            <option value="cn">cn</option>
            <option value="intl">intl</option>
          </select>
        </div>
      </div>
      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-title">{translate("ai.search.searchLanguageOptional")}</div>
          <div class="setting-desc">{translate("ai.search.leaveBlankToLetTheSearchServiceDecide")}</div>
        </div>
        <div class="setting-control">
          <input type="text" class="b3-text-field fn__block" bind:value={ws.anySearchLanguage} placeholder={translate("ai.search.autoIfBlankEGZhCnEnOrJa")} />
        </div>
      </div>
    {:else if ws.provider === "custom_json"}
      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-title">{translate("ai.search.searchEndpoint")}</div>
          <div class="setting-desc">{translate("ai.search.theCustomEndpointMustReturnTheStandardResponseFormat")}</div>
        </div>
        <div class="setting-control">
          <input type="text" class="b3-text-field fn__block" bind:value={ws.searchEndpoint} placeholder="https://your-proxy.com/search" />
        </div>
      </div>
    {:else if ws.provider === "tavily"}
      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-title">API Key</div>
          <div class="setting-desc">{translate("ai.search.required")}</div>
        </div>
        <div class="setting-control">
          <div class="api-key-field">
            <input
              type={showTavilyApiKey ? "text" : "password"}
              class="b3-text-field fn__block api-key-input"
              bind:value={ws.apiKey}
              placeholder={translate("ai.search.required")}
            />
            <button
              type="button"
              class="api-key-visibility-button"
              title={showTavilyApiKey ? translate("ai.providers.hideApiKey") : translate("ai.providers.showApiKey")}
              aria-label={showTavilyApiKey ? translate("ai.providers.hideApiKey") : translate("ai.providers.showApiKey")}
              on:click={() => (showTavilyApiKey = !showTavilyApiKey)}
            >
              <SiyuanIcon name={showTavilyApiKey ? "iconEye" : "iconEyeoff"} size={16} />
            </button>
          </div>
          <div class="secret-storage-hint">{translate("ai.search.theWebSearchApiKeyIsEncryptedOnThisDevice")}</div>
          {#if webSearchDecryptFailed}
            <span class="input-hint decrypt-warning">{translate("ai.search.couldNotDecryptTheSavedKeyReEnterItThe")}</span>
            <button
              type="button"
              class="clear-secret-btn"
              title={translate("ai.search.clearSavedKeyOnAutosave")}
              on:click={handleClearWebSearchApiKey}
            >
              <SiyuanIcon name="iconTrashcan" size={12} />
              <span>{translate("ai.providers.clearSavedKey")}</span>
            </button>
          {/if}
          {#if webSearchClearRequested}
            <span class="input-hint clear-success">{translate("ai.search.theKeyWillBeClearedOnAutosave")}</span>
          {/if}
          <a href="https://tavily.com" target="_blank" rel="noopener noreferrer" class="link">{translate("ai.search.getATavilyApiKey")}</a>
        </div>
      </div>
    {/if}
  </section>

  <!-- 网页读取配置 -->
  <section class="settings-group">
    <h3 class="group-title">{translate("ai.search.webPageReading")}</h3>

    <div class="setting-row">
      <div class="setting-copy">
        <div class="setting-title">{translate("ai.search.pageReadingProxy")}</div>
        <div class="setting-desc">{translate("ai.search.optionalProxyLeaveBlankToFetchPagesDirectly")}</div>
      </div>
      <div class="setting-control">
        <input type="text" class="b3-text-field fn__block" bind:value={ws.readProxyEndpoint} placeholder="https://your-read-proxy.com?url=" />
      </div>
    </div>

    <div class="setting-row">
      <div class="setting-copy">
        <div class="setting-title">{translate("ai.search.maxSearchResults")}</div>
        <div class="setting-desc">{translate("ai.search.resultsPerSearch110")}</div>
      </div>
      <div class="setting-control">
        <input type="number" class="b3-text-field fn__block" bind:value={ws.maxResults} min="1" max="10" />
      </div>
    </div>

    <div class="setting-row">
      <div class="setting-copy">
        <div class="setting-title">{translate("ai.search.maxPageCharacters")}</div>
        <div class="setting-desc">{translate("ai.search.maxCharactersToRead200030000")}</div>
      </div>
      <div class="setting-control">
        <input type="number" class="b3-text-field fn__block" bind:value={ws.readPageMaxChars} min="2000" max="30000" step="1000" />
      </div>
    </div>

    <div class="setting-row">
      <div class="setting-copy">
        <div class="setting-title">{translate("ai.search.timeout")}</div>
        <div class="setting-desc">{translate("ai.search.searchAndReadingTimeoutInMilliseconds500060000")}</div>
      </div>
      <div class="setting-control">
        <input type="number" class="b3-text-field fn__block" bind:value={ws.timeoutMs} min="5000" max="60000" step="1000" />
      </div>
    </div>
  </section>

  <!-- 测试搜索 -->
  <section class="settings-group">
    <h3 class="group-title">{translate("ai.search.testSearch")}</h3>
    <div class="setting-row">
      <div class="setting-copy">
        <div class="setting-title">{translate("ai.search.query")}</div>
      </div>
      <div class="setting-control">
        <input type="text" class="b3-text-field fn__block" bind:value={testSearchQuery} placeholder={translate("ai.search.enterASearchTerm")} />
        <div class="test-search-buttons">
          <button class="b3-button b3-button--outline" on:click={handleTestSearch} disabled={testSearchLoading}>
            {testSearchLoading ? translate("workspaces.favorites.searching") : translate("ai.search.testAutomaticRouting")}
          </button>
          <button class="b3-button b3-button--outline" on:click={handleTestFallbackSearch} disabled={testSearchLoading}>
            {testSearchLoading ? translate("workspaces.favorites.searching") : translate("ai.search.testFallbackOnly")}
          </button>
        </div>
      </div>
    </div>
    <div class="setting-row">
      <div class="setting-copy">
        <div class="setting-title">{translate("ai.search.timeRangeAndTopic")}</div>
        <div class="setting-desc">{translate("ai.search.usesTheSameWebSearchRoutingAsAgentWithoutA")}</div>
      </div>
      <div class="setting-control setting-control--test-options">
        <select class="b3-select fn__block" bind:value={testSearchFreshness}>
          <option value="any">{translate("ai.search.anyTime")}</option>
          <option value="realtime">{translate("widget.weather.current")}</option>
          <option value="day">{translate("ai.search.pastDay")}</option>
          <option value="week">{translate("ai.search.pastWeek")}</option>
          <option value="month">{translate("ai.search.pastMonth")}</option>
          <option value="year">{translate("ai.search.pastYear")}</option>
        </select>
        <select class="b3-select fn__block" bind:value={testSearchTopic}>
          <option value="general">{translate("ai.search.general")}</option>
          <option value="news">{translate("ai.search.news")}</option>
          <option value="software">{translate("ai.search.software")}</option>
          <option value="academic">{translate("ai.search.academic")}</option>
          <option value="finance">{translate("ai.search.finance")}</option>
        </select>
      </div>
    </div>
    {#if testSearchResult}
      <div class="test-card">
        <pre class="test-result">{testSearchResult}</pre>
      </div>
    {/if}
    {#if testSearchError}
      <p class="test-error">{translate("ai.search.error")} {testSearchError}</p>
    {/if}
  </section>

  <!-- 测试网页读取 -->
  <section class="settings-group">
    <h3 class="group-title">{translate("ai.search.testPageReading")}</h3>
    <div class="setting-row">
      <div class="setting-copy">
        <div class="setting-title">{translate("ai.search.pageUrl")}</div>
      </div>
      <div class="setting-control">
        <input type="text" class="b3-text-field fn__block" bind:value={testReadUrl} placeholder={translate("ai.search.enterAPageUrl")} />
        <button class="b3-button b3-button--outline" on:click={handleTestRead} disabled={testReadLoading}>
          {testReadLoading ? translate("ai.search.reading") : translate("ai.search.testReading")}
        </button>
      </div>
    </div>
    {#if testReadResult}
      <div class="test-card">
        <pre class="test-result">{testReadResult}</pre>
      </div>
    {/if}
    {#if testReadError}
      <p class="test-error">{translate("ai.search.error")} {testReadError}</p>
    {/if}
  </section>
</div>

<style lang="scss">
  @use '../_kb-tokens' as *;

  .web-search-settings-tab {
    width: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: $kb-space-3xl;
  }

  .settings-group {
    display: flex;
    flex-direction: column;
    gap: $kb-space-sm;
  }

  .group-title {
    margin: 0 0 $kb-space-sm 0;
    font-size: $kb-fs-lg;
    font-weight: 600;
    color: var(--b3-theme-on-surface);
    padding-bottom: $kb-space-sm;
    border-bottom: 1px solid var(--b3-border-color);
  }

  .setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 16px 0;
    border-bottom: 1px solid var(--b3-border-color);

    &:last-child {
      border-bottom: none;
    }
  }

  .setting-copy {
    min-width: 0;
    flex: 1;
  }

  .setting-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--b3-theme-primary);
    line-height: 1.5;
  }

  .setting-desc {
    margin-top: 4px;
    font-size: 13px;
    color: var(--b3-theme-on-surface-light);
    line-height: 1.5;
  }

  .setting-control {
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex-shrink: 0;
    width: 420px;
    align-items: stretch;

    input[type="text"],
    input[type="number"],
    input[type="password"],
    select {
      width: 100%;
      box-sizing: border-box;
    }

    .link {
      font-size: 12px;
      color: var(--b3-theme-primary);
      text-decoration: none;

      &:hover {
        text-decoration: underline;
      }
    }

    select.b3-select {
      box-sizing: border-box;
      min-width: 0;
      min-height: 38px;
      margin: 0;
      padding: 0.55rem 2.5rem 0.55rem 0.75rem;
      color: var(--b3-theme-on-surface) !important;
      background-color: var(--b3-theme-background);
      font-size: 13px;
      line-height: 1.25;
      text-indent: 0;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    select.b3-select option {
      color: var(--b3-theme-on-background, var(--b3-theme-on-surface));
      background-color: var(--b3-theme-background);
    }
  }

  .setting-control--switch {
    width: 420px;
    flex-direction: row;
    align-items: center;
    justify-content: flex-end;
  }

  .api-key-field {
    position: relative;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }

  .api-key-input {
    padding-right: 40px;
    box-sizing: border-box;
  }

  .api-key-visibility-button {
    position: absolute;
    top: 50%;
    right: 6px;
    transform: translateY(-50%);
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;

    &:hover {
      background: var(--b3-list-hover);
      color: var(--b3-theme-primary);
    }

    &:focus-visible {
      outline: 2px solid var(--b3-theme-primary);
      outline-offset: 1px;
    }
  }

  .secret-storage-hint {
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
    line-height: 1.4;
  }

  .decrypt-warning {
    color: var(--b3-card-warning-color, #e6a817);
    font-weight: 500;
    font-size: 12px;
  }

  .clear-success {
    color: var(--b3-theme-success, #4caf50);
    font-weight: 500;
    font-size: 12px;
  }

  .clear-secret-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border: 1px solid var(--b3-border-color);
    border-radius: 4px;
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    font-size: 12px;
    cursor: pointer;
    transition: all 0.15s ease;

    &:hover {
      color: var(--b3-theme-error, #f44336);
      border-color: var(--b3-theme-error, #f44336);
    }

    &:focus-visible {
      outline: 2px solid var(--b3-theme-primary);
      outline-offset: 1px;
    }
  }

  .test-card {
    margin-top: 8px;
    border: 1px solid var(--b3-border-color);
    border-radius: 6px;
    padding: 12px;
    background: var(--b3-theme-surface);
  }

  .test-search-buttons {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .test-result {
    max-height: 420px;
    white-space: pre-wrap;
    overflow: auto;
    font-size: 13px;
    margin: 0;
    box-sizing: border-box;
    padding: 12px;
    background: var(--b3-theme-background);
    border: 1px solid var(--b3-border-color);
    border-radius: 4px;
  }

  .test-error {
    color: var(--b3-theme-error, #f44336);
    font-size: 13px;
    margin: 4px 0 0 0;
  }
</style>
