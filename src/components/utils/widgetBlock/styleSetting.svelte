<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import {
        getHomepageEntitlementSnapshot,
        subscribeHomepageEntitlement,
    } from "@/features/entitlement/homepage-entitlement";
    import { showMessage } from "siyuan";
    import { saveLayout, type HomepageLayoutRuntimeOptions } from "./utils/layout-handler";
    import {
        updateElementBackground,
        updateElementBorder,
        loadElementStyles,
        loadWidgetSize,
        saveWidgetSize
    } from "./styleUtils";
    import {
        loadWidgetLayoutSettings,
        moveWidgetToComponentSectionForCurrentDevice,
    } from "./utils/layout-shared";
    import {
        isComponentSectionsEffective,
        normalizeComponentSections,
        type ComponentSection,
    } from "@/homepage/homepageSetting/config";
    import { loadHomepageSettingConfig } from "@/homepage/homepageSetting/config";
    import type { DeviceViewContext } from "@/homepage/deviceView/deviceViewTypes";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import {
        classifyWidgetAppearance,
        setWidgetAppearanceMode,
        type WidgetAppearanceMode,
    } from "@/homepage/theme/widgetAppearance/widgetAppearanceCompat";
    const { t: widgetMessage } = useI18n();

    interface Props {
        plugin: any;
        onClose: () => void;
        onSetSize: (size: number) => void | Promise<void>;
        currentBlockId?: string;
        layoutRuntimeOptions?: HomepageLayoutRuntimeOptions;
        deviceViewContext: DeviceViewContext;
        blockElement?: HTMLElement | null;
        appearancePolicy?: "user-configurable" | "theme-controlled";
        hasPersistedConfig?: boolean;
    }

    let {
        plugin,
        onClose,
        onSetSize,
        currentBlockId = "",
        layoutRuntimeOptions = {},
        deviceViewContext,
        blockElement = null,
        appearancePolicy = "user-configurable",
        hasPersistedConfig = true,
    }: Props = $props();

    let backgroundColor: string = $state("#ffffff");
    let backgroundOpacity: number = $state(0.5);
    let borderColor: string = $state("#000000");
    let borderWidth: number = $state(1);
    let appearanceMode = $state<WidgetAppearanceMode>("inherit");
    let widgetLayoutNumber = $state(4);
    let rowSize = $state(1);
    let colSize = $state(1);
    let componentSectionsEnabled = $state(false);
    let componentSections = $state<ComponentSection[]>([]);
    let targetSectionId = $state("");
    let pendingSize: { rowSize: number; colSize: number } | null = null;
    let sizeSaveTask: Promise<void> | null = null;

    let sizeOptions = $derived(Array.from({ length: widgetLayoutNumber }, (_, i) => i + 1));
    let availableTargetSections = $derived(
        componentSections.filter((section) => section.id !== layoutRuntimeOptions.sectionId)
    );
    let advancedEnabled = $state(getHomepageEntitlementSnapshot().advanced);
    let effectiveComponentSectionsEnabled = $derived(
        isComponentSectionsEffective(
            { componentSectionsEnabled, componentSections },
            advancedEnabled,
        ),
    );
    let canMigrateToSection = $derived(
        hasPersistedConfig &&
        effectiveComponentSectionsEnabled &&
        availableTargetSections.length > 0
    );

    function getCurrentContainer(): HTMLElement | null {
        return blockElement?.parentElement || null;
    }

    function handleStyleChange() {
        appearanceMode = "custom";
        if (blockElement) setWidgetAppearanceMode(blockElement, "custom");
        updateElementBackground(currentBlockId, backgroundColor, backgroundOpacity, blockElement);
        updateElementBorder(currentBlockId, borderColor, borderWidth, blockElement);
        // 新草稿尚无配置文件；样式保留在 DOM，首次确认内容时会随布局一起提交。
        if (!hasPersistedConfig) return;
        saveLayout(plugin, getCurrentContainer(), layoutRuntimeOptions);
    }

    function handleAppearanceModeChange(mode: WidgetAppearanceMode): void {
        appearanceMode = mode;
        if (!blockElement) return;
        setWidgetAppearanceMode(blockElement, mode);
        if (mode === "custom") {
            updateElementBackground(currentBlockId, backgroundColor, backgroundOpacity, blockElement);
            updateElementBorder(currentBlockId, borderColor, borderWidth, blockElement);
        }
        if (!hasPersistedConfig) return;
        saveLayout(plugin, getCurrentContainer(), layoutRuntimeOptions);
    }

    function startSizeSaveQueue(): void {
        if (!hasPersistedConfig) {
            pendingSize = null;
            return;
        }
        if (sizeSaveTask) return;
        sizeSaveTask = (async () => {
            while (pendingSize) {
                const nextSize = pendingSize;
                pendingSize = null;
                await saveWidgetSize(
                    plugin,
                    currentBlockId,
                    nextSize.rowSize,
                    nextSize.colSize,
                    deviceViewContext,
                );
                await saveLayout(plugin, getCurrentContainer(), layoutRuntimeOptions);
            }
        })().catch((error) => {
            const message = error instanceof Error ? error.message : String(error);
            showMessage(widgetMessage("widget.common.couldNotSaveWidgetSize", { value1: String(message) }), 4000, "error");
        }).finally(() => {
            sizeSaveTask = null;
            if (pendingSize) startSizeSaveQueue();
        });
    }

    function handleSizeChange(): void {
        const nextRowSize = Number(rowSize);
        const nextColSize = Number(colSize);

        // 先更新当前组件，选择后无需等待持久化即可看到网格尺寸变化。
        void Promise.resolve()
            .then(() => onSetSize(Number(`${nextRowSize}${nextColSize}`)))
            .catch((error) => {
                const message = error instanceof Error ? error.message : String(error);
                showMessage(widgetMessage("widget.common.couldNotPreviewWidgetSize", { value1: String(message) }), 4000, "error");
            });

        // 新草稿只更新 DOM；首次确认内容时 saveWidgetContentPreservingSize 会读取当前尺寸并创建配置。
        if (!hasPersistedConfig) return;

        // 连续调整时只保留尚未写入的最新组合，实际写盘保持串行。
        pendingSize = { rowSize: nextRowSize, colSize: nextColSize };
        startSizeSaveQueue();
    }

    async function handleMoveToSection() {
        if (!canMigrateToSection || !targetSectionId) {
            showMessage(widgetMessage("widget.common.enableWidgetSectionsAndActivateYourMembershipTo"), 3000);
            return;
        }
        const result = await moveWidgetToComponentSectionForCurrentDevice(plugin, currentBlockId, {
            fromSectionId: layoutRuntimeOptions.sectionId,
            toSectionId: targetSectionId,
            style: blockElement?.getAttribute("style") || null,
            deviceViewContext,
        });
        if (!result.success) {
            showMessage(widgetMessage("widget.common.couldNotMoveWidget", { value1: String(result.error ?? widgetMessage("widget.common.turnOnWidgetSectionsFirst")) }), 3000);
            return;
        }

        let completeUiUpdate!: (result: { success: boolean; error?: string }) => void;
        const uiUpdateCompleted = new Promise<{ success: boolean; error?: string }>((resolve) => {
            completeUiUpdate = resolve;
        });
        const detail = {
            widgetId: currentBlockId,
            fromSectionId: layoutRuntimeOptions.sectionId,
            toSectionId: targetSectionId,
            layoutRevision: result.layoutRevision,
            sourceElement: blockElement,
            handled: false,
            complete: completeUiUpdate,
        };
        window.dispatchEvent(new CustomEvent("homepage-widget-section-moved", { detail }));
        if (!detail.handled) {
            showMessage(widgetMessage("widget.common.theMoveWasSavedTheCurrentHomepageCould"), 4000, "info");
            onClose();
            return;
        }
        let uiUpdateTimeoutId = 0;
        const uiResult = await Promise.race([
            uiUpdateCompleted.finally(() => {
                if (uiUpdateTimeoutId) {
                    window.clearTimeout(uiUpdateTimeoutId);
                }
            }),
            new Promise<{ success: boolean; error?: string }>((resolve) => {
                uiUpdateTimeoutId = window.setTimeout(() => {
                    resolve({ success: false, error: widgetMessage("widget.common.theInterfaceUpdateTimedOutSwitchSectionsAnd") });
                }, 5000);
            }),
        ]);
        if (!uiResult.success) {
            showMessage(widgetMessage("widget.common.theMoveWasSavedTheInterfaceCouldNot", { value1: String(uiResult.error || widgetMessage("widget.common.switchSectionsAndTryAgain")) }), 4000, "info");
            onClose();
            return;
        }

        showMessage(widgetMessage("widget.common.widgetMoved"), 3000);
        onClose();
    }

    onMount(async () => {
        const settings = await loadWidgetLayoutSettings(plugin, layoutRuntimeOptions, deviceViewContext);
        widgetLayoutNumber = settings.widgetLayoutNumber;

        const config = await loadHomepageSettingConfig(plugin);
        componentSectionsEnabled = config?.componentSectionsEnabled === true;
        const normalizedSections = normalizeComponentSections(config?.componentSections);
        componentSections = normalizedSections;
        targetSectionId = normalizedSections.find((section) => section.id !== layoutRuntimeOptions.sectionId)?.id || "";

        const styles = loadElementStyles(currentBlockId, blockElement);
        appearanceMode = classifyWidgetAppearance(blockElement?.getAttribute("style")).mode;
        if (styles) {
            backgroundColor = styles.backgroundColor;
            backgroundOpacity = styles.backgroundOpacity;
            borderColor = styles.borderColor;
            borderWidth = styles.borderWidth;
        }

        const size = await loadWidgetSize(plugin, currentBlockId, deviceViewContext, 1, 1, blockElement);
        rowSize = size.rowSize;
        colSize = size.colSize;

    });

    onMount(() => subscribeHomepageEntitlement((snapshot) => {
        advancedEnabled = snapshot.advanced;
    }));
</script>

<div class="settings-group">
    <SettingSection title={widgetMessage("widget.common.sizeSettings")}>
        <SettingRow title={widgetMessage("widget.common.widgetSize")} description={widgetMessage("widget.common.chooseHowManyRowsAndColumnsTheWidget")}>
            <div class="size-control-group">
                <select class="control-sm" bind:value={rowSize} onchange={handleSizeChange}>
                    {#each sizeOptions as size}
                        <option value={size}>{size}</option>
                    {/each}
                </select>
                <span class="size-label">{widgetMessage("widget.common.rows")}</span>
                <span class="size-separator">×</span>
                <select class="control-sm" bind:value={colSize} onchange={handleSizeChange}>
                    {#each sizeOptions as size}
                        <option value={size}>{size}</option>
                    {/each}
                </select>
                <span class="size-label">{widgetMessage("widget.common.columns")}</span>
            </div>
        </SettingRow>
    </SettingSection>

    <SettingSection title={widgetMessage("widget.common.moveToASection")}>
        <SettingRow
            title={widgetMessage("widget.common.moveTo")}
            description={canMigrateToSection
                ? widgetMessage("widget.common.moveThisWidgetToTheEndOfThe")
                : widgetMessage("widget.common.availableWhenWidgetSectionsAreOnAndMembership")}
        >
            <div class="section-move-control">
                <select
                    class="control-md"
                    bind:value={targetSectionId}
                    disabled={!canMigrateToSection}
                >
                    {#each availableTargetSections as section (section.id)}
                        <option value={section.id}>{section.name}</option>
                    {/each}
                </select>
                <button
                    type="button"
                    class="move-section-button"
                    disabled={!canMigrateToSection || !targetSectionId}
                    onclick={handleMoveToSection}
                >
                    {widgetMessage("widget.common.move")}
                </button>
            </div>
        </SettingRow>
    </SettingSection>

    {#if appearancePolicy === "theme-controlled"}
        <SettingSection title={widgetMessage("widget.common.appearanceSettings")}>
            <div class="theme-managed-notice" role="note">
                <p>{widgetMessage("widget.common.theThemeSetsWidgetBackgroundsBordersCornerRadii")}</p>
                <p>{widgetMessage("widget.common.customAppearanceSettingsAreKeptForCompatibleThemes")}</p>
            </div>
        </SettingSection>
    {:else}
        <SettingSection title={widgetMessage("widget.common.appearanceSettings")}>
            <SettingRow title={widgetMessage("widget.common.widgetAppearance")} description={widgetMessage("widget.common.followingTheThemeClearsTheWidgetSCustom")}>
                <div class="appearance-mode-control">
                    <label><input type="radio" name={`widget-appearance-${currentBlockId}`} checked={appearanceMode === "inherit"} onchange={() => handleAppearanceModeChange("inherit")} />{widgetMessage("widget.common.followHomepageTheme")}</label>
                    <label><input type="radio" name={`widget-appearance-${currentBlockId}`} checked={appearanceMode === "custom"} onchange={() => handleAppearanceModeChange("custom")} />{widgetMessage("mobile.custom")}</label>
                </div>
            </SettingRow>
            <SettingRow title={widgetMessage("mobile.backgroundColor")}>
                <input type="color" bind:value={backgroundColor} oninput={handleStyleChange} disabled={appearanceMode === "inherit"} />
            </SettingRow>
            <SettingRow title={widgetMessage("widget.common.backgroundOpacity")}>
                <div class="range-control">
                    <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        bind:value={backgroundOpacity}
                        oninput={handleStyleChange}
                        disabled={appearanceMode === "inherit"}
                    />
                    <span class="range-value">{Math.round(backgroundOpacity * 100)}%</span>
                </div>
            </SettingRow>
            <SettingRow title={widgetMessage("mobile.borderColor")}>
                <input type="color" bind:value={borderColor} oninput={handleStyleChange} disabled={appearanceMode === "inherit"} />
            </SettingRow>
            <SettingRow title={widgetMessage("widget.common.borderWidth")}>
                <div class="range-control">
                    <input
                        type="range"
                        min="0"
                        max="10"
                        step="1"
                        bind:value={borderWidth}
                        oninput={handleStyleChange}
                        disabled={appearanceMode === "inherit"}
                    />
                    <span class="range-value">{borderWidth}px</span>
                </div>
            </SettingRow>
        </SettingSection>
    {/if}

</div>

<style lang="scss">
    .settings-group {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding: 1rem;
        min-width: 0;
        box-sizing: border-box;
    }

    .size-control-group {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 0.5rem;
    }

    .theme-managed-notice {
        padding: 0.75rem 0.875rem;
        border: 1px solid color-mix(in srgb, var(--b3-theme-primary, #3575f0) 22%, transparent);
        border-radius: 8px;
        background: color-mix(in srgb, var(--b3-theme-primary, #3575f0) 7%, var(--b3-theme-background, #fff));
        color: var(--b3-theme-on-surface, #1f2329);
        font-size: 13px;
        line-height: 1.6;
    }

    .size-label {
        font-size: 13px;
        color: var(--b3-theme-on-surface, #1f2329);
    }

    .size-separator {
        font-size: 14px;
        color: var(--b3-theme-on-surface-light, #6b7280);
    }

    .section-move-control {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 0.5rem;
        width: 100%;
    }

    .move-section-button {
        background: var(--b3-theme-primary, #3575f0);
        color: white;
        border: none;
        padding: 0.4rem 0.8rem;
        border-radius: 6px;
        cursor: pointer;
        font-size: 13px;
        transition: opacity 0.2s ease;

        &:hover:not(:disabled) {
            opacity: 0.9;
        }

        &:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }
    }

    .range-control {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        width: 100%;
        max-width: 260px;

        input[type="range"] {
            flex: 1;
            min-width: 120px;
            accent-color: var(--b3-theme-primary, #3575f0);
            height: 4px;
        }
    }

    .range-value {
        min-width: 40px;
        background: var(--b3-theme-background, #fff);
        padding: 2px 8px;
        border-radius: 4px;
        font-size: 12px;
        color: var(--b3-theme-on-surface, #1f2329);
    }

</style>
