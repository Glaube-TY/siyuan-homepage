<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    const translate = useI18n().t;
    import { onMount } from "svelte";
    import type {
        SelectionAiSkill,
        SelectionAiSkillPlacement,
    } from "@/features/kb/services/selection-ai/selection-ai-types";
    import { getKbSettings } from "@/features/kb/services/settings/kb-settings-service";
    import { buildChatModelOptions } from "@/features/kb/services/settings/chat-model-options";
    import { buildChatModelKey, type ChatModelOption } from "@/features/kb/types/chat-model-selection";

    interface Props {
        skill: SelectionAiSkill | null; // null = 新建
        onSave: (skill: SelectionAiSkill) => void;
        onClose: () => void;
    }

    let { skill, onSave, onClose }: Props = $props();

    const snapshot = $derived({
        name: skill?.name ?? "",
        promptTemplate: skill?.promptTemplate ?? "",
        placement: (skill?.placement ?? "menu") as SelectionAiSkillPlacement,
        enabled: skill?.enabled ?? true,
        includeDocumentContext: skill?.includeDocumentContext ?? false,
        documentContextMaxChars: skill?.documentContextMaxChars ?? 5000,
        modelProviderId: skill?.modelProviderId ?? "",
        modelId: skill?.modelId ?? "",
        temperature: skill?.temperature ?? 0.3,
        maxSelectedTextChars: skill?.maxSelectedTextChars ?? 6000,
        maxOutputChars: skill?.maxOutputChars ?? 3000,
        stream: skill?.stream ?? true,
    });

    let name = $state("");
    let promptTemplate = $state("");
    let placement = $state<SelectionAiSkillPlacement>("menu");
    let enabled = $state(true);
    let includeDocumentContext = $state(false);
    let documentContextMaxChars = $state(5000);
    let modelProviderId = $state("");
    let modelId = $state("");
    let temperature = $state(0.3);
    let maxSelectedTextChars = $state(6000);
    let maxOutputChars = $state(3000);
    let stream = $state(true);

    $effect(() => {
        name = snapshot.name;
        promptTemplate = snapshot.promptTemplate;
        placement = snapshot.placement;
        enabled = snapshot.enabled;
        includeDocumentContext = snapshot.includeDocumentContext;
        documentContextMaxChars = snapshot.documentContextMaxChars;
        modelProviderId = snapshot.modelProviderId;
        modelId = snapshot.modelId;
        temperature = snapshot.temperature;
        maxSelectedTextChars = snapshot.maxSelectedTextChars;
        maxOutputChars = snapshot.maxOutputChars;
        stream = snapshot.stream;
    });

    let nameError = $state(false);
    let templateError = $state(false);
    let modelOptions = $state<ChatModelOption[]>([]);
    let modelOptionsLoading = $state(true);
    let modelOptionsLoadError = $state(false);

    // AI 问答技能不显示模型与生成参数配置
    const isAskSkill = $derived(skill?.builtInAction === "ask");

    $effect(() => {
        const key = buildChatModelKey(modelProviderId, modelId);
        selectedModelKey = modelProviderId && modelId ? key : "";
    });
    let selectedModelKey = $state("");

    function handleModelSelect(e: Event): void {
        const val = (e.target as HTMLSelectElement).value;
        if (!val) {
            modelProviderId = "";
            modelId = "";
        } else {
            const option = modelOptions.find((o) => o.key === val);
            if (option) {
                modelProviderId = option.providerId;
                modelId = option.modelId;
            }
        }
    }

    onMount(async () => {
        try {
            const settings = await getKbSettings();
            modelOptions = buildChatModelOptions(settings);
            modelOptionsLoadError = false;
        } catch {
            modelOptionsLoadError = true;
        } finally {
            modelOptionsLoading = false;
        }
    });

    function handleSave(): void {
        nameError = !name.trim();
        templateError = !promptTemplate.trim();
        if (nameError || templateError) return;

        const nextSkill: SelectionAiSkill = {
            id: skill?.id ?? `custom:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
            name: name.trim(),
            promptTemplate: promptTemplate.trim(),
            enabled,
            builtInAction: skill?.builtInAction,
            builtin: skill?.builtin ?? false,
            order: skill?.order ?? Date.now(),
            includeDocumentContext,
            documentContextMaxChars: Math.max(0, Math.round(documentContextMaxChars)),
            placement,
            modelProviderId: modelProviderId || undefined,
            modelId: modelId || undefined,
            temperature,
            maxSelectedTextChars,
            maxOutputChars,
            stream,
        };
        onSave(nextSkill);
    }

    function handleOverlayClick(event: MouseEvent): void {
        if ((event.target as HTMLElement)?.classList.contains("shp-skill-editor-overlay")) {
            onClose();
        }
    }

    function handleKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape") onClose();
    }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
    class="shp-skill-editor-overlay"
    onclick={handleOverlayClick}
    onkeydown={handleKeydown}
>
    <div class="shp-skill-editor-dialog" role="dialog" aria-label={skill ? translate("ai.selection.editSkill") : translate("ai.selection.addSkill")}>
        <div class="shp-skill-editor-header">
            <span class="shp-skill-editor-title">{skill ? translate("ai.selection.editSkill") : translate("ai.selection.addSkill")}</span>
            <button
                type="button"
                class="shp-skill-editor-close"
                onclick={onClose}
                aria-label={translate("common.close")}
            >&times;</button>
        </div>

        <div class="shp-skill-editor-body">
            <label class="shp-skill-editor-field">
                <span class="shp-skill-editor-label">{translate("ai.selection.skillName")} <span class="shp-skill-editor-required">*</span></span>
                <input
                    class="b3-text-field shp-skill-editor-input"
                    class:shp-skill-editor-input-error={nameError}
                    type="text"
                    maxlength="20"
                    placeholder={translate("ai.selection.eGExplainTranslatePolish")}
                    bind:value={name}
                    oninput={() => nameError = false}
                />
                {#if nameError}
                    <span class="shp-skill-editor-error">{translate("ai.selection.enterASkillName")}</span>
                {/if}
            </label>

            <label class="shp-skill-editor-field">
                <span class="shp-skill-editor-label">{translate("ai.selection.promptTemplate")} <span class="shp-skill-editor-required">*</span></span>
                <textarea
                    class="b3-text-field shp-skill-editor-textarea"
                    class:shp-skill-editor-input-error={templateError}
                    rows="6"
                    placeholder={translate("ai.selection.enterAPromptTemplate")}
                    bind:value={promptTemplate}
                    oninput={() => templateError = false}
                ></textarea>
                {#if templateError}
                    <span class="shp-skill-editor-error">{translate("ai.selection.enterAPromptTemplate2")}</span>
                {/if}
            </label>

            <div class="shp-skill-editor-vars">
                <span class="shp-skill-editor-vars-title">{translate("ai.selection.availableVariable")}</span>
                <code>{translate("ai.selection.details")}</code> {translate("ai.selection.selectedText")}
                <span class="shp-skill-editor-vars-hint">
                    {translate("ai.selection.ifTheTemplateOmits")} <code>{translate("ai.selection.details")}</code>{translate("ai.selection.theSelectionIsAppended")}<br/>
                    {translate("ai.selection.includeDocumentContextAddsTheDocumentTitleAndNearbyText")}
                </span>
            </div>

            <label class="shp-skill-editor-field">
                <span class="shp-skill-editor-label">{translate("mobile.placement")}</span>
                <select
                    class="b3-text-field shp-skill-editor-input"
                    bind:value={placement}
                >
                    <option value="toolbar">{translate("ai.settings.showInTheAiMenu")}</option>
                    <option value="menu">{translate("ai.settings.shownUnderMoreSkills")}</option>
                </select>
            </label>

            <label class="shp-skill-editor-field shp-skill-editor-field-row">
                <span class="shp-skill-editor-label">{translate("notifications.center.enable")}</span>
                <input
                    class="b3-switch"
                    type="checkbox"
                    bind:checked={enabled}
                />
            </label>

            <label class="shp-skill-editor-field shp-skill-editor-field-row">
                <span class="shp-skill-editor-label">{translate("ai.selection.includeDocumentContext")}</span>
                <input
                    class="b3-switch"
                    type="checkbox"
                    bind:checked={includeDocumentContext}
                />
            </label>

            {#if includeDocumentContext}
                <label class="shp-skill-editor-field">
                    <span class="shp-skill-editor-label">{translate("ai.selection.maxDocumentContextCharacters")}</span>
                    <input
                        class="b3-text-field shp-skill-editor-input shp-skill-editor-input-sm"
                        type="number"
                        min="0"
                        max="50000"
                        step="500"
                        bind:value={documentContextMaxChars}
                    />
                </label>
            {/if}

            {#if !isAskSkill}
                <div class="shp-skill-editor-section-title">{translate("ai.selection.modelAndGeneration")}</div>

                <label class="shp-skill-editor-field">
                    <span class="shp-skill-editor-label">{translate("ai.selection.model")}</span>
                    {#if modelOptionsLoading}
                        <span class="shp-skill-editor-hint">{translate("ai.settings.loadingModels")}</span>
                    {:else if modelOptionsLoadError}
                        <span class="shp-skill-editor-hint">{translate("ai.settings.couldNotLoadSettingsTheModelListIsUnavailable")}</span>
                    {:else if modelOptions.length === 0}
                        <span class="shp-skill-editor-hint">{translate("ai.settings.noModelsConfigured")}</span>
                    {:else}
                        <select
                            class="b3-text-field shp-skill-editor-input"
                            value={selectedModelKey}
                            onchange={handleModelSelect}
                        >
                            <option value="">{translate("ai.settings.useTheGlobalDefaultModel")}</option>
                            {#each modelOptions as option (option.key)}
                                <option value={option.key}>{option.label}</option>
                            {/each}
                        </select>
                    {/if}
                </label>

                <label class="shp-skill-editor-field">
                    <span class="shp-skill-editor-label">{translate("ai.selection.temperature")}</span>
                    <input
                        class="b3-text-field shp-skill-editor-input shp-skill-editor-input-sm"
                        type="number"
                        min="0"
                        max="2"
                        step="0.1"
                        bind:value={temperature}
                    />
                </label>

                <label class="shp-skill-editor-field">
                    <span class="shp-skill-editor-label">{translate("ai.selection.maxSelectedCharacters")}</span>
                    <input
                        class="b3-text-field shp-skill-editor-input shp-skill-editor-input-sm"
                        type="number"
                        min="1"
                        max="30000"
                        step="100"
                        bind:value={maxSelectedTextChars}
                    />
                </label>

                <label class="shp-skill-editor-field">
                    <span class="shp-skill-editor-label">{translate("ai.selection.maxOutputCharacters")}</span>
                    <input
                        class="b3-text-field shp-skill-editor-input shp-skill-editor-input-sm"
                        type="number"
                        min="256"
                        max="20000"
                        step="100"
                        bind:value={maxOutputChars}
                    />
                </label>

                <label class="shp-skill-editor-field shp-skill-editor-field-row">
                    <span class="shp-skill-editor-label">{translate("ai.selection.streamOutput")}</span>
                    <input
                        class="b3-switch"
                        type="checkbox"
                        bind:checked={stream}
                    />
                </label>
            {/if}
        </div>

        <div class="shp-skill-editor-footer">
            <button
                type="button"
                class="b3-button b3-button--outline"
                onclick={onClose}
            >{translate("common.cancel")}</button>
            <button
                type="button"
                class="b3-button b3-button--text"
                onclick={handleSave}
            >{translate("common.save")}</button>
        </div>
    </div>
</div>

<style>
    .shp-skill-editor-overlay {
        position: fixed;
        inset: 0;
        z-index: 400;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.35);
    }

    .shp-skill-editor-dialog {
        display: flex;
        flex-direction: column;
        width: min(480px, calc(100vw - 2rem));
        max-height: calc(100vh - 4rem);
        background: var(--b3-theme-surface);
        border-radius: 8px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);
        overflow: hidden;
    }

    .shp-skill-editor-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.75rem 1rem;
        border-bottom: 1px solid var(--b3-border-color);
    }

    .shp-skill-editor-title {
        font-size: 14px;
        font-weight: 600;
        color: var(--b3-theme-on-surface);
    }

    .shp-skill-editor-close {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border: none;
        background: none;
        font-size: 18px;
        color: var(--b3-theme-on-surface-light);
        cursor: pointer;
        border-radius: 4px;
    }

    .shp-skill-editor-close:hover {
        background: var(--b3-theme-surface-light);
    }

    .shp-skill-editor-body {
        flex: 1;
        overflow-y: auto;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .shp-skill-editor-field {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
    }

    .shp-skill-editor-field-row {
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
    }

    .shp-skill-editor-label {
        font-size: 12px;
        color: var(--b3-theme-on-surface);
        font-weight: 500;
    }

    .shp-skill-editor-required {
        color: var(--b3-theme-error);
    }

    .shp-skill-editor-input {
        width: 100%;
    }

    .shp-skill-editor-input-sm {
        max-width: 160px;
    }

    .shp-skill-editor-input-error {
        border-color: var(--b3-theme-error) !important;
    }

    .shp-skill-editor-textarea {
        width: 100%;
        resize: vertical;
        min-height: 80px;
        font-family: inherit;
        font-size: 13px;
        line-height: 1.5;
    }

    .shp-skill-editor-error {
        font-size: 11px;
        color: var(--b3-theme-error);
    }

    .shp-skill-editor-section-title {
        font-size: 13px;
        font-weight: 600;
        color: var(--b3-theme-on-surface);
        padding-top: 0.5rem;
        border-top: 1px solid var(--b3-border-color);
        margin-top: 0.25rem;
    }

    .shp-skill-editor-hint {
        font-size: 11px;
        color: var(--b3-theme-on-surface-light);
    }

    .shp-skill-editor-vars {
        padding: 0.5rem 0.65rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-surface);
        font-size: 11px;
        line-height: 1.6;
        color: var(--b3-theme-on-surface-light);
    }

    .shp-skill-editor-vars-title {
        font-weight: 600;
        color: var(--b3-theme-on-surface);
    }

    .shp-skill-editor-vars code {
        padding: 0.1rem 0.3rem;
        background: var(--b3-theme-surface-light);
        border-radius: 3px;
        font-size: 11px;
        color: var(--b3-theme-primary);
    }

    .shp-skill-editor-vars-hint {
        display: block;
        margin-top: 0.3rem;
        font-size: 10px;
        opacity: 0.8;
    }

    .shp-skill-editor-footer {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        padding: 0.65rem 1rem;
        border-top: 1px solid var(--b3-border-color);
    }
</style>
