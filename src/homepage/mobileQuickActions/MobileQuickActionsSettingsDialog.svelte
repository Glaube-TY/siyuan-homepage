<script lang="ts">
    import { provideI18n, useI18n } from "@/i18n/svelteI18n";
    import { onMount, onDestroy, tick } from "svelte";
    import Sortable from "sortablejs";
    import { showMessage } from "siyuan";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import { registerMobileDialogNavigation } from "@/libs/mobileDialogNavigation";
    import MobileQuickActionIcon from "./MobileQuickActionIcon.svelte";
    import MobileNotificationQuickSettingsPage from "@/features/notification-center/components/MobileNotificationQuickSettingsPage.svelte";
    import {
        loadHomepageSettingConfig,
        saveHomepageSettingConfig,
        type HomepageSettingConfig,
    } from "../homepageSetting/config";
    import {
        MAX_MOBILE_QUICK_ACTION_BUTTON_SIZE,
        MIN_MOBILE_QUICK_ACTION_BUTTON_SIZE,
        MOBILE_QUICK_ACTION_DEFINITIONS,
        MOBILE_AUTO_OPEN_TARGET_DEFINITIONS,
        normalizeMobileAutoOpenTarget,
        resolveMobileAutoOpenConfig,
        isMobileQuickActionId,
        normalizeMobileQuickActionButtonSize,
        normalizeMobileQuickActionItems,
        type MobileQuickActionId,
        type MobileQuickActionSetting,
    } from "./mobileQuickActionsConfig";

    interface Props {
        plugin: any;
        close: () => void;
    }

    type MobileSettingsPage = "main" | "autoOpen" | "quickActions" | "actionList" | "notifications";

    let { plugin, close }: Props = $props();
    provideI18n(() => plugin);
    const { t } = useI18n();

    let page = $state<MobileSettingsPage>("main");
    let settingsRoot = $state<HTMLDivElement | null>(null);
    const onSubpage = $derived(page !== "main");
    let isLoading = $state(true);
    let isSaving = $state(false);
    let mobileAutoOpenEnabled = $state(false);
    let mobileAutoOpenTarget = $state<string>("mobile-homepage");
    let mobileQuickActionsEnabled = $state(true);
    let mobileQuickActionsButtonSize = $state(52);
    let mobileQuickActionItems = $state<MobileQuickActionSetting[]>(normalizeMobileQuickActionItems(undefined));
    let actionListEl: HTMLDivElement | null = $state(null);
    let actionSortable: Sortable | null = null;

    let destroyed = false;
    let loadRequestVersion = 0;
    let configLoadedOnce = $state(false);
    let loadError = $state("");
    let pendingSaveCount = $state(0);
    let saveQueueBusy = $derived(pendingSaveCount > 0);

    const sortedActionItems = $derived(normalizeMobileQuickActionItems(mobileQuickActionItems));
    const enabledActionCount = $derived(sortedActionItems.filter((item) => item.enabled).length);
    const normalizedButtonSize = $derived(normalizeMobileQuickActionButtonSize(mobileQuickActionsButtonSize));
    const normalizedAutoOpenTarget = $derived(normalizeMobileAutoOpenTarget(mobileAutoOpenTarget));
    const autoOpenTarget = $derived(MOBILE_AUTO_OPEN_TARGET_DEFINITIONS.find((item) => item.id === normalizedAutoOpenTarget));
    const autoOpenTargetLabel = $derived(autoOpenTarget ? t(autoOpenTarget.labelKey) : t("mobile.mobileHomepage"));
    const pageTitle = $derived(
        page === "autoOpen"
            ? t("mobile.openOnStartup")
            : page === "quickActions"
                ? t("mobile.floatingQuickActions")
                : page === "notifications"
                    ? t("mobile.notificationSettings")
                    : page === "actionList"
                        ? t("mobile.manageQuickActions")
                        : t("mobile.settings.title"),
    );

    // 保存队列：串行化避免 revision 竞争
    let saveQueue: Promise<void> = Promise.resolve();

    function enqueueSave(fn: () => Promise<void>): void {
        pendingSaveCount++;
        loadRequestVersion++;
        const track = async () => {
            try {
                await fn();
            } finally {
                pendingSaveCount--;
            }
        };
        saveQueue = saveQueue.then(track, track);
    }

    function getActionDefinition(id: MobileQuickActionId) {
        return MOBILE_QUICK_ACTION_DEFINITIONS.find((item) => item.id === id);
    }

    function goBack(): void {
        if (page === "actionList") {
            destroyActionSortable();
            page = "quickActions";
            return;
        }
        if (page !== "main") {
            page = "main";
        }
    }

    $effect(() => {
        if (!onSubpage || !settingsRoot?.closest(".siyuan-homepage-mobile-overlay-layer")) return;
        return registerMobileDialogNavigation(goBack, goBack, settingsRoot).unregister;
    });

    async function loadConfig(): Promise<void> {
        if (isSaving || saveQueueBusy) return;
        isLoading = true;
        const version = ++loadRequestVersion;
        try {
            const config = await loadHomepageSettingConfig(plugin, "mobile-homepage");
            if (version !== loadRequestVersion || destroyed) return;
            const resolved = resolveMobileAutoOpenConfig(config ?? {});
            mobileAutoOpenEnabled = resolved.enabled;
            mobileAutoOpenTarget = resolved.target;
            mobileQuickActionsEnabled = config?.mobileQuickActionsEnabled ?? true;
            mobileQuickActionsButtonSize = normalizeMobileQuickActionButtonSize(config?.mobileQuickActionsButtonSize);
            mobileQuickActionItems = normalizeMobileQuickActionItems(config?.mobileQuickActionItems);
            configLoadedOnce = true;
            loadError = "";
        } catch {
            if (version !== loadRequestVersion || destroyed) return;
            if (configLoadedOnce) {
                // 已成功加载过：读取失败时保留当前值
                loadError = t("mobile.settings.refreshFailed");
            } else {
                // 首次读取失败：不覆盖默认占位值，显示错误状态
                loadError = t("mobile.settings.readFailed");
            }
        } finally {
            if (version === loadRequestVersion && !destroyed) {
                isLoading = false;
            }
        }
    }

    async function saveMobileSettings(): Promise<void> {
        isSaving = true;
        try {
            const existingConfig = (await loadHomepageSettingConfig(plugin, "mobile-homepage")) || {} as HomepageSettingConfig;
            const target = normalizeMobileAutoOpenTarget(mobileAutoOpenTarget);
            await saveHomepageSettingConfig(plugin, {
                ...existingConfig,
                mobileAutoOpenEnabled,
                mobileAutoOpenTarget: target,
                mobileQuickActionsEnabled,
                mobileQuickActionsButtonSize: normalizeMobileQuickActionButtonSize(mobileQuickActionsButtonSize),
                mobileQuickActionItems: normalizeMobileQuickActionItems(mobileQuickActionItems),
            } as HomepageSettingConfig, "mobile-homepage");
            window.dispatchEvent(new CustomEvent("homepage-settings-saved"));
        } catch {
            showMessage(t("mobile.couldNotSaveMobileSettings"), 3000, "error");
        } finally {
            isSaving = false;
        }
    }

    function setMobileAutoOpenEnabled(value: boolean): void {
        mobileAutoOpenEnabled = value;
        enqueueSave(saveMobileSettings);
    }

    function setMobileAutoOpenTarget(value: unknown): void {
        mobileAutoOpenTarget = typeof value === "string" ? value : "mobile-homepage";
        enqueueSave(saveMobileSettings);
    }

    function setMobileQuickActionsEnabled(value: boolean): void {
        mobileQuickActionsEnabled = value;
        enqueueSave(saveMobileSettings);
    }

    function updateButtonSize(value: unknown, persist = false): void {
        mobileQuickActionsButtonSize = normalizeMobileQuickActionButtonSize(value);
        if (persist) {
            enqueueSave(saveMobileSettings);
        }
    }

    function updateActionItems(items: MobileQuickActionSetting[]): void {
        mobileQuickActionItems = normalizeMobileQuickActionItems(items);
        enqueueSave(saveMobileSettings);
    }

    function setActionEnabled(actionId: MobileQuickActionId, enabled: boolean): void {
        updateActionItems(sortedActionItems.map((item) =>
            item.id === actionId ? { ...item, enabled } : item
        ));
    }

    function destroyActionSortable(): void {
        actionSortable?.destroy();
        actionSortable = null;
    }

    async function initActionSortable(): Promise<void> {
        if (page !== "actionList" || isSaving || !configLoadedOnce || isLoading) {
            destroyActionSortable();
            return;
        }
        await tick();
        if (page !== "actionList" || isSaving || !configLoadedOnce || isLoading) {
            destroyActionSortable();
            return;
        }
        destroyActionSortable();
        if (!actionListEl || actionListEl.children.length < 2) return;

        actionSortable = new Sortable(actionListEl, {
            animation: 150,
            handle: ".shp-mobile-quick-settings__action-drag-handle",
            ghostClass: "shp-mobile-quick-settings__sortable-ghost",
            chosenClass: "shp-mobile-quick-settings__sortable-chosen",
            dragClass: "shp-mobile-quick-settings__sortable-drag",
            dataIdAttr: "data-action-id",
            onEnd: handleActionSortableEnd,
        });
    }

    function readActionIds(): MobileQuickActionId[] {
        if (!actionListEl) return [];
        return Array.from(actionListEl.querySelectorAll<HTMLElement>("[data-action-id]"))
            .map((node) => node.dataset.actionId)
            .filter(isMobileQuickActionId);
    }

    function handleActionSortableEnd(): void {
        if (isSaving || !configLoadedOnce || isLoading) return;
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

        updateActionItems(nextItems);
    }

    $effect(() => {
        page;
        isSaving;
        sortedActionItems;
        void initActionSortable();
    });

    function handleVisibilityChange(): void {
        if (destroyed) return;
        if (document.visibilityState !== "visible") return;
        if (isSaving || saveQueueBusy) return;
        if (isLoading) return;
        void loadConfig();
    }

    onMount(() => {
        void loadConfig();
        document.addEventListener("visibilitychange", handleVisibilityChange);
    });

    onDestroy(() => {
        destroyed = true;
        destroyActionSortable();
        document.removeEventListener("visibilitychange", handleVisibilityChange);
    });
</script>

<div class="shp-mobile-quick-settings" bind:this={settingsRoot}>
    <header class="shp-mobile-quick-settings__header">
        {#if page === "main"}
            <button type="button" class="shp-mobile-quick-settings__icon-button" aria-label={t("mobile.closeMobileSettings")} onclick={close}>
                <SiyuanIcon name="close" size={18} />
            </button>
        {:else}
            <button type="button" class="shp-mobile-quick-settings__icon-button" aria-label={t("mobile.back")} onclick={goBack}>
                <SiyuanIcon name="previous" size={18} />
            </button>
        {/if}
        <strong>{pageTitle}</strong>
        <span class="shp-mobile-quick-settings__status">
            {isSaving ? t("settings.save.working") : isLoading && configLoadedOnce ? t("mobile.syncing") : ""}
        </span>
    </header>

    {#if isLoading && !configLoadedOnce}
        <div class="shp-mobile-quick-settings__state">{t("mobile.loading")}</div>
    {:else if !configLoadedOnce && loadError}
        <div class="shp-mobile-quick-settings__state shp-mobile-quick-settings__error-state">
            <p>{loadError}</p>
            <button type="button" class="shp-mobile-quick-settings__retry-btn" onclick={() => void loadConfig()} disabled={isLoading}>
                {t("mobile.reload")}
            </button>
        </div>
    {:else if page === "main"}
        <main class="shp-mobile-quick-settings__body">
            <button type="button" class="shp-mobile-quick-settings__nav-card" onclick={() => (page = "autoOpen")}>
                <span class="shp-mobile-quick-settings__nav-icon">
                    <SiyuanIcon name="iconhomepage" size={20} />
                </span>
                <span class="shp-mobile-quick-settings__nav-text">
                    <strong>{t("mobile.openOnStartup")}</strong>
                    <small>{mobileAutoOpenEnabled ? t("mobile.openOnStartup2", { target: autoOpenTargetLabel }) : t("mobile.off")}</small>
                </span>
                <SiyuanIcon name="next" size={16} />
            </button>
            <button type="button" class="shp-mobile-quick-settings__nav-card" onclick={() => (page = "quickActions")}>
                <span class="shp-mobile-quick-settings__nav-icon">
                    <SiyuanIcon name="settings" size={20} />
                </span>
                <span class="shp-mobile-quick-settings__nav-text">
                    <strong>{t("mobile.floatingQuickActions")}</strong>
                    <small>{mobileQuickActionsEnabled ? t("mobile.visibleActions", { count: enabledActionCount }) : t("mobile.off")}</small>
                </span>
                <SiyuanIcon name="next" size={16} />
            </button>
            <button type="button" class="shp-mobile-quick-settings__nav-card" onclick={() => (page = "notifications")}>
                <span class="shp-mobile-quick-settings__nav-icon">
                    <SiyuanIcon name="notifications" size={20} />
                </span>
                <span class="shp-mobile-quick-settings__nav-text">
                    <strong>{t("mobile.notificationSettings")}</strong>
                    <small>{t("mobile.manageSystemNotificationsAndSchedulesOnThis")}</small>
                </span>
                <SiyuanIcon name="next" size={16} />
            </button>
        </main>
    {:else if page === "autoOpen"}
        <main class="shp-mobile-quick-settings__body">
            <section class="shp-mobile-quick-settings__panel">
                <label class="shp-mobile-quick-settings__switch-row">
                    <span>
                        <strong>{t("mobile.enableStartupAction")}</strong>
                        <small>{t("mobile.openTheSelectedScreenWhenTheMobile")}</small>
                    </span>
                    <input
                        type="checkbox"
                        class="b3-switch fn__flex-center"
                        checked={mobileAutoOpenEnabled}
                        disabled={isSaving || !configLoadedOnce || isLoading}
                        onchange={(e) => setMobileAutoOpenEnabled((e.currentTarget as HTMLInputElement).checked)}
                    />
                </label>
            </section>

            {#if mobileAutoOpenEnabled}
                <section class="shp-mobile-quick-settings__panel">
                    <div class="shp-mobile-quick-settings__field-title">
                        <strong>{t("mobile.openOnStartup3")}</strong>
                    </div>
                    <div class="shp-mobile-quick-settings__target-list">
                        {#each MOBILE_AUTO_OPEN_TARGET_DEFINITIONS as definition (definition.id)}
                            <button
                                type="button"
                                class="shp-mobile-quick-settings__target-card"
                                class:shp-mobile-quick-settings__target-card--active={normalizedAutoOpenTarget === definition.id}
                                disabled={isSaving || !configLoadedOnce || isLoading}
                                onclick={() => setMobileAutoOpenTarget(definition.id)}
                            >
                                <span class="shp-mobile-quick-settings__action-icon">
                                    <MobileQuickActionIcon name={definition.icon} />
                                </span>
                                <span class="shp-mobile-quick-settings__action-text">
                                    <strong>{t(definition.labelKey)}</strong>
                                    <small>{t(definition.descriptionKey)}</small>
                                </span>
                            </button>
                        {/each}
                    </div>
                </section>
            {/if}
        </main>
    {:else if page === "quickActions"}
        <main class="shp-mobile-quick-settings__body">
            <section class="shp-mobile-quick-settings__panel">
                <label class="shp-mobile-quick-settings__switch-row">
                    <span>
                        <strong>{t("mobile.showFloatingQuickActions")}</strong>
                        <small>{t("mobile.showExpandableQuickActionsAtTheBottom")}</small>
                    </span>
                    <input
                        type="checkbox"
                        class="b3-switch fn__flex-center"
                        checked={mobileQuickActionsEnabled}
                        disabled={isSaving || !configLoadedOnce || isLoading}
                        onchange={(e) => setMobileQuickActionsEnabled((e.currentTarget as HTMLInputElement).checked)}
                    />
                </label>
            </section>

            <section class="shp-mobile-quick-settings__panel">
                <div class="shp-mobile-quick-settings__field-title">
                    <strong>{t("mobile.mainButtonSize")}</strong>
                    <span>{normalizedButtonSize}px</span>
                </div>
                <input
                    type="range"
                    aria-label={t("mobile.mainButtonSize")}
                    min={MIN_MOBILE_QUICK_ACTION_BUTTON_SIZE}
                    max={MAX_MOBILE_QUICK_ACTION_BUTTON_SIZE}
                    step="1"
                    value={normalizedButtonSize}
                    disabled={!mobileQuickActionsEnabled || isSaving || !configLoadedOnce || isLoading}
                    oninput={(e) => updateButtonSize((e.currentTarget as HTMLInputElement).value)}
                    onchange={(e) => updateButtonSize((e.currentTarget as HTMLInputElement).value, true)}
                />
            </section>

            <button type="button" class="shp-mobile-quick-settings__nav-card" onclick={() => (page = "actionList")}>
                <span class="shp-mobile-quick-settings__nav-icon">
                    <SiyuanIcon name="drag" size={20} />
                </span>
                <span class="shp-mobile-quick-settings__nav-text">
                    <strong>{t("mobile.manageQuickActions")}</strong>
                    <small>{t("mobile.visibilityAndOrder")}</small>
                </span>
                <SiyuanIcon name="next" size={16} />
            </button>
        </main>
    {:else if page === "notifications"}
        <main class="shp-mobile-quick-settings__notification-body">
            <MobileNotificationQuickSettingsPage />
        </main>
    {:else}
        <main class="shp-mobile-quick-settings__body">
            <div class="shp-mobile-quick-settings__action-list" bind:this={actionListEl}>
                {#each sortedActionItems as item (item.id)}
                    {@const definition = getActionDefinition(item.id)}
                    <section class="shp-mobile-quick-settings__action-card" data-action-id={item.id}>
                        <span class="shp-mobile-quick-settings__action-drag-handle" aria-label={t("mobile.dragToReorder")} title={t("mobile.dragToReorder")}>⋮⋮</span>
                        <span class="shp-mobile-quick-settings__action-icon">
                            <MobileQuickActionIcon name={definition?.icon || "open"} />
                        </span>
                        <span class="shp-mobile-quick-settings__action-text">
                            <strong>{definition ? t(definition.labelKey) : item.id}</strong>
                            <small>{definition?.description || ""}</small>
                        </span>
                        <div class="shp-mobile-quick-settings__action-controls">
                            <input
                                type="checkbox"
                                class="b3-switch fn__flex-center"
                                aria-label={t("mobile.show", { action: definition ? t(definition.labelKey) : item.id })}
                                checked={item.enabled}
                                disabled={isSaving || !configLoadedOnce || isLoading}
                                onchange={(e) => setActionEnabled(item.id, (e.currentTarget as HTMLInputElement).checked)}
                            />
                        </div>
                    </section>
                {/each}
            </div>
        </main>
    {/if}

    {#if configLoadedOnce && loadError}
        <div class="shp-mobile-quick-settings__toast">{loadError}</div>
    {/if}
</div>

<style lang="scss">
    .shp-mobile-quick-settings {
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
        color: var(--b3-theme-on-background);
        background: var(--b3-theme-background);
    }

    .shp-mobile-quick-settings__header {
        min-height: 56px;
        padding: max(6px, var(--siyuan-homepage-mobile-safe-area-top, env(safe-area-inset-top))) max(14px, env(safe-area-inset-right)) 6px max(14px, env(safe-area-inset-left));
        border-bottom: 1px solid var(--b3-border-color);
        display: grid;
        grid-template-columns: 44px minmax(0, 1fr) 56px;
        align-items: center;
        gap: 8px;
        flex: 0 0 auto;
    }

    .shp-mobile-quick-settings__header strong {
        min-width: 0;
        overflow: hidden;
        font-size: 17px;
        line-height: 1.3;
        text-align: center;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .shp-mobile-quick-settings__icon-button {
        border: 1px solid var(--b3-border-color);
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--b3-theme-on-surface);
        background: var(--b3-theme-surface);
    }

    .shp-mobile-quick-settings__icon-button {
        width: 44px;
        height: 44px;
    }

    .shp-mobile-quick-settings__status {
        min-width: 0;
        color: var(--b3-theme-on-surface-light);
        font-size: 12px;
        text-align: right;
    }

    .shp-mobile-quick-settings__body {
        flex: 1 1 auto;
        min-height: 0;
        overflow: auto;
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 14px max(14px, env(safe-area-inset-right)) calc(18px + env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
    }

    .shp-mobile-quick-settings__notification-body {
        flex: 1 1 auto;
        min-width: 0;
        min-height: 0;
        overflow: auto;
    }

    .shp-mobile-quick-settings__state {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--b3-theme-on-surface-light);
        font-size: 14px;
    }

    .shp-mobile-quick-settings__error-state {
        flex-direction: column;
        gap: 16px;
        padding: 24px;
        text-align: center;
    }

    .shp-mobile-quick-settings__error-state p {
        margin: 0;
        color: var(--b3-theme-on-surface);
        font-size: 15px;
    }

    .shp-mobile-quick-settings__retry-btn {
        min-height: 44px;
        padding: 8px 20px;
        border: 1px solid var(--b3-theme-primary);
        border-radius: 8px;
        color: var(--b3-theme-primary);
        background: transparent;
        font-size: 14px;
    }

    .shp-mobile-quick-settings__retry-btn:disabled {
        opacity: 0.42;
    }

    .shp-mobile-quick-settings__toast {
        flex: 0 0 auto;
        padding: 8px max(14px, env(safe-area-inset-right)) 8px max(14px, env(safe-area-inset-left));
        border-top: 1px solid var(--b3-theme-primary);
        color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-surface));
        font-size: 13px;
        text-align: center;
    }

    .shp-mobile-quick-settings__panel,
    .shp-mobile-quick-settings__nav-card,
    .shp-mobile-quick-settings__action-card {
        border: 1px solid var(--b3-border-color);
        border-radius: 8px;
        background: var(--b3-theme-surface);
    }

    .shp-mobile-quick-settings__nav-card {
        width: 100%;
        min-height: 64px;
        display: grid;
        grid-template-columns: 40px minmax(0, 1fr) 22px;
        align-items: center;
        gap: 10px;
        padding: 10px;
        color: inherit;
        font: inherit;
        text-align: left;
    }

    .shp-mobile-quick-settings__nav-icon,
    .shp-mobile-quick-settings__action-icon {
        width: 36px;
        height: 36px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
    }

    .shp-mobile-quick-settings__nav-text,
    .shp-mobile-quick-settings__action-text {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
    }

    .shp-mobile-quick-settings__nav-text strong,
    .shp-mobile-quick-settings__action-text strong {
        overflow: hidden;
        color: var(--b3-theme-on-surface);
        font-size: 15px;
        line-height: 1.3;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .shp-mobile-quick-settings__nav-text small,
    .shp-mobile-quick-settings__action-text small {
        overflow: hidden;
        color: var(--b3-theme-on-surface-light);
        font-size: 12px;
        line-height: 1.25;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .shp-mobile-quick-settings__panel {
        padding: 12px;
    }

    .shp-mobile-quick-settings__switch-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
    }

    .shp-mobile-quick-settings__switch-row span,
    .shp-mobile-quick-settings__field-title {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .shp-mobile-quick-settings__switch-row strong,
    .shp-mobile-quick-settings__field-title strong {
        color: var(--b3-theme-on-surface);
        font-size: 15px;
        line-height: 1.3;
    }

    .shp-mobile-quick-settings__switch-row small {
        color: var(--b3-theme-on-surface-light);
        font-size: 12px;
        line-height: 1.25;
    }

    .shp-mobile-quick-settings__field-title {
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
    }

    .shp-mobile-quick-settings__field-title span {
        color: var(--b3-theme-primary);
        font-size: 13px;
    }

    .shp-mobile-quick-settings__panel input[type="range"] {
        width: 100%;
        min-height: 44px;
        accent-color: var(--b3-theme-primary);
    }

    .shp-mobile-quick-settings__action-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .shp-mobile-quick-settings__action-card {
        min-height: 66px;
        display: grid;
        grid-template-columns: 36px 40px minmax(0, 1fr) auto;
        align-items: center;
        gap: 10px;
        padding: 10px;
    }

    .shp-mobile-quick-settings__action-drag-handle {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        min-height: 44px;
        color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
        cursor: grab;
        font-size: 16px;
        letter-spacing: -1px;
        line-height: 1;
        text-align: center;
        touch-action: none;
        user-select: none;
    }

    .shp-mobile-quick-settings__action-drag-handle:hover {
        color: var(--b3-theme-primary);
    }

    .shp-mobile-quick-settings__action-controls {
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
    }

    .shp-mobile-quick-settings__icon-button:disabled {
        opacity: 0.42;
    }

    .shp-mobile-quick-settings__action-list :global(.shp-mobile-quick-settings__sortable-ghost) {
        opacity: 0.45;
        border-color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-surface));
    }

    .shp-mobile-quick-settings__action-list :global(.shp-mobile-quick-settings__sortable-chosen .shp-mobile-quick-settings__action-drag-handle) {
        color: var(--b3-theme-primary);
        cursor: grabbing;
    }

    .shp-mobile-quick-settings__target-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .shp-mobile-quick-settings__target-card {
        width: 100%;
        min-height: 56px;
        display: grid;
        grid-template-columns: 36px minmax(0, 1fr);
        align-items: center;
        gap: 10px;
        padding: 10px;
        border: 1px solid var(--b3-border-color);
        border-radius: 8px;
        color: inherit;
        font: inherit;
        text-align: left;
        background: var(--b3-theme-surface);
    }

    .shp-mobile-quick-settings__target-card--active {
        border-color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-surface));
    }
</style>
