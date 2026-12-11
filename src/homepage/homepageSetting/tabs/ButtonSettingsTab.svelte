<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy, onMount, tick } from 'svelte';
    import Sortable from 'sortablejs';
    import type { ButtonItem, ButtonSettingsActions } from '../types';
    import { displayShortcut, eventToShortcutString } from '../../header/quick-button';
    import { isCoreButton, getButtonActionMeta } from '../buttonSettings';
    import { getButtonDisplayLabel } from "../../buttonRegistry";
    import SettingSection from '@/libs/components/SettingSection.svelte';
    import SettingRow from '@/libs/components/SettingRow.svelte';
    import PremiumMark from '@/components/utils/shared/PremiumMark.svelte';
    import SiyuanIcon from '@/components/utils/shared/SiyuanIcon.svelte';

    const { t } = useI18n();

    interface Props {
        buttonsList: ButtonItem[];
        selectedButton: ButtonItem | null;
        actions: ButtonSettingsActions;
    }

    let {
        buttonsList,
        selectedButton,
        actions
    }: Props = $props();

    let currentLabel = $derived(selectedButton?.label ?? "");
    let isCapturingShortcut = $state(false);
    let shortcutInputEl: HTMLInputElement | null = $state(null);
    let buttonsListEl: HTMLDivElement | null = $state(null);
    let sortable: Sortable | null = null;

    let selectedButtonMeta = $derived(selectedButton ? getButtonActionMeta(selectedButton, t) : null);
    let selectedIsCore = $derived(selectedButton ? isCoreButton(selectedButton) : false);

    onMount(() => {
        void initSortable();
    });

    onDestroy(() => {
        sortable?.destroy();
        sortable = null;
    });

    async function initSortable() {
        await tick();
        if (!buttonsListEl || sortable) return;

        sortable = new Sortable(buttonsListEl, {
            animation: 150,
            handle: '.button-drag-handle',
            draggable: '.button-list-item',
            ghostClass: 'button-sortable-ghost',
            chosenClass: 'button-sortable-chosen',
            dragClass: 'button-sortable-drag',
            onEnd: (event) => {
                const { oldIndex, newIndex } = event;
                if (typeof oldIndex !== 'number' || typeof newIndex !== 'number' || oldIndex === newIndex) return;
                actions.onReorderButtons(oldIndex, newIndex);
            },
        });
    }

    function handleShortcutKeydown(e: KeyboardEvent) {
        if (!isCapturingShortcut) return;

        e.preventDefault();
        e.stopPropagation();

        const result = eventToShortcutString(e);

        // Escape 取消捕获
        if (e.key === "Escape") {
            isCapturingShortcut = false;
            return;
        }

        // Backspace/Delete 清空
        if (result === "__CLEAR__") {
            actions.onUpdateButtonShortcut("");
            isCapturingShortcut = false;
            return;
        }

        // 有效快捷键
        if (result) {
            actions.onUpdateButtonShortcut(result);
            isCapturingShortcut = false;
        }
    }

    function startCapturing() {
        isCapturingShortcut = true;
        shortcutInputEl?.focus();
    }

    function stopCapturing() {
        isCapturingShortcut = false;
    }
</script>

<!-- 上层：说明区域 -->
<SettingSection>
    <div class="button-settings-intro">
        <p class="intro-text">{t("settings.dragButtonsToReorderTurnAnItem")}</p>
    </div>
</SettingSection>

<style>
    .button-list-item:focus {
        outline: 2px solid var(--b3-theme-primary, Highlight);
        outline-offset: -2px;
    }

    .builtin-info-card {
        padding: 1rem;
        background: var(--b3-theme-surface);
        border: 1px solid var(--b3-border-color);
        border-radius: 8px;
        margin-top: 0.5rem;
    }

    .builtin-info-header {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.5rem;
    }

    .builtin-info-title {
        font-size: 15px;
        font-weight: 600;
        color: var(--b3-theme-on-surface);
    }

    .builtin-info-badge {
        font-size: 11px;
        padding: 2px 8px;
        border-radius: 12px;
        background: var(--b3-theme-primary-light);
        color: var(--b3-theme-primary);
        font-weight: 500;
    }

    .builtin-lock-tip {
        font-size: 13px;
        color: var(--b3-theme-on-surface-light);
        margin: 0 0 0.75rem;
        padding: 0.5rem 0.75rem;
        background: var(--b3-theme-surface);
        border-left: 3px solid var(--b3-theme-primary);
        border-radius: 0 4px 4px 0;
    }

    .builtin-info-desc {
        font-size: 13px;
        color: var(--b3-theme-on-surface);
        line-height: 1.6;
        margin: 0 0 0.75rem;
    }

    .builtin-info-section {
        margin-top: 0.75rem;
    }

    .builtin-info-section-title {
        font-size: 13px;
        font-weight: 600;
        color: var(--b3-theme-on-surface);
        margin: 0 0 0.5rem;
    }

    .builtin-info-list {
        list-style: disc;
        padding-left: 1.25rem;
        margin: 0;
    }

    .builtin-info-list li {
        font-size: 13px;
        color: var(--b3-theme-on-surface-light);
        line-height: 1.6;
        margin-bottom: 0.25rem;
    }

    .builtin-info-source {
        font-size: 13px;
        color: var(--b3-theme-on-surface-light);
        line-height: 1.6;
        margin: 0;
        padding: 0.5rem 0.75rem;
        background: var(--b3-theme-surface);
        border-radius: 4px;
        border: 1px dashed var(--b3-border-color);
    }

    .builtin-info-source a {
        color: var(--b3-theme-primary);
        text-decoration: none;
    }

    .builtin-info-source a:hover {
        text-decoration: underline;
    }
</style>

<!-- 下层：按钮管理器 -->
<SettingSection title={t("settings.manageQuickButtons")} focusKey="buttons">
    <div class="buttons-editor">
        <!-- 左栏：按钮列表 -->
        <div class="buttons-list-panel">
            <div class="buttons-list" bind:this={buttonsListEl}>
                {#each buttonsList as item (item.id)}
                    {@const label = getButtonDisplayLabel(item, t)}
                    <div
                        class="button-list-item"
                        class:active={selectedButton?.id === item.id}
                        data-button-id={item.id}
                        data-homepage-setting-title={label}
                        tabindex="-1"
                    >
                        <button
                            type="button"
                            class="button-drag-handle"
                            title={t("settings.dragToReorder")}
                            aria-label={t("settings.dragToReorder2", { button: label })}
                        >
                            <SiyuanIcon name="drag" size={14} />
                        </button>
                        <button
                            type="button"
                            class="button-select"
                            onclick={() => actions.onSelectButton(item)}
                            aria-label={t("settings.select", { button: label })}
                        >
                            {#if getButtonActionMeta(item)?.icon}
                                <SiyuanIcon name={getButtonActionMeta(item)!.icon} size={15} />
                            {/if}
                            <span class="button-name">
                                {label}
                                {#if getButtonActionMeta(item)?.requiresAdvanced}<PremiumMark />{/if}
                            </span>
                        </button>
                        <input
                            type="checkbox"
                            class="b3-switch fn__flex-center"
                            checked={item.checked}
                            onchange={(e) => actions.onToggleButtonChecked(item.id, (e.currentTarget as HTMLInputElement).checked)}
                            aria-label={t(item.checked ? "settings.button.moveToMore" : "settings.button.showOnBar", { button: label })}
                        />
                    </div>
                {/each}
            </div>
            <button
                class="add-button"
                onclick={actions.onAddNewButton}
            >
                <span class="add-icon">+</span>
                <span>{t("settings.addButton")}</span>
            </button>
        </div>

        <!-- 右栏：按钮详情 -->
        <div class="button-detail-panel">
            {#if selectedButton}
                <div class="detail-header">
                    <h4 class="detail-title">{t("settings.editing")}{selectedButton.label}</h4>
                </div>

                {#if selectedIsCore}
                    <div class="builtin-info-card">
                        <div class="builtin-info-header">
                            {#if selectedButtonMeta?.icon}
                                <SiyuanIcon name={selectedButtonMeta.icon} size={18} />
                            {/if}
                            <span class="builtin-info-title">
                                {getButtonDisplayLabel(selectedButton, t)}
                                {#if selectedButtonMeta?.requiresAdvanced}<PremiumMark />{/if}
                            </span>
                            <span class="builtin-info-badge">{selectedButtonMeta?.badge ?? t("settings.builtInAction")}</span>
                        </div>
                        <p class="builtin-lock-tip">{t("settings.youCanReorderThisButtonOrMove")}</p>
                        <p class="builtin-info-desc">{selectedButtonMeta?.description ?? t("settings.youCanPlaceThisBuiltInAction")}</p>
                        {#if selectedButtonMeta?.sourceText}
                            <div class="builtin-info-section">
                                <p class="builtin-info-source">
                                    {selectedButtonMeta.sourceText}
                                    {#if selectedButtonMeta.sourceName && selectedButtonMeta.sourceUrl}
                                        <a href={selectedButtonMeta.sourceUrl} target="_blank" rel="noopener noreferrer">{selectedButtonMeta.sourceName}</a>
                                    {/if}
                                </p>
                            </div>
                        {/if}
                        {#if selectedButtonMeta?.usage}
                            <div class="builtin-info-section">
                                <h5 class="builtin-info-section-title">{t("settings.usage")}</h5>
                                <ul class="builtin-info-list">
                                    {#each selectedButtonMeta.usage as item}
                                        <li>{item}</li>
                                    {/each}
                                </ul>
                            </div>
                        {/if}
                        {#if selectedButtonMeta?.safety}
                            <div class="builtin-info-section">
                                <h5 class="builtin-info-section-title">{t("settings.safeguards")}</h5>
                                <ul class="builtin-info-list">
                                    {#each selectedButtonMeta.safety as item}
                                        <li>{item}</li>
                                    {/each}
                                </ul>
                            </div>
                        {/if}
                    </div>
                {:else}
                    <!-- 自定义按钮设置项 -->
                    <div class="detail-content">
                        <SettingRow
                            title={t("settings.buttonLabel")}
                            description={t("settings.theTextShownInTheTopBar")}
                        >
                            <input
                                type="text"
                                class="control-full"
                                value={currentLabel}
                                oninput={(e) => {
                                    currentLabel = (e.currentTarget as HTMLInputElement).value;
                                    actions.onUpdateButtonLabel(currentLabel);
                                }}
                                placeholder={t("settings.eGMyShortcut")}
                            />
                        </SettingRow>

                        <SettingRow
                            title={t("settings.shortcut")}
                            description={t("settings.selectTheFieldAndPressAKey")}
                        >
                            <input
                                type="text"
                                class="control-full shortcut-input"
                                class:capturing={isCapturingShortcut}
                                readonly
                                placeholder={isCapturingShortcut ? t("settings.pressAKeyCombination") : t("settings.clickAndPressAKeyCombination")}
                                value={isCapturingShortcut ? "" : (selectedButton.shortcut ? displayShortcut(selectedButton.shortcut) : "")}
                                onclick={startCapturing}
                                onblur={stopCapturing}
                                onkeydown={handleShortcutKeydown}
                                bind:this={shortcutInputEl}
                            />
                        </SettingRow>
                    </div>

                    <!-- 底部操作区 -->
                    <div class="detail-actions">
                        <button
                            class="action-btn delete"
                            onclick={actions.onDeleteCustomButton}
                        >
                            <SiyuanIcon name="delete" size={14} />
                            <span>{t("settings.deleteThisButton")}</span>
                        </button>
                    </div>
                {/if}
            {:else}
                <div class="empty-state">
                    <p>{t("settings.selectAButtonToViewOrEdit")}</p>
                </div>
            {/if}
        </div>
    </div>
</SettingSection>
