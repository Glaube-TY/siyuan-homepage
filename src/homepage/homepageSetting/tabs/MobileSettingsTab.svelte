<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy, tick } from "svelte";
    import Sortable from "sortablejs";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import AccountingIcon from "@/components/utils/widgetBlock/widget/accounting/AccountingIcon.svelte";
    import {
        MAX_MOBILE_QUICK_ACTION_BUTTON_SIZE,
        MIN_MOBILE_QUICK_ACTION_BUTTON_SIZE,
        MOBILE_QUICK_ACTION_DEFINITIONS,
        MOBILE_AUTO_OPEN_TARGET_DEFINITIONS,
        normalizeMobileAutoOpenTarget,
        normalizeMobileQuickActionButtonSize,
        normalizeMobileQuickActionItems,
        isMobileQuickActionId,
        type MobileQuickActionSetting,
    } from "../../mobileQuickActions/mobileQuickActionsConfig";

    const { t } = useI18n();

    interface Props {
        advancedEnabled?: boolean;
        mobileSettingsLoadState?: "loading" | "ready" | "missing" | "error";
        mobileSettingsError?: string;
        onRetryMobileSettings?: () => void;
        mobileAutoOpenEnabled: boolean;
        mobileAutoOpenTarget: string;
        mobileQuickActionsEnabled: boolean;
        mobileQuickActionsButtonSize: number;
        mobileQuickActionItems: MobileQuickActionSetting[];
        showMobilePreview?: boolean;
        onMobileAutoOpenEnabledChange: (value: boolean) => void;
        onMobileAutoOpenTargetChange: (value: string) => void;
        onMobileQuickActionsEnabledChange: (value: boolean) => void;
        onMobileQuickActionsButtonSizeChange: (value: number) => void;
        onMobileQuickActionItemsChange: (value: MobileQuickActionSetting[]) => void;
        onOpenMobileHomepagePreview?: () => void;
    }

    let {
        advancedEnabled = false,
        mobileSettingsLoadState = "ready",
        mobileSettingsError = "",
        onRetryMobileSettings,
        mobileAutoOpenEnabled,
        mobileAutoOpenTarget,
        mobileQuickActionsEnabled,
        mobileQuickActionsButtonSize,
        mobileQuickActionItems,
        showMobilePreview = false,
        onMobileAutoOpenEnabledChange,
        onMobileAutoOpenTargetChange,
        onMobileQuickActionsEnabledChange,
        onMobileQuickActionsButtonSizeChange,
        onMobileQuickActionItemsChange,
        onOpenMobileHomepagePreview,
    }: Props = $props();

    let actionListEl: HTMLDivElement | null = $state(null);
    let actionSortable: Sortable | null = null;

    const mobileSettingsEditable = $derived(
        advancedEnabled === true && mobileSettingsLoadState === "ready",
    );
    const normalizedButtonSize = $derived(normalizeMobileQuickActionButtonSize(mobileQuickActionsButtonSize));
    const sortedActionItems = $derived(normalizeMobileQuickActionItems(mobileQuickActionItems));
    const normalizedAutoOpenTarget = $derived(normalizeMobileAutoOpenTarget(mobileAutoOpenTarget));

    function getActionDefinition(id: MobileQuickActionSetting["id"]) {
        return MOBILE_QUICK_ACTION_DEFINITIONS.find((item) => item.id === id);
    }

    function emitActionItems(nextItems: MobileQuickActionSetting[]): void {
        onMobileQuickActionItemsChange(normalizeMobileQuickActionItems(nextItems));
    }

    function handleButtonSizeInput(event: Event): void {
        if (!mobileSettingsEditable) return;
        onMobileQuickActionsButtonSizeChange(
            normalizeMobileQuickActionButtonSize((event.currentTarget as HTMLInputElement).value),
        );
    }

    function handleActionEnabledChange(actionId: MobileQuickActionSetting["id"], enabled: boolean): void {
        if (!mobileSettingsEditable) return;
        emitActionItems(sortedActionItems.map((item) =>
            item.id === actionId ? { ...item, enabled } : item
        ));
    }

    function destroyActionSortable(): void {
        actionSortable?.destroy();
        actionSortable = null;
    }

    async function initActionSortable(): Promise<void> {
        if (!mobileSettingsEditable) {
            destroyActionSortable();
            return;
        }
        await tick();
        destroyActionSortable();
        if (!actionListEl || actionListEl.children.length < 2) return;

        actionSortable = new Sortable(actionListEl, {
            animation: 150,
            handle: ".shp-mobile-action-drag-handle",
            ghostClass: "shp-mobile-settings-sortable-ghost",
            chosenClass: "shp-mobile-settings-sortable-chosen",
            dragClass: "shp-mobile-settings-sortable-drag",
            dataIdAttr: "data-action-id",
            onEnd: handleActionSortableEnd,
        });
    }

    function readActionIds(): MobileQuickActionSetting["id"][] {
        if (!actionListEl) return [];
        return Array.from(actionListEl.querySelectorAll<HTMLElement>("[data-action-id]"))
            .map((node) => node.dataset.actionId)
            .filter(isMobileQuickActionId);
    }

    function handleActionSortableEnd(): void {
        if (!mobileSettingsEditable) return;
        const actionIds = readActionIds();
        if (actionIds.length === 0) return;

        const orderMap = new Map(actionIds.map((id, index) => [id, index]));
        const nextItems = sortedActionItems
            .map((item) => ({
                ...item,
                order: orderMap.get(item.id) ?? item.order,
            }))
            .sort((a, b) => a.order - b.order)
            .map((item, index) => ({ ...item, order: index }));

        emitActionItems(nextItems);
    }

    $effect(() => {
        mobileSettingsEditable;
        sortedActionItems;
        void initActionSortable();
    });

    onDestroy(() => destroyActionSortable());
</script>

<SettingSection title={t("mobile.mobileHomepage2")} premium>
    {#if mobileSettingsLoadState === "loading"}
        <div class="shp-mobile-settings-state" aria-live="polite">{t("settings.loadingMobileSettings")}</div>
    {:else if mobileSettingsLoadState === "error"}
        <div class="shp-mobile-settings-state error" role="alert">
            <span>{mobileSettingsError || t("settings.couldNotReadMobileSettingsYourMobile")}</span>
            {#if onRetryMobileSettings}
                <button type="button" class="b3-button b3-button--text" onclick={() => onRetryMobileSettings?.()}>{t("common.retry")}</button>
            {/if}
        </div>
    {:else if mobileSettingsLoadState === "missing"}
        <div class="shp-mobile-settings-state">{t("settings.mobileSettingsAreUnavailableDefaultsAreShown")}</div>
    {/if}
    {#if !advancedEnabled}
        <div class="shp-mobile-settings-lock-tip">{t("settings.premiumAccessIsRequiredSavedSettingsAre")}</div>
    {/if}

    <SettingRow
        title={t("settings.mobileStartupAction")}
        description={mobileSettingsEditable ? t("mobile.openTheSelectedScreenWhenTheMobile") : t("settings.startupActionIsPausedSavedSettingsAre")}
    >
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={mobileAutoOpenEnabled}
            disabled={!mobileSettingsEditable}
            onchange={(e) => onMobileAutoOpenEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>

    {#if mobileAutoOpenEnabled}
        <SettingRow
            title={t("mobile.openOnStartup3")}
            description={t("settings.chooseWhichScreenOpensWhenTheMobile")}
        >
            <div class="shp-mobile-settings-target-list control-full">
                {#each MOBILE_AUTO_OPEN_TARGET_DEFINITIONS as definition (definition.id)}
                    <label class="shp-mobile-settings-target-option">
                        <input
                            type="radio"
                            name="mobileAutoOpenTarget"
                            checked={normalizedAutoOpenTarget === definition.id}
                            disabled={!mobileSettingsEditable}
                            onchange={() => onMobileAutoOpenTargetChange(definition.id)}
                        />
                        <span class="shp-mobile-settings-action-icon">
                            {#if definition.icon === "wallet"}
                                <AccountingIcon name="wallet" size={17} />
                            {:else}
                                <SiyuanIcon name={definition.icon} size={17} />
                            {/if}
                        </span>
                        <span class="shp-mobile-settings-action-text">
                            <span class="shp-mobile-settings-action-label">{t(definition.labelKey)}</span>
                            <span class="shp-mobile-settings-action-description">{t(definition.descriptionKey)}</span>
                        </span>
                    </label>
                {/each}
            </div>
        </SettingRow>
    {/if}

    {#if showMobilePreview}
        <SettingRow
            title={t("settings.openMobileHomepage")}
            description={t("settings.editTheMobileHomepageInAPhone")}
        >
            <button
                type="button"
                class="b3-button b3-button--text"
                disabled={!mobileSettingsEditable}
                onclick={() => onOpenMobileHomepagePreview?.()}
            >
                {t("settings.open")}
            </button>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={t("mobile.floatingQuickActions")} premium>
    <SettingRow
        title={t("mobile.showFloatingQuickActions")}
        description={mobileSettingsEditable ? t("settings.showExpandableHomepageActionsAtTheBottom") : t("settings.hiddenForNowSavedSettingsAreKept")}
    >
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={mobileQuickActionsEnabled}
            disabled={!mobileSettingsEditable}
            onchange={(e) => onMobileQuickActionsEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>

    <SettingRow
        title={t("mobile.mainButtonSize")}
        description={t("settings.rangePx", { min: MIN_MOBILE_QUICK_ACTION_BUTTON_SIZE, max: MAX_MOBILE_QUICK_ACTION_BUTTON_SIZE })}
    >
        <div class="shp-mobile-settings-size-control control-full">
            <input
                type="range"
                min={MIN_MOBILE_QUICK_ACTION_BUTTON_SIZE}
                max={MAX_MOBILE_QUICK_ACTION_BUTTON_SIZE}
                step="1"
                value={normalizedButtonSize}
                disabled={!mobileSettingsEditable || !mobileQuickActionsEnabled}
                oninput={handleButtonSizeInput}
            />
            <span class="shp-mobile-settings-size-value">{normalizedButtonSize}px</span>
        </div>
    </SettingRow>

    <SettingRow
        title={t("settings.manageQuickButtons")}
        description={t("settings.dragToReorderTurnAnActionOff")}
    >
        <div class="shp-mobile-settings-action-list control-full" bind:this={actionListEl}>
            {#each sortedActionItems as item (item.id)}
                {@const definition = getActionDefinition(item.id)}
                <div class="shp-mobile-settings-action-item" data-action-id={item.id}>
                    <span class="shp-mobile-action-drag-handle" aria-label={t("mobile.dragToReorder")} title={t("mobile.dragToReorder")}>⋮⋮</span>
                    <span class="shp-mobile-settings-action-icon">
                        {#if definition?.icon === "wallet"}
                            <AccountingIcon name="wallet" size={17} />
                        {:else}
                            <SiyuanIcon name={definition?.icon || "open"} size={17} />
                        {/if}
                    </span>
                    <span class="shp-mobile-settings-action-text">
                        <span class="shp-mobile-settings-action-label">{definition ? t(definition.labelKey) : item.id}</span>
                        <span class="shp-mobile-settings-action-description">{definition?.description || ""}</span>
                    </span>
                    <input
                        type="checkbox"
                        class="b3-switch fn__flex-center shp-mobile-settings-action-switch"
                        checked={item.enabled}
                        disabled={!mobileSettingsEditable}
                        onchange={(e) => handleActionEnabledChange(item.id, (e.currentTarget as HTMLInputElement).checked)}
                    />
                </div>
            {/each}
        </div>
    </SettingRow>
</SettingSection>

<style lang="scss">
    .shp-mobile-settings-lock-tip {
        margin: 0 0 8px;
        padding: 8px 10px;
        border: 1px solid color-mix(in srgb, var(--b3-theme-primary) 22%, var(--b3-border-color));
        border-radius: 6px;
        color: var(--b3-theme-on-surface-light);
        background: color-mix(in srgb, var(--b3-theme-primary) 6%, var(--b3-theme-surface));
        font-size: 12px;
        line-height: 1.5;
    }

    .shp-mobile-settings-state {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin: 0 0 8px;
        padding: 8px 10px;
        border: 1px dashed var(--b3-border-color);
        border-radius: 6px;
        color: var(--b3-theme-on-surface-light);
        font-size: 12px;
        line-height: 1.5;
    }

    .shp-mobile-settings-state.error {
        color: var(--b3-theme-error);
    }

    .shp-mobile-settings-size-control {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
    }

    .shp-mobile-settings-size-control input[type="range"] {
        flex: 1 1 auto;
        min-width: 120px;
        accent-color: var(--b3-theme-primary);
    }

    .shp-mobile-settings-size-value {
        min-width: 46px;
        color: var(--b3-theme-on-surface);
        font-size: 13px;
        text-align: right;
    }

    .shp-mobile-settings-action-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
    }

    .shp-mobile-settings-action-item {
        display: grid;
        grid-template-columns: 18px 32px minmax(0, 1fr) auto;
        align-items: center;
        gap: 8px;
        min-width: 0;
        padding: 8px;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-surface);
    }

    .shp-mobile-action-drag-handle {
        width: 18px;
        color: var(--b3-theme-on-surface-light);
        cursor: grab;
        font-size: 12px;
        letter-spacing: -1px;
        line-height: 1;
        text-align: center;
        user-select: none;
    }

    .shp-mobile-action-drag-handle:hover {
        color: var(--b3-theme-primary);
    }

    .shp-mobile-settings-action-icon {
        width: 32px;
        height: 32px;
        border-radius: 6px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
    }

    .shp-mobile-settings-action-text {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .shp-mobile-settings-action-label,
    .shp-mobile-settings-action-description {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .shp-mobile-settings-action-label {
        color: var(--b3-theme-on-surface);
        font-size: 13px;
        line-height: 1.3;
    }

    .shp-mobile-settings-action-description {
        color: var(--b3-theme-on-surface-light);
        font-size: 12px;
        line-height: 1.25;
    }

    .shp-mobile-settings-action-switch {
        justify-self: end;
    }

    .shp-mobile-settings-action-list :global(.shp-mobile-settings-sortable-ghost) {
        opacity: 0.45;
        border-color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-surface));
    }

    .shp-mobile-settings-action-list :global(.shp-mobile-settings-sortable-chosen .shp-mobile-action-drag-handle) {
        color: var(--b3-theme-primary);
        cursor: grabbing;
    }

    @media (max-width: 520px) {
        .shp-mobile-settings-action-item {
            grid-template-columns: 18px 30px minmax(0, 1fr);
        }

        .shp-mobile-settings-action-switch {
            grid-column: 3;
            justify-self: start;
        }
    }

    .shp-mobile-settings-target-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .shp-mobile-settings-target-option {
        display: grid;
        grid-template-columns: 16px 32px minmax(0, 1fr);
        align-items: center;
        gap: 8px;
        padding: 8px;
        border: 1px solid var(--b3-border-color);
        border-radius: 6px;
        background: var(--b3-theme-surface);
        cursor: pointer;
    }

    .shp-mobile-settings-target-option:has(input:checked) {
        border-color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-surface));
    }

    .shp-mobile-settings-target-option input[type="radio"] {
        accent-color: var(--b3-theme-primary);
    }
</style>
