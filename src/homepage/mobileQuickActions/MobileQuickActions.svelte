<script lang="ts">
    import { provideI18n, useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import MobileQuickActionIcon from "./MobileQuickActionIcon.svelte";
    import { registerMobileDialogNavigation } from "@/libs/mobileDialogNavigation";
    import { bindMobileThemeTokenGuard } from "@/libs/mobileThemeTokenGuard";
    import { subscribeMusicPlaybackPresence } from "@/components/utils/widgetBlock/widget/musicPlayer/musicPlaybackPresence";
    import { observeMobileQuickActionsHost } from "./mobileQuickActionsHost";
    import {
        DEFAULT_MOBILE_QUICK_ACTION_BOTTOM_GAP,
        DEFAULT_MOBILE_QUICK_ACTION_BUTTON_SIZE,
        DEFAULT_MOBILE_QUICK_ACTION_TOP_GAP,
        MOBILE_QUICK_ACTION_LIST_GAP,
        normalizeMobileQuickActionButtonSize,
        normalizeMobileQuickActionsPosition,
        resolveMobileQuickActionsPlacement,
        type MobileQuickActionsPosition,
    } from "./mobileQuickActionsConfig";

    export interface MobileQuickAction {
        id: string;
        label: string;
        description?: string;
        icon?: string;
        run: () => void | Promise<void>;
        disabled?: boolean;
    }

    interface Props {
        plugin: object;
        actions: MobileQuickAction[];
        buttonSize: number;
        mainIcon?: string;
        position?: MobileQuickActionsPosition;
        onPositionChange?: (position: MobileQuickActionsPosition, options?: { immediate?: boolean }) => void | Promise<void>;
    }

    let {
        plugin,
        actions,
        buttonSize = DEFAULT_MOBILE_QUICK_ACTION_BUTTON_SIZE,
        mainIcon = "iconhomepage",
        position,
        onPositionChange,
    }: Props = $props();
    provideI18n(() => plugin);
    const { t } = useI18n();

    let expanded = $state(false);
    let busyActionId = $state<string | null>(null);
    let rootEl = $state<HTMLDivElement | null>(null);
    let draggedPosition = $state<MobileQuickActionsPosition>();
    let draftPosition = $state<MobileQuickActionsPosition>();
    let viewportHeight = $state(window.visualViewport?.height ?? window.innerHeight);
    let viewportTop = $state(0);
    let topGap = $state(DEFAULT_MOBILE_QUICK_ACTION_TOP_GAP);
    let bottomGap = $state(DEFAULT_MOBILE_QUICK_ACTION_BOTTOM_GAP);
    let hiddenForOverlay = $state(false);
    let visibleNotices = $state<DOMRect[]>([]);
    let dragging = $state(false);
    let dragPointerId: number | null = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragOffsetY = 0;
    let dragActivated = false;
    let longPressTimer: number | null = null;
    let musicPlaybackActive = $state(false);
    const normalizedButtonSize = $derived(normalizeMobileQuickActionButtonSize(buttonSize));
    const mainIconSize = $derived(Math.round(normalizedButtonSize * 0.42));
    const viewportOptions = $derived({ viewportHeight, topGap, bottomGap, buttonSize: normalizedButtonSize });
    const placement = $derived(resolveMobileQuickActionsPlacement(draftPosition ?? draggedPosition ?? position, viewportOptions));
    const restingTop = $derived(viewportTop + placement.position.y);
    const noticeLimit = $derived.by(() => {
        if (expanded || dragging || !rootEl || visibleNotices.length === 0) return Infinity;
        const { left, right } = rootEl.getBoundingClientRect();
        const notices = visibleNotices.filter((rect) => rect.left < right && rect.right > left &&
            rect.top < restingTop + normalizedButtonSize && rect.bottom > restingTop);
        return Math.min(...notices.map((rect) => rect.top - normalizedButtonSize - 8));
    });
    const noticeObscuresButton = $derived(noticeLimit < viewportTop + topGap);
    const displayedTop = $derived(Math.max(viewportTop + topGap, Math.min(restingTop, noticeLimit)));
    const positionStyle = $derived(
        `--shp-mobile-quick-action-size: ${normalizedButtonSize}px; --shp-mobile-quick-action-y: ${displayedTop}px;` +
        `--shp-mobile-quick-action-list-gap: ${MOBILE_QUICK_ACTION_LIST_GAP}px; --shp-mobile-quick-action-list-max-height: ${placement.listMaxHeight}px;`
    );

    function closeActions(): void {
        expanded = false;
    }

    function toggleActions(): void {
        if (dragging || hiddenForOverlay) return;
        expanded = !expanded;
    }

    function syncViewport(): void {
        const viewport = window.visualViewport;
        viewportHeight = viewport?.height ?? window.innerHeight;
        viewportTop = viewport?.offsetTop ?? 0;
        if (!rootEl) return;
        const style = getComputedStyle(rootEl);
        topGap = Math.max(DEFAULT_MOBILE_QUICK_ACTION_TOP_GAP, parseFloat(style.getPropertyValue("--shp-mobile-quick-action-safe-top")) || 0);
        bottomGap = Math.max(DEFAULT_MOBILE_QUICK_ACTION_BOTTOM_GAP, parseFloat(style.getPropertyValue("--shp-mobile-quick-action-safe-bottom")) || 0);
    }

    function clearLongPressTimer(): void {
        if (longPressTimer !== null) {
            window.clearTimeout(longPressTimer);
            longPressTimer = null;
        }
    }

    function readPointerPosition(event: PointerEvent): MobileQuickActionsPosition {
        return normalizeMobileQuickActionsPosition({
            side: event.clientX < window.innerWidth / 2 ? "left" : "right",
            y: Math.max(0, event.clientY - viewportTop - dragOffsetY),
        }, viewportOptions);
    }

    function startDragging(): void {
        dragActivated = true;
        dragging = true;
        closeActions();
    }

    function handleMainPointerDown(event: PointerEvent): void {
        if (event.button !== 0 || dragPointerId !== null) return;
        dragPointerId = event.pointerId;
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        dragOffsetY = Math.min(
            normalizedButtonSize,
            Math.max(0, event.clientY - (event.currentTarget as HTMLElement).getBoundingClientRect().top),
        );
        dragActivated = false;
        clearLongPressTimer();
        longPressTimer = window.setTimeout(startDragging, 360);
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    }

    function handleMainPointerMove(event: PointerEvent): void {
        if (dragPointerId !== event.pointerId) return;
        const moved = Math.hypot(event.clientX - dragStartX, event.clientY - dragStartY);
        if (!dragActivated && moved > 10) {
            clearLongPressTimer();
        }
        if (!dragActivated) return;
        event.preventDefault();
        if (draftPosition || moved > 2) draftPosition = readPointerPosition(event);
    }

    function handleMainPointerUp(event: PointerEvent): void {
        if (dragPointerId !== event.pointerId) return;
        clearLongPressTimer();
        if (dragActivated) {
            if (draftPosition && !hiddenForOverlay) {
                draggedPosition = readPointerPosition(event);
                void onPositionChange?.(draggedPosition, { immediate: true });
            }
        } else {
            toggleActions();
        }
        dragging = false;
        dragActivated = false;
        draftPosition = undefined;
        dragPointerId = null;
        try {
            (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
        } catch {
            // ignore pointer capture release errors
        }
    }

    function handleMainPointerCancel(event: PointerEvent): void {
        if (dragPointerId !== event.pointerId) return;
        clearLongPressTimer();
        dragging = false;
        dragActivated = false;
        draftPosition = undefined;
        dragPointerId = null;
    }

    async function handleActionClick(action: MobileQuickAction): Promise<void> {
        if (action.disabled || busyActionId) return;
        closeActions();
        busyActionId = action.id;
        try {
            await action.run();
        } catch {
            // Keep the floating control resilient; individual actions own user-facing errors.
        } finally {
            busyActionId = null;
        }
    }

    onMount(() => {
        syncViewport();
        const unsubscribeMusicPlayback = subscribeMusicPlaybackPresence((presence) => {
            musicPlaybackActive = presence.isPlaying;
        });
        const stopHostObservation = observeMobileQuickActionsHost((modalOpen, notices) => {
            hiddenForOverlay = modalOpen;
            visibleNotices = notices;
            if (modalOpen) closeActions();
        });
        const host = rootEl?.closest<HTMLElement>("[data-siyuan-homepage-mobile-quick-actions=true]");
        const unbindTheme = host && bindMobileThemeTokenGuard(host);
        const viewport = window.visualViewport;
        window.addEventListener("resize", syncViewport);
        window.addEventListener("orientationchange", syncViewport);
        viewport?.addEventListener("resize", syncViewport);
        viewport?.addEventListener("scroll", syncViewport);
        return () => {
            clearLongPressTimer();
            unsubscribeMusicPlayback();
            stopHostObservation();
            unbindTheme?.();
            window.removeEventListener("resize", syncViewport);
            window.removeEventListener("orientationchange", syncViewport);
            viewport?.removeEventListener("resize", syncViewport);
            viewport?.removeEventListener("scroll", syncViewport);
        };
    });

    $effect(() => {
        if (expanded && rootEl) {
            return registerMobileDialogNavigation(closeActions, undefined, rootEl).unregister;
        }
    });

    $effect(() => {
        position;
        draggedPosition = undefined;
    });
</script>

{#if expanded}
    <button type="button" class="siyuan-homepage-mobile-quick-actions__backdrop" aria-label={t("mobile.closeQuickActions")} onclick={closeActions}></button>
{/if}
<div
    bind:this={rootEl}
    class="siyuan-homepage-mobile-quick-actions"
    class:is-expanded={expanded}
    class:is-dragging={dragging}
    class:is-hidden-for-overlay={hiddenForOverlay}
    class:is-muted-for-notice={noticeObscuresButton}
    class:side-left={placement.position.side === "left"}
    class:side-right={placement.position.side === "right"}
    class:opens-downward={placement.opensDownward}
    aria-hidden={hiddenForOverlay ? "true" : undefined}
    inert={hiddenForOverlay}
    style={positionStyle}
>
    {#if expanded}
        <div class="siyuan-homepage-mobile-quick-actions__list" role="menu" aria-label={t("mobile.mobileQuickActions")}>
            {#each actions as action (action.id)}
                <button
                    type="button"
                    class="siyuan-homepage-mobile-quick-actions__item"
                    role="menuitem"
                    title={action.description || action.label}
                    disabled={action.disabled || busyActionId !== null}
                    onclick={() => void handleActionClick(action)}
                >
                    <span class="siyuan-homepage-mobile-quick-actions__item-icon">
                        <MobileQuickActionIcon name={action.icon} />
                    </span>
                    <span class="siyuan-homepage-mobile-quick-actions__item-text">
                        <span class="siyuan-homepage-mobile-quick-actions__item-label">{action.label}</span>
                        {#if action.description}
                            <span class="siyuan-homepage-mobile-quick-actions__item-description">{action.description}</span>
                        {/if}
                    </span>
                </button>
            {/each}
        </div>
    {/if}

    <button
        type="button"
        class="siyuan-homepage-mobile-quick-actions__main"
        class:music-is-playing={musicPlaybackActive}
        aria-label={expanded ? t("mobile.collapseMobileQuickActions") : musicPlaybackActive ? t("mobile.musicIsPlayingExpandQuickActions") : t("mobile.expandMobileQuickActions")}
        aria-expanded={expanded}
        title={expanded ? t("mobile.collapseQuickActions") : t("mobile.expandQuickActions")}
        onpointerdown={handleMainPointerDown}
        onpointermove={handleMainPointerMove}
        onpointerup={handleMainPointerUp}
        onpointercancel={handleMainPointerCancel}
        onclick={(event) => { if (event.detail === 0) toggleActions(); }}
    >
        <span class="siyuan-homepage-mobile-quick-actions__main-icon">
            <SiyuanIcon name={mainIcon || "iconhomepage"} size={mainIconSize} />
        </span>
        {#if musicPlaybackActive}
            <span class="siyuan-homepage-mobile-quick-actions__playing-indicator" aria-hidden="true">
                <i></i><i></i><i></i>
            </span>
        {/if}
    </button>
</div>

<style lang="scss">
    .siyuan-homepage-mobile-quick-actions__backdrop {
        position: fixed;
        inset: 0;
        z-index: 79;
        padding: 0;
        border: 0;
        background: rgb(0 0 0 / 28%);
    }

    .siyuan-homepage-mobile-quick-actions {
        --shp-mobile-quick-action-safe-top: env(safe-area-inset-top, 0px);
        --shp-mobile-quick-action-safe-bottom: env(safe-area-inset-bottom, 0px);
        position: fixed;
        top: var(--shp-mobile-quick-action-y);
        z-index: 80;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        width: var(--shp-mobile-quick-action-size);
        height: var(--shp-mobile-quick-action-size);
        pointer-events: none;
        transition: opacity 0.12s ease;
    }

    .siyuan-homepage-mobile-quick-actions.is-hidden-for-overlay {
        opacity: 0;
        visibility: hidden;
    }

    .siyuan-homepage-mobile-quick-actions.is-muted-for-notice {
        opacity: 0.32;
    }

    .siyuan-homepage-mobile-quick-actions.side-right {
        right: max(14px, env(safe-area-inset-right));
        left: auto;
    }

    .siyuan-homepage-mobile-quick-actions.side-left {
        left: max(14px, env(safe-area-inset-left));
        right: auto;
    }

    .siyuan-homepage-mobile-quick-actions.is-dragging {
        transition: none;
    }

    .siyuan-homepage-mobile-quick-actions__main,
    .siyuan-homepage-mobile-quick-actions__item {
        pointer-events: auto;
        border: 1px solid color-mix(in srgb, var(--b3-theme-primary) 28%, var(--b3-border-color));
        color: var(--b3-theme-on-background);
        background: color-mix(in srgb, var(--b3-theme-background) 92%, var(--b3-theme-primary) 8%);
        box-shadow: 0 10px 28px rgba(15, 23, 42, 0.18);
        font: inherit;
        -webkit-tap-highlight-color: transparent;
    }

    .siyuan-homepage-mobile-quick-actions__main {
        position: relative;
        width: var(--shp-mobile-quick-action-size);
        height: var(--shp-mobile-quick-action-size);
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--b3-theme-primary);
        touch-action: none;
        user-select: none;
    }

    .siyuan-homepage-mobile-quick-actions__main.music-is-playing {
        border-color: color-mix(in srgb, var(--b3-theme-primary) 72%, white);
        box-shadow: 0 0 0 4px color-mix(in srgb, var(--b3-theme-primary) 16%, transparent), 0 10px 28px rgba(15, 23, 42, 0.22);
    }

    .siyuan-homepage-mobile-quick-actions__main.music-is-playing::before {
        content: "";
        position: absolute;
        inset: -6px;
        border: 2px solid color-mix(in srgb, var(--b3-theme-primary) 52%, transparent);
        border-radius: 50%;
        pointer-events: none;
        animation: mobile-music-pulse 1.8s ease-out infinite;
    }

    .siyuan-homepage-mobile-quick-actions__playing-indicator {
        position: absolute;
        right: -3px;
        bottom: -2px;
        display: inline-flex;
        align-items: flex-end;
        justify-content: center;
        gap: 2px;
        width: 22px;
        height: 22px;
        padding: 5px 4px;
        border: 2px solid var(--b3-theme-background);
        border-radius: 50%;
        background: var(--b3-theme-primary);
        box-sizing: border-box;
        box-shadow: 0 3px 9px rgba(15, 23, 42, 0.28);
    }

    .siyuan-homepage-mobile-quick-actions__playing-indicator i {
        width: 2px;
        height: 8px;
        border-radius: 999px;
        background: var(--b3-theme-on-primary);
        transform-origin: bottom;
        animation: mobile-music-equalizer 0.78s ease-in-out infinite alternate;
    }

    .siyuan-homepage-mobile-quick-actions__playing-indicator i:nth-child(2) {
        height: 11px;
        animation-delay: -0.42s;
    }

    .siyuan-homepage-mobile-quick-actions__playing-indicator i:nth-child(3) {
        height: 6px;
        animation-delay: -0.18s;
    }

    @keyframes mobile-music-pulse {
        0% { opacity: 0.8; transform: scale(0.92); }
        75%, 100% { opacity: 0; transform: scale(1.16); }
    }

    @keyframes mobile-music-equalizer {
        from { transform: scaleY(0.35); }
        to { transform: scaleY(1); }
    }

    @media (prefers-reduced-motion: reduce) {
        .siyuan-homepage-mobile-quick-actions,
        .siyuan-homepage-mobile-quick-actions__main-icon {
            transition: none;
        }
        .siyuan-homepage-mobile-quick-actions__main.music-is-playing::before,
        .siyuan-homepage-mobile-quick-actions__playing-indicator i {
            animation: none;
        }
    }

    .siyuan-homepage-mobile-quick-actions.is-expanded .siyuan-homepage-mobile-quick-actions__main {
        color: var(--b3-theme-on-primary);
        background: var(--b3-theme-primary);
    }

    .siyuan-homepage-mobile-quick-actions__main-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.18s ease;
    }

    .siyuan-homepage-mobile-quick-actions.is-expanded .siyuan-homepage-mobile-quick-actions__main-icon {
        transform: rotate(-8deg) scale(1.04);
    }

    .siyuan-homepage-mobile-quick-actions__list {
        position: absolute;
        bottom: calc(100% + var(--shp-mobile-quick-action-list-gap));
        max-height: var(--shp-mobile-quick-action-list-max-height);
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 8px;
        padding: 2px;
        overflow-y: auto;
        overscroll-behavior: contain;
        pointer-events: auto;
        touch-action: pan-y;
        -webkit-overflow-scrolling: touch;
    }

    .siyuan-homepage-mobile-quick-actions.opens-downward .siyuan-homepage-mobile-quick-actions__list {
        top: calc(100% + var(--shp-mobile-quick-action-list-gap));
        bottom: auto;
    }

    .siyuan-homepage-mobile-quick-actions.side-right .siyuan-homepage-mobile-quick-actions__list {
        right: 0;
    }

    .siyuan-homepage-mobile-quick-actions.side-left .siyuan-homepage-mobile-quick-actions__list {
        left: 0;
    }

    .siyuan-homepage-mobile-quick-actions__item {
        min-width: 172px;
        max-width: min(78vw, 260px);
        min-height: 46px;
        flex: 0 0 auto;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 8px 11px;
        text-align: left;
    }

    .siyuan-homepage-mobile-quick-actions__item:disabled {
        cursor: default;
        opacity: 0.62;
    }

    .siyuan-homepage-mobile-quick-actions__item-icon {
        width: 30px;
        height: 30px;
        border-radius: 7px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 auto;
        color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
    }

    .siyuan-homepage-mobile-quick-actions__item-text {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .siyuan-homepage-mobile-quick-actions__item-label {
        overflow: hidden;
        color: var(--b3-theme-on-background);
        font-size: 14px;
        line-height: 1.25;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .siyuan-homepage-mobile-quick-actions__item-description {
        overflow: hidden;
        color: var(--b3-theme-on-surface-light);
        font-size: 12px;
        line-height: 1.2;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .siyuan-homepage-mobile-quick-actions__main:active,
    .siyuan-homepage-mobile-quick-actions__item:active {
        transform: translateY(1px);
    }
</style>
