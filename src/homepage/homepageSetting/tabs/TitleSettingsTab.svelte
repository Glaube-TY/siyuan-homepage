<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { openSiyuanEmojiPicker } from '../emojiPicker';
    import { normalizeSiyuanDocIcon } from '@/components/tools/docIcon';
    import SettingSection from '@/libs/components/SettingSection.svelte';
    import SettingRow from '@/libs/components/SettingRow.svelte';
    import PremiumMark from '@/components/utils/shared/PremiumMark.svelte';
    import SiyuanIcon from '@/components/utils/shared/SiyuanIcon.svelte';
    import StatusVariableReferenceDialog from './StatusVariableReferenceDialog.svelte';
    import {
        DEFAULT_STATS_INFO_TEXT,
        DEFAULT_STATUS_AI_PROMPT,
        MAX_STATUS_AI_MAX_CHARS,
        MIN_STATUS_AI_MAX_CHARS,
        DEFAULT_STATUS_AI_STAT_KEYS,
        HOMEPAGE_STATUS_STAT_DEFINITIONS,
        normalizeStatusAiMaxChars,
        type HomepageStatusTextMode,
        type HomepageStatusStatKey,
    } from '@/homepage/status-text-config';
    import { DEFAULT_QUICK_BUTTON_STYLE, type BannerGlassColorMode, type QuickButtonStyle } from '../config';
    import { DEFAULT_HOMEPAGE_TOP_LAYOUT, type HomepageTopLayoutModel } from '@/homepage/theme/runtime/topLayout';
    import type { StatusAiModelSummaryState } from '../types';

    const { t } = useI18n();

    let iconInputEl: HTMLInputElement | null = $state(null);
    let emojiButtonRef: HTMLButtonElement | null = $state(null);
    let showStatusVariableReference = $state(false);

    interface Props {
        tempShowTitleIcon: boolean;
        tempTitleIconType: string;
        tempTitleEmoji: string;
        tempTitleImage: string | null;
        tempTitleIconStyle: string;
        tempCustomTitleText: string;
        tempStatsText: string;
        tempStatusTextMode: HomepageStatusTextMode;
        tempStatusAiPrompt: string;
        tempStatusAiMaxChars: number;
        tempStatusAiStatKeys: HomepageStatusStatKey[];
        tempBannerEnabled: boolean;
        tempHomepageTopLayout: HomepageTopLayoutModel;
        tempQuickButtonStyle: QuickButtonStyle;
        tempBannerTitleColor: string;
        tempBannerStatusColor: string;
        tempBannerButtonColor: string;
        tempBannerGlassEnabled: boolean;
        tempBannerGlassColorMode: BannerGlassColorMode;
        tempBannerGlassColor: string;
        tempBannerGlassOpacity: number;
        tempBannerGlassBlur: number;
        statusAiAvailableModelCount?: number;
        statusAiSelectedModelLabel?: string;
        statusAiModelSummaryState?: StatusAiModelSummaryState;
        advancedEnabled?: boolean;
        onTempShowTitleIconChange: (value: boolean) => void;
        onTempTitleIconTypeChange: (value: string) => void;
        onTempTitleEmojiChange: (value: string) => void;
        onTempTitleImageChange: (value: string | null) => void;
        onTempTitleIconStyleChange: (value: string) => void;
        onTempCustomTitleTextChange: (value: string) => void;
        onTempStatsTextChange: (value: string) => void;
        onTempStatusTextModeChange: (value: HomepageStatusTextMode) => void;
        onTempStatusAiPromptChange: (value: string) => void;
        onTempStatusAiMaxCharsChange: (value: number) => void;
        onTempStatusAiStatKeysChange: (value: HomepageStatusStatKey[]) => void;
        onTempHomepageTopLayoutChange: (value: HomepageTopLayoutModel) => void;
        onTempQuickButtonStyleChange: (value: QuickButtonStyle) => void;
        onTempBannerTitleColorChange: (value: string) => void;
        onTempBannerStatusColorChange: (value: string) => void;
        onTempBannerButtonColorChange: (value: string) => void;
        onTempBannerGlassEnabledChange: (value: boolean) => void;
        onTempBannerGlassColorModeChange: (value: BannerGlassColorMode) => void;
        onTempBannerGlassColorChange: (value: string) => void;
        onTempBannerGlassOpacityChange: (value: number) => void;
        onTempBannerGlassBlurChange: (value: number) => void;
    }

    let {
        tempShowTitleIcon,
        tempTitleIconType,
        tempTitleEmoji,
        tempTitleImage,
        tempTitleIconStyle,
        tempCustomTitleText,
        tempStatsText,
        tempStatusTextMode,
        tempStatusAiPrompt,
        tempStatusAiMaxChars,
        tempStatusAiStatKeys,
        tempBannerEnabled,
        tempHomepageTopLayout,
        tempQuickButtonStyle,
        tempBannerTitleColor,
        tempBannerStatusColor,
        tempBannerButtonColor,
        tempBannerGlassEnabled,
        tempBannerGlassColorMode,
        tempBannerGlassColor,
        tempBannerGlassOpacity,
        tempBannerGlassBlur,
        statusAiAvailableModelCount = 0,
        statusAiSelectedModelLabel = "",
        statusAiModelSummaryState = "idle",
        advancedEnabled = false,
        onTempShowTitleIconChange,
        onTempTitleIconTypeChange,
        onTempTitleEmojiChange,
        onTempTitleImageChange,
        onTempTitleIconStyleChange,
        onTempCustomTitleTextChange,
        onTempStatsTextChange,
        onTempStatusTextModeChange,
        onTempStatusAiPromptChange,
        onTempStatusAiMaxCharsChange,
        onTempStatusAiStatKeysChange,
        onTempHomepageTopLayoutChange,
        onTempQuickButtonStyleChange,
        onTempBannerTitleColorChange,
        onTempBannerStatusColorChange,
        onTempBannerButtonColorChange,
        onTempBannerGlassEnabledChange,
        onTempBannerGlassColorModeChange,
        onTempBannerGlassColorChange,
        onTempBannerGlassOpacityChange,
        onTempBannerGlassBlurChange
    }: Props = $props();

    const effectiveTopLayoutForSettings = $derived(
        advancedEnabled ? tempHomepageTopLayout : DEFAULT_HOMEPAGE_TOP_LAYOUT,
    );
    const effectiveQuickButtonStyleForSettings = $derived(
        advancedEnabled ? tempQuickButtonStyle : DEFAULT_QUICK_BUTTON_STYLE,
    );

    const statusStatGroups = [
        { key: "time_notes", label: t("settings.timeAndNotes") },
        { key: "structure", label: t("settings.contentStructure") },
        { key: "tasks", label: t("settings.tasks") },
    ] as const;

    function updateTopLayout(patch: Partial<HomepageTopLayoutModel>): void {
        onTempHomepageTopLayoutChange({ ...tempHomepageTopLayout, ...patch });
    }

    function setStatusStatSelected(key: HomepageStatusStatKey, selected: boolean): void {
        const next = new Set(tempStatusAiStatKeys);
        selected ? next.add(key) : next.delete(key);
        onTempStatusAiStatKeysChange(HOMEPAGE_STATUS_STAT_DEFINITIONS.map((item) => item.key).filter((item) => next.has(item)));
    }

    function selectStatusTextMode(mode: HomepageStatusTextMode) {
        if (mode === "ai" && !advancedEnabled) return;
        onTempStatusTextModeChange(mode);
    }

    function handleStatusAiMaxCharsInput(event: Event) {
        const value = Number((event.currentTarget as HTMLInputElement).value);
        onTempStatusAiMaxCharsChange(normalizeStatusAiMaxChars(value));
    }

    function handleEmojiSelect() {
        if (emojiButtonRef) {
            openSiyuanEmojiPicker(emojiButtonRef, (emoji) => {
                onTempTitleEmojiChange(emoji);
            });
        }
    }

    function handleIconImageSelect(event: Event) {
        const input = event.target as HTMLInputElement;
        if (input.files && input.files.length > 0) {
            const file = input.files[0];
            const reader = new FileReader();

            reader.onload = function (e) {
                onTempTitleImageChange(e.target?.result as string);
            };

            reader.readAsDataURL(file);
        }
    }
</script>

<SettingSection title={t("settings.titleIcon")} focusKey="title">
    <SettingRow settingId="homepage.title.icon-enabled" title={t("settings.showTitleIcon")} description={t("settings.showAnIconNextToTheHomepage")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={tempShowTitleIcon}
            onchange={(e) => onTempShowTitleIconChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>

    {#if tempShowTitleIcon}
        <SettingRow settingId="homepage.title.icon-type" title={t("settings.iconType")} description={t("settings.chooseAnEmojiOrCustomImage")}>
            <select
                class="control-sm"
                value={tempTitleIconType}
                onchange={(e) => onTempTitleIconTypeChange((e.currentTarget as HTMLSelectElement).value)}
            >
                <option value="emoji">{t("settings.emoji")}</option>
                <option value="image">{t("settings.image")}</option>
            </select>
        </SettingRow>

        {#if tempTitleIconType === "emoji"}
            <SettingRow settingId="homepage.title.emoji" title={t("settings.chooseEmoji")} description={t("settings.chooseAHomepageTitleIcon")}>
                <button
                    type="button"
                    class="emoji-display-btn"
                    bind:this={emojiButtonRef}
                    onclick={handleEmojiSelect}
                    aria-label={t("settings.chooseEmoji")}
                >
                    {normalizeSiyuanDocIcon(tempTitleEmoji) || "😊"}
                </button>
            </SettingRow>
        {:else if tempTitleIconType === "image"}
            <SettingRow settingId="homepage.title.image" title={t("settings.chooseImage")} description={t("settings.chooseALocalIconImage")}>
                <button
                    onclick={() => iconInputEl?.click()}
                    class="file-action-btn"
                >
                    <SiyuanIcon name="folder" size={14} />
                </button>
                <input
                    type="file"
                    accept="image/*"
                    bind:this={iconInputEl}
                    onchange={handleIconImageSelect}
                    style="display:none;"
                />
            </SettingRow>

            {#if tempTitleImage}
                <SettingRow settingId="homepage.title.icon-style" title={t("settings.iconShape")} description={t("settings.setTheShapeOfTheIcon")}>
                    <img
                        src={tempTitleImage}
                        alt={t("settings.preview")}
                        class="icon-preview-small"
                        style="border-radius: {tempTitleIconStyle === 'square' ? '0%' : tempTitleIconStyle === 'round' ? '20%' : '50%'};"
                    />
                    <select
                        class="control-sm"
                        value={tempTitleIconStyle}
                        onchange={(e) => onTempTitleIconStyleChange((e.currentTarget as HTMLSelectElement).value)}
                    >
                        <option value="square">{t("settings.square")}</option>
                        <option value="round">{t("settings.rounded")}</option>
                        <option value="circle">{t("settings.circle")}</option>
                    </select>
                </SettingRow>
            {/if}
        {/if}
    {/if}
</SettingSection>

<SettingSection title={t("settings.titleText")}>
    <SettingRow settingId="homepage.title.text" title={t("settings.customTitle")} description={t("settings.setTheHomepageTitle")}>
        <input
            type="text"
            class="control-full"
            value={tempCustomTitleText}
            oninput={(e) => onTempCustomTitleTextChange((e.currentTarget as HTMLInputElement).value)}
            placeholder={t("settings.eGMyHomepage")}
        />
    </SettingRow>
</SettingSection>

<SettingSection title={t("settings.headerLayout")} premium>
    {#if !advancedEnabled}
        <div class="title-appearance-vip-note">
            <span>{t("settings.defaultLayoutButtonStyleAndGlassApply")}</span>
        </div>
    {/if}

    <SettingRow title={t("settings.headerArrangement")} description={t("settings.chooseHowToArrangeTheTitleStatus")}>
        <select class="control-sm" value={effectiveTopLayoutForSettings.contentLayout} disabled={!advancedEnabled} onchange={(e) => updateTopLayout({ contentLayout: (e.currentTarget as HTMLSelectElement).value as HomepageTopLayoutModel['contentLayout'] })}>
            <option value="split">{t("settings.splitColumns")}</option>
            <option value="inline">{t("settings.singleRow")}</option>
            <option value="stacked">{t("settings.verticalStack")}</option>
        </select>
    </SettingRow>

    <SettingRow title={t("settings.bannerPosition")} description={t("settings.placeTheBannerAboveOrBelowThe")}>
        <select class="control-sm" value={effectiveTopLayoutForSettings.bannerPosition} disabled={!advancedEnabled || !tempBannerEnabled || tempHomepageTopLayout.bannerContent === 'all'} onchange={(e) => updateTopLayout({ bannerPosition: (e.currentTarget as HTMLSelectElement).value as HomepageTopLayoutModel['bannerPosition'] })}>
            <option value="before">{t("settings.aboveHeader")}</option>
            <option value="after">{t("settings.belowHeader")}</option>
        </select>
    </SettingRow>

    <SettingRow title={t("settings.contentOrder")} description={t("settings.swapTheTitleAndStatusWithThe")}>
        <select class="control-sm" value={effectiveTopLayoutForSettings.primaryPosition} disabled={!advancedEnabled} onchange={(e) => updateTopLayout({ primaryPosition: (e.currentTarget as HTMLSelectElement).value as HomepageTopLayoutModel['primaryPosition'] })}>
            <option value="content-first">{t("settings.titleFirst")}</option>
            <option value="actions-first">{t("settings.buttonsFirst")}</option>
        </select>
    </SettingRow>

    <SettingRow title={t("settings.bannerContent")} description={!tempBannerEnabled ? t("settings.availableWhenTheBannerIsEnabled") : t("settings.placeTheHeaderOverTheBannerImage")}>
        <select class="control-sm" value={effectiveTopLayoutForSettings.bannerContent} disabled={!advancedEnabled || !tempBannerEnabled} onchange={(e) => updateTopLayout({ bannerContent: (e.currentTarget as HTMLSelectElement).value as HomepageTopLayoutModel['bannerContent'] })}>
            <option value="none">{t("settings.imageOnly")}</option>
            <option value="all">{t("settings.includeHeader")}</option>
        </select>
    </SettingRow>

    <SettingRow settingId="homepage.title.align" title={t("settings.contentAlignment")} description={t("settings.alignTheTitleStatusAndQuickButtons")}>
        <select class="control-sm" value={effectiveTopLayoutForSettings.align} disabled={!advancedEnabled} onchange={(e) => updateTopLayout({ align: (e.currentTarget as HTMLSelectElement).value as HomepageTopLayoutModel['align'] })}>
            <option value="left">{t("settings.left")}</option>
            <option value="center">{t("settings.center")}</option>
            <option value="right">{t("settings.right")}</option>
        </select>
    </SettingRow>

    <SettingRow settingId="homepage.title.quick-button-style" title={t("settings.quickButtonStyle")} description={!advancedEnabled ? t("settings.usingTheDefaultButtonStyle") : t("settings.appliesToHomepageHeaderButtons")}>
        <select
            class="control-sm"
            value={effectiveQuickButtonStyleForSettings}
            disabled={!advancedEnabled}
            onchange={(e) => onTempQuickButtonStyleChange((e.currentTarget as HTMLSelectElement).value as QuickButtonStyle)}
        >
            <option value="default">{t("settings.default")}</option>
            <option value="flat">{t("settings.flat")}</option>
            <option value="glass">{t("settings.glass")}</option>
        </select>
    </SettingRow>

    {#if tempBannerEnabled && tempHomepageTopLayout.bannerContent === "all"}
        <SettingRow settingId="homepage.title.banner-title-color" title={t("settings.bannerTitleColor")} description={t("settings.usedWhenTheTitleIsOnThe")}>
            <input
                type="color"
                class="banner-color-input"
                value={tempBannerTitleColor}
                disabled={!advancedEnabled}
                oninput={(e) => onTempBannerTitleColorChange((e.currentTarget as HTMLInputElement).value)}
            />
        </SettingRow>

        <SettingRow settingId="homepage.title.banner-status-color" title={t("settings.bannerStatusColor")} description={t("settings.usedWhenTheStatusIsOnThe")}>
            <input
                type="color"
                class="banner-color-input"
                value={tempBannerStatusColor}
                disabled={!advancedEnabled}
                oninput={(e) => onTempBannerStatusColorChange((e.currentTarget as HTMLInputElement).value)}
            />
        </SettingRow>

        <SettingRow settingId="homepage.title.banner-button-color" title={t("settings.bannerButtonColor")} description={t("settings.colorOfQuickButtonTextAndIcons")}>
            <input
                type="color"
                class="banner-color-input"
                value={tempBannerButtonColor}
                disabled={!advancedEnabled}
                oninput={(e) => onTempBannerButtonColorChange((e.currentTarget as HTMLInputElement).value)}
            />
        </SettingRow>

        <SettingRow settingId="homepage.title.glass-enabled" title={t("settings.bannerGlass")} description={!advancedEnabled ? t("settings.theGlassLayerIsOff") : t("settings.tintAndBlurTheFullBannerWhen")}>
            <input
                type="checkbox"
                class="b3-switch fn__flex-center"
                checked={tempBannerGlassEnabled}
                disabled={!advancedEnabled}
                onchange={(e) => onTempBannerGlassEnabledChange((e.currentTarget as HTMLInputElement).checked)}
            />
        </SettingRow>

        {#if tempBannerGlassEnabled}
            <SettingRow settingId="homepage.title.glass-color-source" title={t("settings.glassColorSource")} description={t("settings.useAThemeColorOrChooseA")}>
                <select
                    class="control-sm"
                    value={tempBannerGlassColorMode}
                    disabled={!advancedEnabled}
                    onchange={(e) => onTempBannerGlassColorModeChange((e.currentTarget as HTMLSelectElement).value as BannerGlassColorMode)}
                >
                    <option value="theme">{t("settings.useSiyuanTheme")}</option>
                    <option value="custom">{t("mobile.customColor")}</option>
                </select>
            </SettingRow>

            {#if tempBannerGlassColorMode === "custom"}
                <SettingRow settingId="homepage.title.glass-color" title={t("settings.glassColor")} description={t("settings.setTheGlassTint")}>
                    <input
                        type="color"
                        class="banner-color-input"
                        value={tempBannerGlassColor}
                        disabled={!advancedEnabled}
                        oninput={(e) => onTempBannerGlassColorChange((e.currentTarget as HTMLInputElement).value)}
                    />
                </SettingRow>
            {/if}

            <SettingRow settingId="homepage.title.glass-opacity" title={t("settings.glassOpacity")} description={`${tempBannerGlassOpacity}%`}>
                <input
                    type="range"
                    class="banner-range-input"
                    min="0"
                    max="80"
                    step="1"
                    value={tempBannerGlassOpacity}
                    disabled={!advancedEnabled}
                    oninput={(e) => onTempBannerGlassOpacityChange(Number((e.currentTarget as HTMLInputElement).value))}
                />
            </SettingRow>

            <SettingRow settingId="homepage.title.glass-blur" title={t("settings.blurStrength")} description={`${tempBannerGlassBlur}px`}>
                <input
                    type="range"
                    class="banner-range-input"
                    min="0"
                    max="40"
                    step="1"
                    value={tempBannerGlassBlur}
                    disabled={!advancedEnabled}
                    oninput={(e) => onTempBannerGlassBlurChange(Number((e.currentTarget as HTMLInputElement).value))}
                />
            </SettingRow>
        {/if}
    {/if}
</SettingSection>

<SettingSection title={t("settings.statusText")} focusKey="status">
    <SettingRow settingId="homepage.status.mode" title={t("settings.statusTextSource")} description={t("settings.chooseHowTheStatusBelowTheHomepage")}>
        <div class="status-mode-switch">
            <button
                type="button"
                class:selected={tempStatusTextMode === "custom"}
                onclick={() => selectStatusTextMode("custom")}
            >
                {t("mobile.custom")}
            </button>
            <button
                type="button"
                class:selected={tempStatusTextMode === "ai"}
                disabled={!advancedEnabled}
                onclick={() => selectStatusTextMode("ai")}
            >
                <span>{t("settings.aiGenerated")}</span>
                <PremiumMark size={12} />
            </button>
        </div>
    </SettingRow>

    {#if tempStatusTextMode === "custom"}
        <SettingRow settingId="homepage.status.text" title={t("settings.customStatusText")} description={t("settings.youCanInsertVariables")}>
            <div class="status-secondary-actions">
                <button type="button" title={t("settings.showAvailableStatusVariables")} aria-label={t("settings.showAvailableStatusVariables")} onclick={() => showStatusVariableReference = true}>{t("settings.viewVariables")}</button>
                <button type="button" title={t("settings.resetStatusText")} aria-label={t("settings.resetStatusText")} onclick={() => onTempStatsTextChange(DEFAULT_STATS_INFO_TEXT)}>{t("settings.resetToDefault")}</button>
            </div>
        </SettingRow>
        <textarea
            class="stats-textarea"
            rows="4"
            value={tempStatsText}
            oninput={(e) => onTempStatsTextChange((e.currentTarget as HTMLTextAreaElement).value)}
            placeholder={t("settings.enterCustomStatusText")}
        ></textarea>
        <p class="stats-index-hint">{t("settings.buildTheStatisticsIndexForDocumentBlock")}</p>
    {:else if !advancedEnabled}
        <div class="status-ai-vip-card">
            <div class="status-ai-vip-title">
                <span>{t("settings.aiGeneratedStatusText")}</span>
            </div>
            <p class="status-ai-vip-desc">
                {t("settings.generateAStatusFromNoteAndTask")}
            </p>
            <div class="status-ai-vip-cta">{t("settings.activatePremiumUnderMembership")}</div>
        </div>
    {:else}
        <SettingRow settingId="homepage.status.prompt" title={t("settings.generationPrompt")} description={t("settings.setTheToneAndFormatOfThe")} premium>
            <div class="ai-prompt-control">
                <textarea
                    class="ai-prompt-textarea control-full"
                    rows="4"
                    value={tempStatusAiPrompt}
                    oninput={(e) => onTempStatusAiPromptChange((e.currentTarget as HTMLTextAreaElement).value)}
                    placeholder={t("settings.eGBriefAndWarmLikeA")}
                ></textarea>
                <button type="button" class="status-secondary-button" title={t("settings.resetAiPrompt")} aria-label={t("settings.resetAiPrompt")} onclick={() => onTempStatusAiPromptChange(DEFAULT_STATUS_AI_PROMPT)}>{t("settings.resetPrompt")}</button>
            </div>
        </SettingRow>
        <div class="status-stat-selector">
            <div class="status-stat-selector-header">
                <div>
                    <strong>{t("settings.statisticsSentToAi")} <PremiumMark size={12} /></strong>
                    <span>{t("settings.selected")} {tempStatusAiStatKeys.length} {t("settings.items")}</span>
                </div>
                <div class="status-stat-actions">
                    <button type="button" onclick={() => onTempStatusAiStatKeysChange(HOMEPAGE_STATUS_STAT_DEFINITIONS.map((item) => item.key))}>{t("settings.selectAll")}</button>
                    <button type="button" onclick={() => onTempStatusAiStatKeysChange([])}>{t("settings.clear")}</button>
                    <button type="button" onclick={() => onTempStatusAiStatKeysChange([...DEFAULT_STATUS_AI_STAT_KEYS])}>{t("settings.resetToDefault")}</button>
                </div>
            </div>
            <div class="status-stat-groups">
                {#each statusStatGroups as group}
                    <fieldset>
                        <legend>{group.label}</legend>
                        <div class="status-stat-options">
                            {#each HOMEPAGE_STATUS_STAT_DEFINITIONS.filter((item) => item.group === group.key) as item}
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={tempStatusAiStatKeys.includes(item.key)}
                                        onchange={(event) => setStatusStatSelected(item.key, (event.currentTarget as HTMLInputElement).checked)}
                                    />
                                    <span>{t(item.labelKey)}</span>
                                </label>
                            {/each}
                        </div>
                    </fieldset>
                {/each}
            </div>
            <p>{t("settings.theRequestOnlyIncludesTheSelectedStatistics")}</p>
        </div>
        <SettingRow settingId="homepage.status.max-chars" title={t("settings.characterLimit")} description={t("settings.setTheDisplayedLengthToCharacters", { min: MIN_STATUS_AI_MAX_CHARS, max: MAX_STATUS_AI_MAX_CHARS })} premium>
            <input
                type="number"
                class="control-sm"
                min={MIN_STATUS_AI_MAX_CHARS}
                max={MAX_STATUS_AI_MAX_CHARS}
                value={tempStatusAiMaxChars}
                oninput={handleStatusAiMaxCharsInput}
                onblur={handleStatusAiMaxCharsInput}
            />
        </SettingRow>

        <div class="status-ai-notes">
            {#if statusAiModelSummaryState === "idle" || statusAiModelSummaryState === "loading"}
                <div class="status-ai-note">
                    <SiyuanIcon name="refresh" size={14} />
                    <span>{t("settings.loadingModelSettings")}</span>
                </div>
            {:else if statusAiModelSummaryState === "error"}
                <div class="status-ai-note warning">
                    <SiyuanIcon name="warning" size={14} />
                    <span>{t("settings.couldNotReadAiModelSettingsCheck")}</span>
                </div>
            {:else if statusAiModelSummaryState === "ready" && statusAiAvailableModelCount <= 0}
                <div class="status-ai-note warning">
                    <SiyuanIcon name="warning" size={14} />
                    <span>{t("settings.addAModelUnderAiCenterModels")}</span>
                </div>
            {:else if statusAiSelectedModelLabel}
                <div class="status-ai-note">
                    <SiyuanIcon name="settings" size={14} />
                    <span>{t("settings.currentModel")}{statusAiSelectedModelLabel}</span>
                </div>
            {:else}
                <div class="status-ai-note">
                    <SiyuanIcon name="settings" size={14} />
                    <span>{t("settings.chooseAModelInAiCenter")}</span>
                </div>
            {/if}
            <div class="status-ai-note">
                <SiyuanIcon name="overview" size={14} />
                <span>{t("settings.aiGeneratesStatusTextFromStatisticsNote")}</span>
            </div>
        </div>
    {/if}
</SettingSection>

{#if showStatusVariableReference}
    <StatusVariableReferenceDialog onClose={() => showStatusVariableReference = false} />
{/if}

<style>
    .emoji-display-btn {
        width: 40px;
        height: 40px;
        font-size: 24px;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-surface);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s ease;
    }
    .emoji-display-btn:hover {
        background: var(--b3-list-hover);
        border-color: var(--b3-theme-primary);
    }
    .icon-preview-small {
        width: 32px;
        height: 32px;
        object-fit: cover;
    }
    .banner-color-input {
        width: 40px;
        height: 28px;
        padding: 0;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: transparent;
        cursor: pointer;
    }
    .banner-range-input {
        width: min(220px, 100%);
        accent-color: var(--b3-theme-primary);
    }
    .title-appearance-vip-note {
        display: flex;
        align-items: flex-start;
        gap: 0.45rem;
        margin-bottom: 0.75rem;
        padding: 0.6rem 0.7rem;
        border: 1px solid color-mix(in srgb, var(--b3-theme-primary) 28%, var(--b3-border-color));
        border-radius: 6px;
        background: color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-surface));
        color: var(--b3-theme-on-surface);
        font-size: 12px;
        line-height: 1.5;
    }
    .title-appearance-vip-note :global(svg) {
        flex: 0 0 auto;
        margin-top: 2px;
        color: var(--b3-theme-primary);
    }
    .status-secondary-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.45rem; }
    .status-secondary-actions button, .status-secondary-button { padding: 0.35rem 0.65rem; border: 1px solid var(--b3-border-color); border-radius: 5px; background: var(--b3-theme-surface); color: var(--b3-theme-on-surface); font-size: 12px; cursor: pointer; }
    .status-secondary-actions button:hover, .status-secondary-button:hover { border-color: var(--b3-theme-primary); color: var(--b3-theme-primary); background: var(--b3-list-hover); }
    .stats-textarea {
        width: 100%;
        margin-top: 0.5rem;
        padding: 0.75rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-background);
        color: var(--b3-theme-on-surface);
        font-size: 14px;
        resize: vertical;
    }
    .stats-index-hint { margin: 0.4rem 0 0; color: var(--b3-theme-on-surface-light); font-size: 11px; line-height: 1.5; }
    .ai-prompt-control { display: flex; width: 100%; flex-direction: column; align-items: flex-end; gap: 0.45rem; }
    .status-mode-switch {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.5rem;
        width: 100%;
    }
    .status-mode-switch button {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        min-height: 32px;
        padding: 0 0.75rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-surface);
        color: var(--b3-theme-on-surface);
        cursor: pointer;
        font-size: 13px;
        transition: all 0.2s ease;
    }
    .status-mode-switch button:hover:not(:disabled),
    .status-mode-switch button.selected {
        border-color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 10%, var(--b3-theme-surface));
        color: var(--b3-theme-primary);
    }
    .status-mode-switch button:disabled {
        cursor: not-allowed;
        opacity: 0.55;
    }
    .ai-prompt-textarea {
        min-height: 96px;
        padding: 0.65rem 0.75rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-background);
        color: var(--b3-theme-on-surface);
        font-size: 14px;
        line-height: 1.5;
        resize: vertical;
        box-sizing: border-box;
    }
    .status-ai-notes {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin-top: 0.75rem;
    }
    .status-stat-selector { margin-top: 0.75rem; padding: 0.75rem; border: 1px solid var(--b3-border-color); border-radius: 8px; }
    .status-stat-selector-header, .status-stat-selector-header > div, .status-stat-actions { display: flex; align-items: center; gap: 0.5rem; }
    .status-stat-selector-header { justify-content: space-between; flex-wrap: wrap; }
    .status-stat-selector-header span, .status-stat-selector p { font-size: 12px; color: var(--b3-theme-on-surface-light); }
    .status-stat-actions button { border: 1px solid var(--b3-border-color); border-radius: 5px; padding: 0.25rem 0.5rem; background: var(--b3-theme-surface); color: var(--b3-theme-on-surface); cursor: pointer; }
    .status-stat-groups { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.65rem; margin-top: 0.75rem; }
    .status-stat-groups fieldset { min-width: 0; margin: 0; padding: 0.5rem; border: 1px solid var(--b3-border-color); border-radius: 6px; }
    .status-stat-groups legend { padding: 0 0.25rem; font-size: 12px; font-weight: 600; }
    .status-stat-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.35rem; }
    .status-stat-options label { display: flex; align-items: center; gap: 0.3rem; min-width: 0; font-size: 12px; cursor: pointer; }
    .status-stat-options input { accent-color: var(--b3-theme-primary); }
    @media (max-width: 760px) { .status-stat-groups { grid-template-columns: 1fr; } }
    .status-ai-note {
        display: flex;
        align-items: flex-start;
        gap: 0.45rem;
        padding: 0.55rem 0.65rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-surface);
        color: var(--b3-theme-on-surface);
        font-size: 12px;
        line-height: 1.5;
    }
    .status-ai-note :global(svg) {
        margin-top: 2px;
        color: var(--b3-theme-primary);
    }
    .status-ai-note.warning {
        border-color: color-mix(in srgb, var(--b3-theme-error) 35%, var(--b3-border-color));
        background: color-mix(in srgb, var(--b3-theme-error) 8%, var(--b3-theme-surface));
    }
    .status-ai-note.warning :global(svg) {
        color: var(--b3-theme-error);
    }
    .status-ai-vip-card {
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
        margin-top: 0.75rem;
        padding: 0.8rem 0.9rem;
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
    .status-ai-vip-cta {
        font-size: 12px;
        font-weight: 600;
        color: var(--b3-theme-primary);
    }
</style>
