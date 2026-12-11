<script lang="ts">
    import { getSelectionAiSkillLabel } from "@/features/kb/services/selection-ai/selection-ai-defaults";
    import { useI18n } from "@/i18n/svelteI18n";
    const translate = useI18n().t;
    import { onMount, onDestroy, tick } from "svelte";
    import Sortable from "sortablejs";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import AdvancedFeatureLock from "@/components/utils/widgetBlock/widget/common/AdvancedFeatureLock.svelte";
    import { getKbSettings, KB_SETTINGS_CHANGED_EVENT } from "@/features/kb/services/settings/kb-settings-service";
    import { buildChatModelOptions } from "@/features/kb/services/settings/chat-model-options";
    import { buildChatModelKey, type ChatModelOption } from "@/features/kb/types/chat-model-selection";
    import {
        normalizeSelectionAiToolbarSettings,
    } from "@/features/kb/services/selection-ai/selection-ai-defaults";
    import type {
        SelectionAiSkill,
        SelectionAiToolbarSettings,
    } from "@/features/kb/services/selection-ai/selection-ai-types";
    import SelectionAiSkillEditorDialog from "./SelectionAiSkillEditorDialog.svelte";
    import { confirmDialogBoolean } from "@/libs/dialog";
    import type { AiKnowledgeBaseSubTab } from "../aiKnowledgeBaseTabs";
    import KbSettingsPanel from "@/features/kb/components/panels/kb-settings-panel.svelte";
    import TemporaryWorkbenchSettingsPanel from "./TemporaryWorkbenchSettingsPanel.svelte";
    import MemoryCenterSettingsPanel from "./MemoryCenterSettingsPanel.svelte";
    import AutomationCenterSettingsPanel from "./AutomationCenterSettingsPanel.svelte";
    import WebSearchCenterSettingsPanel from "./WebSearchCenterSettingsPanel.svelte";
    import HomepageMcpServerSettingsPanel from "./HomepageMcpServerSettingsPanel.svelte";

    interface Props {
        plugin: unknown;
        activeSubTab: AiKnowledgeBaseSubTab;
        aiKbDockEnabled: boolean;
        aiKbTabEnabled: boolean;
        advancedEnabled?: boolean;
        statusAiProviderId: string;
        statusAiModelId: string;
        statusAiThinkingEnabled: boolean;
        selectionAiToolbar: SelectionAiToolbarSettings;
        onAiKbDockEnabledChange: (value: boolean) => void;
        onAiKbTabEnabledChange: (value: boolean) => void;
        onStatusAiModelChange: (value: { providerId: string; modelId: string }) => void;
        onStatusAiThinkingEnabledChange: (value: boolean) => void;
        onSelectionAiToolbarChange: (value: SelectionAiToolbarSettings) => void;
    }

    let {
        plugin,
        activeSubTab,
        aiKbDockEnabled,
        aiKbTabEnabled,
        advancedEnabled = false,
        statusAiProviderId,
        statusAiModelId,
        statusAiThinkingEnabled,
        selectionAiToolbar,
        onAiKbDockEnabledChange,
        onAiKbTabEnabledChange,
        onStatusAiModelChange,
        onStatusAiThinkingEnabledChange,
        onSelectionAiToolbarChange,
    }: Props = $props();

    const AI_PREMIUM_META: Record<AiKnowledgeBaseSubTab, {
        title: string;
        subtitle: string;
        icon: string;
        features: string[];
        highlights: string[];
    }> = {
        models: {
            title: translate("settings.nav.aiKnowledgeBase.models"),
            subtitle: translate("ai.settings.configureTheAiCenterProvidersApiKeysAndDefault"),
            icon: "database",
            features: [translate("ai.settings.manageModelProviders"), translate("ai.settings.setTheDefaultModel")],
            highlights: [translate("ai.settings.modelConfiguration"), translate("ai.settings.providerManagement")],
        },
        entries: {
            title: translate("widget.notebrain.title"),
            subtitle: translate("ai.settings.enableChatInTheDockOrInATab"),
            icon: "notebrain",
            features: [translate("ai.settings.dockChat"), translate("ai.settings.chatTab")],
            highlights: [translate("ai.settings.dock"), translate("ai.settings.tab")],
        },
        status: {
            title: translate("settings.nav.aiKnowledgeBase.status"),
            subtitle: translate("ai.settings.configureAiGeneratedHomepageGreetings"),
            icon: "quote",
            features: [translate("ai.settings.chooseAGreetingModel"), translate("ai.settings.configureReasoning")],
            highlights: [translate("ai.settings.aiGreeting"), translate("ai.settings.separateModel")],
        },
        selection: {
            title: translate("settings.nav.aiKnowledgeBase.selection"),
            subtitle: translate("ai.settings.configureAiActionsAndSkillsForTextSelectedIn"),
            icon: "edit",
            features: [translate("ai.settings.selectionAiToolbar"), translate("ai.settings.manageSkills")],
            highlights: [translate("ai.settings.selectionAi"), translate("ai.settings.skillManagement")],
        },
        webSearch: {
            title: translate("settings.nav.aiKnowledgeBase.webSearch"),
            subtitle: translate("ai.settings.configureWebSearchAndPageReadingForAgent"),
            icon: "globe",
            features: [translate("ai.settings.globalSearchPolicy"), translate("ai.settings.pageReadingSettings")],
            highlights: [translate("ai.settings.webSearch"), translate("ai.settings.pageReading")],
        },
        mcpServer: {
            title: translate("ai.settings.externalMcpServer"),
            subtitle: translate("ai.settings.shareReviewedHomepageToolsWithExternalMcpClientsSuch"),
            icon: "cloud",
            features: [translate("ai.settings.shareHomepageToolsWithExternalAgents"), translate("ai.settings.readOnlyByDefault")],
            highlights: ["MCP", translate("ai.settings.externalAgent")],
        },
        workbenches: {
            title: translate("settings.nav.aiKnowledgeBase.workbenches"),
            subtitle: translate("ai.settings.manageTemporaryWorkbenchesFromAgent"),
            icon: "layout",
            features: [translate("ai.settings.viewWorkbenches"), translate("ai.settings.manageWorkbenchStorage")],
            highlights: [translate("ai.settings.temporaryWorkbenches")],
        },
        memory: {
            title: translate("settings.nav.aiKnowledgeBase.memory"),
            subtitle: translate("ai.settings.manageLongTermMemorySharedByAuthorizedAgentEntry"),
            icon: "database",
            features: [translate("ai.settings.shareLongTermMemory"), translate("ai.settings.manageMemories")],
            highlights: [translate("ai.settings.longTermMemory")],
        },
        automation: {
            title: translate("settings.nav.aiKnowledgeBase.automation"),
            subtitle: translate("ai.settings.createAndManageBackgroundAutomation"),
            icon: "clock",
            features: [translate("ai.settings.manageJobs"), translate("ai.settings.viewRunHistory")],
            highlights: [translate("ai.settings.backgroundJobs"), translate("ai.automation.runHistory")],
        },
    };

    let modelOptions: ChatModelOption[] = $state([]);
    let selectedStatusAiModelKey = $state("");
    let statusAiModelInvalid = $state(false);
    let modelOptionsLoading = $state(false);
    let modelOptionsLoadError = $state(false);
    const statusAiVipFeatures = [
        translate("ai.settings.generateHomepageGreetingsWithAConfiguredModel"),
        translate("ai.settings.chooseASeparateModelForGreetings"),
        translate("ai.settings.turnModelReasoningOnOrOff"),
        translate("ai.settings.configureStyleAndResponseLength"),
    ];

    function syncSelectedModelState(options: ChatModelOption[] = modelOptions): void {
        if (!advancedEnabled) {
            selectedStatusAiModelKey = "";
            statusAiModelInvalid = false;
        } else {
            const currentKey = buildChatModelKey(statusAiProviderId, statusAiModelId);
            const hasCurrentSelection = Boolean(statusAiProviderId.trim() && statusAiModelId.trim());
            const currentOption = hasCurrentSelection
                ? options.find((option) => option.key === currentKey)
                : undefined;

            if (currentOption) {
                selectedStatusAiModelKey = currentOption.key;
                statusAiModelInvalid = false;
            } else if (hasCurrentSelection) {
                selectedStatusAiModelKey = "";
                statusAiModelInvalid = options.length > 0;
            } else {
                selectedStatusAiModelKey = "";
                statusAiModelInvalid = false;
            }
        }
    }

    async function refreshStatusAiModels(): Promise<void> {
        if (!advancedEnabled) {
            modelOptions = [];
            modelOptionsLoadError = false;
            syncSelectedModelState([]);
            return;
        }
        modelOptionsLoading = true;
        try {
            const settings = await getKbSettings();
            const options = buildChatModelOptions(settings);
            modelOptions = options;
            modelOptionsLoadError = false;
            syncSelectedModelState(options);
        } catch {
            modelOptionsLoadError = true;
        } finally {
            modelOptionsLoading = false;
        }
    }

    function handleStatusAiModelSelect(event: Event): void {
        const key = (event.currentTarget as HTMLSelectElement).value;
        if (!key) {
            // 选择“使用全局默认模型”
            selectedStatusAiModelKey = "";
            statusAiModelInvalid = false;
            onStatusAiModelChange({
                providerId: "",
                modelId: "",
            });
            return;
        }

        const option = modelOptions.find((item) => item.key === key);
        if (!option) {
            selectedStatusAiModelKey = "";
            return;
        }

        selectedStatusAiModelKey = option.key;
        statusAiModelInvalid = false;
        onStatusAiModelChange({
            providerId: option.providerId,
            modelId: option.modelId,
        });
    }

    function canUseSelectionAiToolbarSettings(): boolean {
        return advancedEnabled === true;
    }

    function updateSelectionAiToolbar(patch: Partial<SelectionAiToolbarSettings>): void {
        if (!canUseSelectionAiToolbarSettings()) return;
        onSelectionAiToolbarChange(normalizeSelectionAiToolbarSettings({
            ...selectionAiToolbar,
            ...patch,
        }));
    }

    function handleSelectionAiSkillEnabledChange(skillId: string, checked: boolean): void {
        if (!canUseSelectionAiToolbarSettings()) return;
        updateSelectionAiToolbar({
            skills: selectionAiToolbar.skills.map((skill) =>
                skill.id === skillId ? { ...skill, enabled: checked } : skill
            ),
        });
    }

    // 技能管理
    let editingSkill = $state<SelectionAiSkill | null>(null);
    let editorOpen = $state(false);
    let isNewSkill = $state(false);

    function openAddSkill(): void {
        if (!canUseSelectionAiToolbarSettings()) return;
        isNewSkill = true;
        editingSkill = null;
        editorOpen = true;
    }

    function openEditSkill(skill: SelectionAiSkill): void {
        if (!canUseSelectionAiToolbarSettings()) return;
        isNewSkill = false;
        editingSkill = skill;
        editorOpen = true;
    }

    function handleSkillSave(skill: SelectionAiSkill): void {
        if (!canUseSelectionAiToolbarSettings()) return;
        const existing = selectionAiToolbar.skills;
        let nextSkills: SelectionAiSkill[];
        if (isNewSkill) {
            nextSkills = [...existing, { ...skill, order: existing.length }];
        } else {
            nextSkills = existing.map((s) => s.id === skill.id ? skill : s);
        }
        updateSelectionAiToolbar({ skills: nextSkills });
        editorOpen = false;
        editingSkill = null;
    }

    async function handleSkillDelete(skillId: string): Promise<void> {
        if (!canUseSelectionAiToolbarSettings()) return;
        const skill = selectionAiToolbar.skills.find((s) => s.id === skillId);
        if (skill?.builtin) return;
        const confirmed = await confirmDialogBoolean({
            title: translate("ai.settings.deleteCustomSkill2"),
            content: translate("ai.settings.deleteThisCustomSkill"),
        });
        if (!confirmed) return;
        updateSelectionAiToolbar({
            skills: selectionAiToolbar.skills.filter((s) => s.id !== skillId),
        });
    }

    // Sortable 拖拽排序
    let toolbarSkillListEl: HTMLDivElement | null = $state(null);
    let menuSkillListEl: HTMLDivElement | null = $state(null);
    let disabledSkillListEl: HTMLDivElement | null = $state(null);

    let toolbarSkillSortable: Sortable | null = null;
    let menuSkillSortable: Sortable | null = null;
    let disabledSkillSortable: Sortable | null = null;

    function destroySkillSortables(): void {
        toolbarSkillSortable?.destroy();
        menuSkillSortable?.destroy();
        disabledSkillSortable?.destroy();
        toolbarSkillSortable = null;
        menuSkillSortable = null;
        disabledSkillSortable = null;
    }

    async function initSkillSortables(): Promise<void> {
        if (!canUseSelectionAiToolbarSettings()) {
            destroySkillSortables();
            return;
        }
        await tick();
        destroySkillSortables();

        toolbarSkillSortable = createSkillSortable(toolbarSkillListEl);
        menuSkillSortable = createSkillSortable(menuSkillListEl);
        disabledSkillSortable = createSkillSortable(disabledSkillListEl);
    }

    function createSkillSortable(el: HTMLDivElement | null): Sortable | null {
        if (!el || el.children.length < 2) return null;
        return new Sortable(el, {
            animation: 150,
            handle: ".shp-skill-drag-handle",
            ghostClass: "shp-skill-sortable-ghost",
            chosenClass: "shp-skill-sortable-chosen",
            dragClass: "shp-skill-sortable-drag",
            dataIdAttr: "data-skill-id",
            onEnd: handleSkillSortableEnd,
        });
    }

    function readSkillIds(el: HTMLDivElement | null): string[] {
        if (!el) return [];
        return Array.from(el.querySelectorAll<HTMLElement>("[data-skill-id]"))
            .map((node) => node.dataset.skillId)
            .filter((id): id is string => Boolean(id));
    }

    function handleSkillSortableEnd(): void {
        if (!canUseSelectionAiToolbarSettings()) return;
        const toolbarIds = readSkillIds(toolbarSkillListEl);
        const menuIds = readSkillIds(menuSkillListEl);
        const disabledIds = readSkillIds(disabledSkillListEl);
        const orderedIds = [...toolbarIds, ...menuIds, ...disabledIds];

        if (orderedIds.length === 0) return;

        const orderMap = new Map(orderedIds.map((id, index) => [id, index]));

        const nextSkills = selectionAiToolbar.skills
            .map((skill) => ({
                ...skill,
                order: orderMap.get(skill.id) ?? skill.order,
            }))
            .sort((a, b) => a.order - b.order)
            .map((skill, index) => ({ ...skill, order: index }));

        updateSelectionAiToolbar({ skills: nextSkills });
    }

    $effect(() => {
        activeSubTab;
        selectionAiToolbar.skills;
        void initSkillSortables();
    });

    onDestroy(() => destroySkillSortables());

    function toggleSkillPlacement(skillId: string): void {
        if (!canUseSelectionAiToolbarSettings()) return;
        const nextSkills = selectionAiToolbar.skills.map((s) =>
            s.id === skillId ? { ...s, placement: s.placement === "toolbar" ? "menu" as const : "toolbar" as const } : s
        );
        updateSelectionAiToolbar({ skills: nextSkills });
    }

    function handleKbSettingsChanged(): void {
        void refreshStatusAiModels();
    }

    $effect(() => {
        advancedEnabled;
        statusAiProviderId;
        statusAiModelId;
        selectionAiToolbar;
        modelOptions;
        syncSelectedModelState();
    });

    $effect(() => {
        advancedEnabled;
        void refreshStatusAiModels();
    });

    $effect(() => {
        if (!advancedEnabled) {
            editorOpen = false;
            editingSkill = null;
            isNewSkill = false;
            destroySkillSortables();
        }
    });

    onMount(() => {
        window.addEventListener(KB_SETTINGS_CHANGED_EVENT, handleKbSettingsChanged);
    });

    onDestroy(() => {
        window.removeEventListener(KB_SETTINGS_CHANGED_EVENT, handleKbSettingsChanged);
    });
</script>

{#if !advancedEnabled}
    {@const lockMeta = AI_PREMIUM_META[activeSubTab]}
    <AdvancedFeatureLock
        title={lockMeta.title}
        subtitle={lockMeta.subtitle}
        icon={lockMeta.icon}
        features={lockMeta.features}
        highlights={lockMeta.highlights}
    />
{:else if activeSubTab === "models"}
<KbSettingsPanel modelOnly />

{:else if activeSubTab === "entries"}
<a
    class="tutorial-link-card"
    href="https://glaube-ty.top/tutorials/siyuan-homepage/ai-knowledge-base/"
    target="_blank"
    rel="noopener noreferrer"
>
    <svg class="tutorial-icon" width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path d="M8 1C4.134 1 1 4.134 1 8s3.134 7 7 7 7-3.134 7-7-3.134-7-7-7zm.75 3.5h-1.5v1.5h1.5V4.5zm0 3h-1.5v5h1.5v-5z" fill="currentColor"/>
    </svg>
    <span class="tutorial-text">{translate("ai.settings.viewTheAiKnowledgeBaseGuide")}</span>
    <svg class="tutorial-arrow" width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M4 1h9v9M13 1L1 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
</a>

<SettingSection title={translate("widget.notebrain.title")}>
    <SettingRow
        title={translate("ai.settings.showChatInRightDock")}
        description={translate("ai.settings.showTheKnowledgeBaseChatInTheRightDock")}
    >
        <input
            class="b3-switch"
            type="checkbox"
            checked={aiKbDockEnabled}
            onchange={(e) => onAiKbDockEnabledChange(e.currentTarget.checked)}
        />
    </SettingRow>
    <SettingRow
        title={translate("ai.settings.showChatInANewTab")}
        description={translate("ai.settings.addAShortcutToOpenAiKnowledgeBaseInA")}
    >
        <input
            class="b3-switch"
            type="checkbox"
            checked={aiKbTabEnabled}
            onchange={(e) => onAiKbTabEnabledChange(e.currentTarget.checked)}
        />
    </SettingRow>
</SettingSection>

{:else if activeSubTab === "status"}
<SettingSection title={translate("ai.settings.aiHomepageGreeting")} premium>
    {#if !advancedEnabled}
        <div class="status-ai-vip-card">
            <div class="status-ai-vip-title">
                <span>{translate("settings.nav.aiKnowledgeBase.status")}</span>
            </div>
            <p class="status-ai-vip-desc">
                {translate("ai.settings.membershipEnablesHomepageGreetingsBasedOnYourRealDocumentActivity")}
            </p>
            <ul class="status-ai-vip-list">
                {#each statusAiVipFeatures as feature}
                    <li>
                        <SiyuanIcon name="confirm" size={13} />
                        <span>{feature}</span>
                    </li>
                {/each}
            </ul>
            <div class="status-ai-vip-cta">{translate("settings.activatePremiumUnderMembership")}</div>
        </div>
    {:else}
        <SettingRow title={translate("ai.settings.greetingModel")} description={translate("ai.settings.chooseASeparateGreetingModelThisLeavesTheChatModel")}>
            {#if modelOptionsLoading}
                <span class="model-loading">{translate("ai.settings.loadingModels")}</span>
            {:else if modelOptionsLoadError}
                <span class="model-empty">{translate("ai.settings.couldNotLoadSettingsTheModelListIsUnavailable")}</span>
            {:else if modelOptions.length === 0}
                <span class="model-empty">{translate("ai.settings.noModelsConfigured")}</span>
            {:else}
                <select
                    class="control-lg"
                    value={selectedStatusAiModelKey}
                    onchange={handleStatusAiModelSelect}
                >
                    <option value="">{translate("ai.settings.useTheGlobalDefaultModel")}</option>
                    {#each modelOptions as option (option.key)}
                        <option value={option.key}>{option.label}</option>
                    {/each}
                </select>
            {/if}
        </SettingRow>

        {#if modelOptionsLoadError}
            <div class="status-ai-panel warning">
                <SiyuanIcon name="warning" size={14} />
                <span>{translate("settings.couldNotReadAiModelSettingsCheck")}</span>
            </div>
        {:else if modelOptions.length === 0 && !modelOptionsLoading}
            <div class="status-ai-panel warning">
                <SiyuanIcon name="warning" size={14} />
                <span>{translate("ai.settings.addAProviderAndModelUnderAiCenterModelsAnd")}</span>
            </div>
        {:else if statusAiModelInvalid}
            <div class="status-ai-panel warning">
                <SiyuanIcon name="warning" size={14} />
                <span>{translate("ai.settings.theSelectedModelIsUnavailableChooseAnotherModel")}</span>
            </div>
        {/if}

        <SettingRow title={translate("ai.settings.greetingReasoningMode")} description={translate("ai.settings.allowTheModelToReasonWhenGeneratingAGreeting")}>
            <input
                class="b3-switch"
                type="checkbox"
                checked={statusAiThinkingEnabled}
                onchange={(e) => onStatusAiThinkingEnabledChange(e.currentTarget.checked)}
            />
        </SettingRow>
    {/if}
</SettingSection>

{:else if activeSubTab === "selection"}
<SettingSection title={translate("ai.settings.editorSelectionAiToolbar")} premium>
    {#if !advancedEnabled}
        <div class="status-ai-vip-card">
            <div class="status-ai-vip-title">
                <span>{translate("ai.selection.editorAiToolbar")}</span>
            </div>
            <p class="status-ai-vip-desc">
                {translate("ai.settings.membersCanAskQuestionsTranslateExplainAndEditSelectedText")}
            </p>
            <ul class="status-ai-vip-list">
                {#each [translate("ai.settings.askQuestionsAboutSelectedText"), translate("ai.settings.translateExplainAndPolishWithBuiltInSkills"), translate("ai.settings.addCustomAiSkills"), translate("ai.settings.setAModelAndParametersForEachSkill")] as feature}
                    <li>
                        <SiyuanIcon name="confirm" size={13} />
                        <span>{feature}</span>
                    </li>
                {/each}
            </ul>
            <div class="status-ai-vip-cta">{translate("settings.activatePremiumUnderMembership")}</div>
        </div>
    {:else}
    <SettingRow
        title={translate("ai.settings.enableSelectionAiToolbar")}
        description={translate("ai.settings.showAnAiActionsMenuInSiyuanSToolbarWhen")}
    >
        <input
            class="b3-switch"
            type="checkbox"
            checked={selectionAiToolbar.enabled}
            onchange={(e) => updateSelectionAiToolbar({ enabled: e.currentTarget.checked })}
        />
    </SettingRow>

    <div class="shp-skill-manager">
        <div class="shp-skill-manager-header">
            <span class="shp-skill-manager-title">{translate("ai.settings.skillManagement")}</span>
            <button
                type="button"
                class="b3-button b3-button--small b3-button--outline shp-skill-manager-add-btn"
                disabled={!selectionAiToolbar.enabled}
                onclick={openAddSkill}
            >{translate("ai.settings.addSkill2")}</button>
        </div>
        <p class="shp-skill-manager-desc">{translate("ai.settings.askAiOpensTheDockOtherSkillsGenerateOneResult")}</p>

        {#if true}
            {@const sortedSkills = [...selectionAiToolbar.skills].sort((a, b) => a.order - b.order)}
            {@const toolbarSkills = sortedSkills.filter((s) => s.enabled && s.placement === "toolbar")}
            {@const menuSkills = sortedSkills.filter((s) => s.enabled && s.placement === "menu")}
            {@const disabledSkills = sortedSkills.filter((s) => !s.enabled)}

            {#if toolbarSkills.length > 0}
            <div class="shp-skill-group">
                <span class="shp-skill-group-label">{translate("ai.settings.showInTheAiMenu")}</span>
                <div class="shp-skill-list" bind:this={toolbarSkillListEl}>
                {#each toolbarSkills as skill (skill.id)}
                    <div class="shp-skill-card" data-skill-id={skill.id}>
                        <span class="shp-skill-drag-handle" title={translate("settings.dragToReorder")}>⋮⋮</span>
                        <span class="shp-skill-card-icon" title={skill.builtin ? translate("ai.settings.builtInSkills") : translate("ai.settings.customSkills2")}>
                            {skill.builtin ? "⚡" : "✦"}
                        </span>
                        <span class="shp-skill-card-name">{getSelectionAiSkillLabel(skill)}</span>
                        {#if skill.builtin}
                            <span class="shp-skill-card-badge">{translate("ai.settings.builtIn")}</span>
                        {/if}
                        <div class="shp-skill-card-actions">
                            <button
                                type="button"
                                class="shp-skill-card-btn"
                                title={translate("ai.settings.moveToMoreSkills")}
                                disabled={!selectionAiToolbar.enabled}
                                onclick={() => toggleSkillPlacement(skill.id)}
                            >⊻</button>
                            <button
                                type="button"
                                class="shp-skill-card-btn"
                                title={translate("workspaces.habits.edit")}
                                disabled={!selectionAiToolbar.enabled}
                                onclick={() => openEditSkill(skill)}
                            >✎</button>
                            {#if !skill.builtin}
                                <button
                                    type="button"
                                    class="shp-skill-card-btn shp-skill-card-btn--danger"
                                    title={translate("common.delete")}
                                    disabled={!selectionAiToolbar.enabled}
                                    onclick={() => handleSkillDelete(skill.id)}
                                >✕</button>
                            {/if}
                            <input
                                class="b3-switch"
                                type="checkbox"
                                checked={true}
                                disabled={!selectionAiToolbar.enabled}
                                onchange={() => handleSelectionAiSkillEnabledChange(skill.id, false)}
                                title={translate("ai.settings.disable")}
                            />
                        </div>
                    </div>
                {/each}
                </div>
            </div>
        {/if}

        {#if menuSkills.length > 0}
            <div class="shp-skill-group">
                <span class="shp-skill-group-label">{translate("ai.settings.shownUnderMoreSkills")}</span>
                <div class="shp-skill-list" bind:this={menuSkillListEl}>
                {#each menuSkills as skill (skill.id)}
                    <div class="shp-skill-card" data-skill-id={skill.id}>
                        <span class="shp-skill-drag-handle" title={translate("settings.dragToReorder")}>⋮⋮</span>
                        <span class="shp-skill-card-icon" title={skill.builtin ? translate("ai.settings.builtInSkills") : translate("ai.settings.customSkills2")}>
                            {skill.builtin ? "⚡" : "✦"}
                        </span>
                        <span class="shp-skill-card-name">{getSelectionAiSkillLabel(skill)}</span>
                        {#if skill.builtin}
                            <span class="shp-skill-card-badge">{translate("ai.settings.builtIn")}</span>
                        {/if}
                        <div class="shp-skill-card-actions">
                            <button
                                type="button"
                                class="shp-skill-card-btn"
                                title={translate("ai.settings.moveToTheMainMenu")}
                                disabled={!selectionAiToolbar.enabled}
                                onclick={() => toggleSkillPlacement(skill.id)}
                            >⊻</button>
                            <button
                                type="button"
                                class="shp-skill-card-btn"
                                title={translate("workspaces.habits.edit")}
                                disabled={!selectionAiToolbar.enabled}
                                onclick={() => openEditSkill(skill)}
                            >✎</button>
                            {#if !skill.builtin}
                                <button
                                    type="button"
                                    class="shp-skill-card-btn shp-skill-card-btn--danger"
                                    title={translate("common.delete")}
                                    disabled={!selectionAiToolbar.enabled}
                                    onclick={() => handleSkillDelete(skill.id)}
                                >✕</button>
                            {/if}
                            <input
                                class="b3-switch"
                                type="checkbox"
                                checked={true}
                                disabled={!selectionAiToolbar.enabled}
                                onchange={() => handleSelectionAiSkillEnabledChange(skill.id, false)}
                                title={translate("ai.settings.disable")}
                            />
                        </div>
                    </div>
                {/each}
                </div>
            </div>
        {/if}

        {#if disabledSkills.length > 0}
            <div class="shp-skill-group">
                <span class="shp-skill-group-label shp-skill-group-label--dim">{translate("notifications.center.disabled")}</span>
                <div class="shp-skill-list" bind:this={disabledSkillListEl}>
                {#each disabledSkills as skill (skill.id)}
                    <div class="shp-skill-card shp-skill-card--disabled" data-skill-id={skill.id}>
                        <span class="shp-skill-drag-handle" title={translate("settings.dragToReorder")}>⋮⋮</span>
                        <span class="shp-skill-card-icon" title={skill.builtin ? translate("ai.settings.builtInSkills") : translate("ai.settings.customSkills2")}>
                            {skill.builtin ? "⚡" : "✦"}
                        </span>
                        <span class="shp-skill-card-name">{getSelectionAiSkillLabel(skill)}</span>
                        {#if skill.builtin}
                            <span class="shp-skill-card-badge">{translate("ai.settings.builtIn")}</span>
                        {/if}
                        <div class="shp-skill-card-actions">
                            <button
                                type="button"
                                class="shp-skill-card-btn"
                                title={translate("workspaces.habits.edit")}
                                disabled={!selectionAiToolbar.enabled}
                                onclick={() => openEditSkill(skill)}
                            >✎</button>
                            {#if !skill.builtin}
                                <button
                                    type="button"
                                    class="shp-skill-card-btn shp-skill-card-btn--danger"
                                    title={translate("common.delete")}
                                    disabled={!selectionAiToolbar.enabled}
                                    onclick={() => handleSkillDelete(skill.id)}
                                >✕</button>
                            {/if}
                            <input
                                class="b3-switch"
                                type="checkbox"
                                checked={false}
                                disabled={!selectionAiToolbar.enabled}
                                onchange={() => handleSelectionAiSkillEnabledChange(skill.id, true)}
                                title={translate("notifications.center.enable")}
                            />
                        </div>
                    </div>
                {/each}
                </div>
            </div>
        {/if}

        {#if sortedSkills.length === 0}
            <div class="shp-skill-empty">{translate("ai.settings.noSkillsYetSelectAddSkillToCreateOne")}</div>
        {/if}
        {/if}
    </div>
    {/if}
</SettingSection>
{:else if activeSubTab === "webSearch"}
    <WebSearchCenterSettingsPanel />
{:else if activeSubTab === "mcpServer"}
    <HomepageMcpServerSettingsPanel {plugin} />
{:else if activeSubTab === "workbenches"}
    <TemporaryWorkbenchSettingsPanel />
{:else if activeSubTab === "memory"}
    <MemoryCenterSettingsPanel />
{:else if activeSubTab === "automation"}
    <AutomationCenterSettingsPanel />
{/if}

{#if editorOpen}
    <SelectionAiSkillEditorDialog
        skill={editingSkill}
        onSave={handleSkillSave}
        onClose={() => { editorOpen = false; editingSkill = null; }}
    />
{/if}

<style>
    .tutorial-link-card {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
        padding: 0.65rem 0.75rem;
        border: 1px solid color-mix(in srgb, var(--b3-theme-primary) 30%, var(--b3-border-color));
        border-radius: 6px;
        background: color-mix(in srgb, var(--b3-theme-primary) 6%, var(--b3-theme-surface));
        font-size: 13px;
        color: var(--b3-theme-primary);
        text-decoration: none;
        cursor: pointer;
        transition: background 0.15s, border-color 0.15s;
    }

    .tutorial-link-card:hover {
        background: color-mix(in srgb, var(--b3-theme-primary) 12%, var(--b3-theme-surface));
        border-color: color-mix(in srgb, var(--b3-theme-primary) 50%, var(--b3-border-color));
    }

    .tutorial-icon {
        flex-shrink: 0;
    }

    .tutorial-text {
        flex: 1;
        line-height: 1.4;
    }

    .tutorial-arrow {
        flex-shrink: 0;
        opacity: 0.6;
    }

    .tutorial-link-card:hover .tutorial-arrow {
        opacity: 1;
    }

    .model-loading,
    .model-empty {
        font-size: 12px;
        color: var(--b3-theme-on-surface-light);
    }

    .status-ai-panel {
        display: flex;
        align-items: flex-start;
        gap: 0.45rem;
        margin: 0.25rem 0 0.75rem;
        padding: 0.55rem 0.65rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-surface);
        font-size: 12px;
        line-height: 1.5;
        color: var(--b3-theme-on-surface);
    }

    .status-ai-panel :global(svg) {
        margin-top: 2px;
        color: var(--b3-theme-primary);
    }

    .status-ai-panel.warning {
        border-color: color-mix(in srgb, var(--b3-theme-error) 35%, var(--b3-border-color));
        background: color-mix(in srgb, var(--b3-theme-error) 8%, var(--b3-theme-surface));
    }

    .status-ai-panel.warning :global(svg) {
        color: var(--b3-theme-error);
    }

    .status-ai-vip-card {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
        padding: 0.85rem 0.95rem;
        border: 1px solid color-mix(in srgb, var(--b3-theme-primary) 28%, var(--b3-border-color));
        border-radius: 8px;
        background: color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-surface));
        color: var(--b3-theme-on-surface);
    }

    .status-ai-vip-title {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        font-weight: 600;
        color: var(--b3-theme-primary);
    }

    .status-ai-vip-desc {
        margin: 0;
        font-size: 12px;
        line-height: 1.6;
        color: var(--b3-theme-on-surface);
    }

    .status-ai-vip-list {
        display: grid;
        gap: 0.35rem;
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: 12px;
        line-height: 1.5;
    }

    .status-ai-vip-list li {
        display: flex;
        align-items: flex-start;
        gap: 0.4rem;
    }

    .status-ai-vip-list :global(svg) {
        margin-top: 2px;
        color: var(--b3-theme-primary);
    }

    .status-ai-vip-cta {
        font-size: 12px;
        font-weight: 600;
        color: var(--b3-theme-primary);
    }

    /* 技能管理面板 */
    .shp-skill-manager {
        margin: 0.5rem 0 1rem;
    }

    .shp-skill-manager-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 0.35rem;
    }

    .shp-skill-manager-title {
        font-size: 14px;
        font-weight: 600;
        color: var(--b3-theme-on-surface);
    }

    .shp-skill-manager-add-btn {
        font-size: 12px;
        padding: 0.2rem 0.6rem;
    }

    .shp-skill-manager-desc {
        margin: 0 0 0.75rem;
        font-size: 12px;
        color: var(--b3-theme-on-surface-light);
        line-height: 1.5;
    }

    .shp-skill-group {
        margin-bottom: 0.65rem;
    }

    .shp-skill-group-label {
        display: block;
        margin-bottom: 0.35rem;
        font-size: 11px;
        font-weight: 600;
        color: var(--b3-theme-on-surface);
        text-transform: uppercase;
        letter-spacing: 0.03em;
    }

    .shp-skill-group-label--dim {
        color: var(--b3-theme-on-surface-light);
    }

    .shp-skill-card {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.4rem 0.55rem;
        margin-bottom: 0.25rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-surface);
        transition: background 0.1s;
    }

    .shp-skill-card:hover {
        background: color-mix(in srgb, var(--b3-theme-primary) 4%, var(--b3-theme-surface));
    }

    .shp-skill-card--disabled {
        opacity: 0.65;
    }

    .shp-skill-card-icon {
        flex-shrink: 0;
        font-size: 14px;
        width: 22px;
        text-align: center;
    }

    .shp-skill-card-name {
        flex: 1;
        min-width: 0;
        font-size: 13px;
        color: var(--b3-theme-on-surface);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .shp-skill-card-badge {
        flex-shrink: 0;
        padding: 0.1rem 0.35rem;
        font-size: 10px;
        border-radius: 3px;
        background: color-mix(in srgb, var(--b3-theme-primary) 12%, var(--b3-theme-surface));
        color: var(--b3-theme-primary);
        font-weight: 500;
    }

    .shp-skill-card-actions {
        display: flex;
        align-items: center;
        gap: 0.3rem;
        flex-shrink: 0;
    }

    .shp-skill-card-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border: none;
        background: none;
        color: var(--b3-theme-on-surface-light);
        cursor: pointer;
        border-radius: 4px;
        font-size: 12px;
    }

    .shp-skill-card-btn:hover {
        background: var(--b3-theme-surface-light);
        color: var(--b3-theme-on-surface);
    }

    .shp-skill-card-btn--danger:hover {
        color: var(--b3-theme-error);
    }

    .shp-skill-card-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }

    .shp-skill-card-actions .b3-switch {
        margin: 0;
    }

    .shp-skill-empty {
        padding: 1rem;
        text-align: center;
        font-size: 12px;
        color: var(--b3-theme-on-surface-light);
    }

    .shp-skill-list {
        display: flex;
        flex-direction: column;
    }

    .shp-skill-drag-handle {
        flex-shrink: 0;
        width: 16px;
        text-align: center;
        font-size: 12px;
        color: var(--b3-theme-on-surface-light);
        cursor: grab;
        user-select: none;
        letter-spacing: -1px;
    }

    .shp-skill-drag-handle:hover {
        color: var(--b3-theme-on-surface);
    }

    .shp-skill-manager :global(.shp-skill-sortable-ghost) {
        opacity: 0.4;
        border: 1px dashed var(--b3-theme-primary) !important;
        background: color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-surface)) !important;
    }

    .shp-skill-manager :global(.shp-skill-sortable-chosen .shp-skill-drag-handle) {
        color: var(--b3-theme-primary);
        cursor: grabbing;
    }
</style>
