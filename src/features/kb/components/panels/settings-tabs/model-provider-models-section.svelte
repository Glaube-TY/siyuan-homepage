<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  const translate = useI18n().t;
  import type { KbChatProviderConfig, KbChatModelConfig, ProviderNativeAgentCompatibility } from "../../../types/settings";
  import type { ModelConnectionTestResult, ProviderNativeAgentCompatibilityTestResult } from "../../../services/qa/model-connection-test";
  import {
    normalizeId,
    hasUsableChatModel,
    getChatModelKey,
  } from "../../../services/settings/chat-provider-config";
  import { resolveProviderProfile } from "../../../services/qa/provider-profile";

  export let provider: KbChatProviderConfig;
  export let refreshMessage: string = "";
  export let modelActionMessage: string = "";
  export let modelActionMessageType: "success" | "error" = "success";
  export let testingModelKey: string = "";
  export let testResults: Record<string, ModelConnectionTestResult> = {};

  export let canRefreshModels: (provider: KbChatProviderConfig) => boolean;
  export let getRefreshButtonTitle: (provider: KbChatProviderConfig) => string;
  export let onRefreshModels: (provider: KbChatProviderConfig) => void | Promise<void>;
  export let onAddModel: (providerId: string) => void;
  export let onUpdateModel: (providerId: string, modelIndex: number, patch: Partial<KbChatModelConfig>) => void;
  export let onRemoveModel: (providerId: string, modelIndex: number) => void;
  export let onSelectModel: (providerId: string, modelId: string) => void;
  export let onTestModel: (providerId: string, modelId: string) => void | Promise<void>;
  export let onTestNativeAgent: (providerId: string, modelId: string) => void | Promise<void>;
  export let isCurrentModel: (providerId: string, modelId: string) => boolean;
  export let canUseModel: (provider: KbChatProviderConfig, model: KbChatModelConfig) => boolean;
  export let getSelectModelTitle: (provider: KbChatProviderConfig, model: KbChatModelConfig) => string;
  export let getTestModelTitle: (provider: KbChatProviderConfig, model: KbChatModelConfig) => string;
  export let isTestingModel: (providerId: string, modelId: string) => boolean;
  export let isTestingNativeAgent: (providerId: string, modelId: string) => boolean;
  export let testingNativeAgentKey: string = "";
  export let getTestNativeAgentTitle: (provider: KbChatProviderConfig, model: KbChatModelConfig) => string;
  /** Agent 工具调用兼容性测试结果（直接 prop，确保响应式刷新） */
  export let nativeAgentTestResults: Record<string, ProviderNativeAgentCompatibilityTestResult> = {};

  /**
   * 获取合并后的 temperature 参数策略（provider profile 合并 model 覆盖）。
   * 不直接判断 provider.type，避免 UI 层硬编码 provider 特定逻辑。
   */
  function getTemperatureParamStrategy(
    p: KbChatProviderConfig,
    m: KbChatModelConfig,
  ): string | undefined {
    try {
      const profile = resolveProviderProfile(p.type, {
        providerNativeAgentCompatibility: p.providerNativeAgentCompatibility,
        modelNativeAgentCompatibility: m.providerNativeAgentCompatibility,
      });
      return profile.providerNativeAgentCompatibility?.temperatureParamStrategy;
    } catch {
      return undefined;
    }
  }

  /**
   * 获取合并后的 ProviderNativeAgentCompatibility（provider profile 默认 + provider 配置 + model 覆盖）。
   * UI 温度提示和显示值都从此读取，不直接读 model/provider 原始字段。
   */
  function getResolvedProviderNativeAgentCompatibility(
    p: KbChatProviderConfig,
    m: KbChatModelConfig,
  ): ProviderNativeAgentCompatibility | undefined {
    try {
      const profile = resolveProviderProfile(p.type, {
        providerNativeAgentCompatibility: p.providerNativeAgentCompatibility,
        modelNativeAgentCompatibility: m.providerNativeAgentCompatibility,
      });
      return profile.providerNativeAgentCompatibility;
    } catch {
      return undefined;
    }
  }
</script>

<div class="models-section">
  <div class="section-header">
    <h4>{translate("ai.providers.models2")}</h4>
    <div class="section-header-actions">
      <button
        type="button"
        class="settings-btn secondary"
        on:click={() => onRefreshModels(provider)}
        disabled={!canRefreshModels(provider)}
        title={getRefreshButtonTitle(provider)}
      >
        {translate("ai.providers.refreshModelList")}
      </button>
      <button type="button" class="settings-btn primary" on:click={() => onAddModel(provider.id)}>
        {translate("ai.providers.addModel")}
      </button>
    </div>
  </div>
  <div class="models-hint">
    {translate("ai.providers.sendsAShortRequestToTheSelectedModelRemoteProviders")}
  </div>
  <div class="models-hint">
    {translate("ai.providers.refreshTheListFromTheProviderOrEnterAModel")}
  </div>
  <div class="models-hint models-hint-warning">
    {translate("ai.providers.runTheAgentTestToCheckToolCallSupport")}
  </div>
  {#if refreshMessage}
    <div class="refresh-message">{refreshMessage}</div>
  {/if}
  {#if modelActionMessage}
    <div class="model-action-message" class:success={modelActionMessageType === "success"} class:error={modelActionMessageType === "error"}>
      {modelActionMessage}
    </div>
  {/if}
  {#if provider.models.length === 0}
    <div class="models-empty-state">
      <p>{translate("ai.providers.noModelsYetAddAModelOrRefreshTheList")}</p>
    </div>
  {:else if !hasUsableChatModel(provider)}
    <div class="no-models-warning">
      {translate("ai.providers.refreshTheListOrEnterAnIdToAddA")}
    </div>
  {/if}

  <div class="models-list">
    {#each provider.models as model, modelIndex (modelIndex)}
      {@const modelKey = getChatModelKey(normalizeId(provider.id), normalizeId(model.id))}
      {@const tempStrategy = getTemperatureParamStrategy(provider, model)}
      {@const resolvedCp = getResolvedProviderNativeAgentCompatibility(provider, model)}
      <div class="model-item">
        <div class="model-main-fields">
          <div class="model-field">
            <label>
              <span>{translate("ai.providers.modelId")}</span>
              <input
                type="text"
                value={model.id}
                on:input={(e) =>
                  onUpdateModel(provider.id, modelIndex, {
                    id: e.currentTarget.value,
                  })}
                class="form-input"
              />
            </label>
          </div>
          <div class="model-field">
            <label>
              <span>{translate("ai.providers.displayName")}</span>
              <input
                type="text"
                value={model.name}
                on:input={(e) =>
                  onUpdateModel(provider.id, modelIndex, {
                    name: e.currentTarget.value,
                  })}
                class="form-input"
              />
            </label>
          </div>
          <div class="model-field">
            <label>
              <span>Temperature</span>
              {#if tempStrategy === "omit"}
                <span class="temperature-hint">{translate("ai.providers.usesTheProviderSDefaultTemperature")}</span>
              {:else if tempStrategy === "fixed"}
                <span class="temperature-hint">{translate("ai.providers.usesAFixedValueOf")} {resolvedCp?.fixedTemperature}</span>
              {/if}
              <input
                type="number"
                value={tempStrategy === "fixed"
                  ? (resolvedCp?.fixedTemperature ?? model.temperature)
                  : model.temperature}
                min="0"
                max="2"
                step="0.1"
                readonly={tempStrategy === "fixed" || tempStrategy === "omit"}
                on:input={(e) =>
                  onUpdateModel(provider.id, modelIndex, {
                    temperature: parseFloat(e.currentTarget.value) || 0,
                  })}
                class="form-input"
              />
            </label>
          </div>
        </div>
        {#if model.notRecommendedForAgent}
          <div class="model-warning-badge">
            {translate("ai.providers.suitableForDirectAnswersOrExtendedReasoningUseAnotherModel")}
          </div>
        {/if}
        <div class="model-token-fields">
          <div class="model-field" title={translate("ai.providers.maxOutputTokensPerResponseLeaveBlankForTheProvider")}>
            <label>
              <span>{translate("ai.providers.maxOutputTokens")}</span>
              <input
                type="number"
                value={model.maxTokens || ""}
                min="1"
                on:input={(e) =>
                  onUpdateModel(provider.id, modelIndex, {
                    maxTokens: e.currentTarget.value
                      ? parseInt(e.currentTarget.value, 10)
                      : undefined,
                  })}
                class="form-input"
                placeholder={translate("ai.providers.providerDefault")}
              />
            </label>
          </div>
          <div class="model-field" title={translate("ai.providers.totalInputAndOutputTokensUsedForEstimatesAndAutomatic")}>
            <label>
              <span>{translate("ai.providers.contextWindowTokens")}</span>
              <input
                type="number"
                value={model.contextWindowTokens || ""}
                min="1"
                on:input={(e) =>
                  onUpdateModel(provider.id, modelIndex, {
                    contextWindowTokens: e.currentTarget.value
                      ? parseInt(e.currentTarget.value, 10)
                      : undefined,
                  })}
                class="form-input"
                placeholder={translate("ai.providers.leaveBlankToUseTheDefaultEstimate")}
              />
            </label>
          </div>
        </div>

        <div class="model-actions">
          <label class="checkbox-label">
            <input
              type="checkbox"
              checked={model.enabled !== false}
              on:change={(e) =>
                onUpdateModel(provider.id, modelIndex, {
                  enabled: e.currentTarget.checked,
                })}
            />
            <span>{translate("notifications.center.enable")}</span>
          </label>

          <button
            type="button"
            class="settings-btn primary"
            disabled={!normalizeId(model.id) || isCurrentModel(provider.id, model.id) || !canUseModel(provider, model)}
            title={getSelectModelTitle(provider, model)}
            on:click={() => onSelectModel(provider.id, model.id)}
          >
            {isCurrentModel(provider.id, model.id) ? translate("widget.media.inUse") : translate("ai.providers.setAsCurrent")}
          </button>

          <button
            type="button"
            class="settings-btn secondary"
            disabled={
              Boolean(testingModelKey) ||
              !canUseModel(provider, model)
            }
            title={getTestModelTitle(provider, model)}
            on:click={() => onTestModel(provider.id, model.id)}
          >
            {isTestingModel(provider.id, model.id) ? translate("ai.providers.testing") : translate("ai.providers.testConnection")}
          </button>

          <button
            type="button"
            class="settings-btn secondary"
            disabled={
              Boolean(testingModelKey) ||
              Boolean(testingNativeAgentKey) ||
              !canUseModel(provider, model)
            }
            title={getTestNativeAgentTitle(provider, model)}
            on:click={() => onTestNativeAgent(provider.id, model.id)}
          >
            {isTestingNativeAgent(provider.id, model.id) ? translate("ai.providers.testing") : translate("ai.providers.testAgent")}
          </button>

          <button
            type="button"
            class="settings-btn danger"
            on:click={() => onRemoveModel(provider.id, modelIndex)}
          >
            {translate("common.delete")}
          </button>
        </div>

        <!-- 测试结果 -->
        {#if testResults[modelKey]}
          {@const result = testResults[modelKey]}
          <div
            class="test-result"
            class:success={result.severity ? result.severity === "success" : result.success}
            class:warning={result.severity === "warning"}
            class:error={result.severity ? result.severity === "error" : !result.success}
          >
            {result.message}
          </div>
        {/if}

        <!-- Agent 工具调用兼容性测试结果 -->
        {#if isTestingNativeAgent(provider.id, model.id)}
          <div class="test-result testing">
            {translate("ai.providers.testingAgentToolCalls")}
          </div>
        {:else if nativeAgentTestResults[modelKey]}
          {@const cpResult = nativeAgentTestResults[modelKey]}
          <div
            class="test-result"
            class:success={cpResult.status === "success"}
            class:warning={cpResult.status === "no_tool_result_continuation"}
            class:error={cpResult.status === "timeout" || cpResult.status === "no_tool_call" || cpResult.status === "error"}
          >
            {cpResult.message}
          </div>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style lang="scss">
  .models-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;

    h4 {
      margin: 0;
      font-size: 16px;
      color: var(--b3-theme-on-surface);
    }
  }

  .section-header-actions {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }

  .refresh-message {
    margin-top: 4px;
    padding: 8px 10px;
    background: var(--b3-theme-surface);
    border-radius: 6px;
    font-size: 12px;
    color: var(--b3-theme-on-surface);
    line-height: 1.4;
  }

  .model-action-message {
    margin-top: 4px;
    padding: 8px 10px;
    border-radius: 6px;
    font-size: 12px;
    line-height: 1.4;

    &.success {
      background: color-mix(in srgb, var(--b3-theme-success) 10%, transparent);
      color: var(--b3-theme-success, #2e7d32);
    }

    &.error {
      background: color-mix(in srgb, var(--b3-theme-error) 10%, transparent);
      color: var(--b3-theme-error, #c62828);
    }
  }

  .no-models-warning {
    margin-top: 4px;
    padding: 8px 10px;
    background: var(--b3-card-warning-background, #fff3e0);
    border-radius: 6px;
    font-size: 12px;
    color: var(--b3-card-warning-color, #e65100);
    line-height: 1.4;
  }

  .model-warning-badge {
    margin-top: 4px;
    padding: 6px 10px;
    background: var(--b3-card-warning-background, #fff3e0);
    border-radius: 4px;
    font-size: 12px;
    color: var(--b3-card-warning-color, #e65100);
    line-height: 1.4;
  }

  .models-hint {
    color: var(--b3-theme-on-surface-light);
    font-size: 12px;
    line-height: 1.5;
  }

  .models-hint-warning {
    color: #e6a23c;
    font-weight: 500;
  }

  .models-empty-state {
    padding: 24px 16px;
    text-align: center;
    color: var(--b3-theme-on-surface-light);
    font-size: 13px;
    line-height: 1.5;
    border: 1px dashed var(--b3-border-color);
    border-radius: 6px;
    background: var(--b3-theme-surface, rgba(0, 0, 0, 0.02));

    p {
      margin: 0;
    }
  }

  .models-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  .model-item {
    padding: 12px;
    border: 1px solid var(--b3-border-color);
    border-radius: 6px;
    background: var(--b3-theme-background-light);
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
  }

  .model-main-fields {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    min-width: 0;

    @media (max-width: 900px) {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }

    @media (max-width: 640px) {
      grid-template-columns: 1fr;
    }
  }

  .model-token-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    min-width: 0;

    @media (max-width: 900px) {
      grid-template-columns: 1fr;
    }
  }

  .model-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;

    label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
      color: var(--b3-theme-on-surface-light);
      cursor: auto;
      min-width: 0;
      word-break: break-word;
    }

    input {
      width: 100%;
      box-sizing: border-box;
      min-width: 0;
    }
  }

  .temperature-hint {
    font-size: 11px;
    color: var(--b3-theme-on-surface-light);
    font-style: italic;
    margin-top: 2px;
  }

  .model-actions {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-top: 8px;
    border-top: 1px solid var(--b3-border-color);
    flex-wrap: wrap;
  }

  .test-result {
    margin-top: 4px;
    padding: 8px 12px;
    border-radius: 4px;
    font-size: 13px;
    line-height: 1.5;
    word-break: break-word;

    &.success {
      border: 1px solid #4caf50;
      background: rgba(76, 175, 80, 0.1);
      color: #2e7d32;
    }

    &.warning {
      border: 1px solid #ff9800;
      background: rgba(255, 152, 0, 0.1);
      color: #e65100;
    }

    &.error {
      border: 1px solid #f44336;
      background: rgba(244, 67, 54, 0.1);
      color: #c62828;
    }

    &.testing {
      border: 1px solid #2196f3;
      background: rgba(33, 150, 243, 0.1);
      color: #1565c0;
    }
  }

  .models-section :global(.settings-btn) {
    padding: 6px 12px;
    border: 1px solid var(--b3-border-color);
    border-radius: 4px;
    background: var(--b3-theme-background);
    color: var(--b3-theme-on-surface);
    cursor: pointer;
    font-size: 13px;
    line-height: 1.4;
    transition: all 0.2s;
    white-space: nowrap;

    &:hover:not(:disabled) {
      background: var(--b3-theme-background-light);
      border-color: var(--b3-theme-primary);
    }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    &.primary {
      border-color: var(--b3-theme-primary);
      color: var(--b3-theme-primary);

      &:hover:not(:disabled) {
        background: var(--b3-theme-primary);
        color: white;
      }
    }

    &.secondary {
      &:hover:not(:disabled) {
        background: var(--b3-theme-background-light);
        border-color: var(--b3-theme-primary);
      }
    }

    &.danger {
      &:hover:not(:disabled) {
        border-color: #f44336;
        color: #f44336;
      }
    }
  }

  .models-section :global(.form-input) {
    padding: 8px 12px;
    border: 1px solid var(--b3-border-color);
    border-radius: 4px;
    background: var(--b3-theme-background);
    color: var(--b3-theme-on-surface);
    font-size: 14px;
    min-width: 0;

    &:focus {
      outline: none;
      border-color: var(--b3-theme-primary);
    }
  }

  .models-section :global(.checkbox-label) {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    font-size: 14px;
    color: var(--b3-theme-on-surface);
  }

  .models-section :global(.checkbox-label) :global(input[type="checkbox"]) {
    width: 16px;
    height: 16px;
    cursor: pointer;
  }

  .models-section :global(.checkbox-label) :global(input[type="checkbox"]:disabled) {
    cursor: not-allowed;
    opacity: 0.5;
  }
</style>
