<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { tick } from "svelte";
    import { cubicOut } from "svelte/easing";
    import { fade, fly } from "svelte/transition";
    import { closeOnMobileBack } from "@/libs/mobileDialogNavigation";
    import { floatingPopoverAction } from "@/components/utils/shared/floating-popover-action";
    import WorkspaceIcon from "./WorkspaceIcon.svelte";
    import type { WorkspaceQuickCreateAction } from "./WorkspaceQuickCreateFab.svelte";
    const { t: workspaceMessage, date: formatDisplayDate } = useI18n();

    interface Props {
        today: string;
        loading?: boolean;
        onRefresh: () => void | Promise<void>;
        onOpenAndAppendTemplate: () => void | Promise<void>;
        onOpenCommandPalette?: () => void;
        quickCreateActions: readonly WorkspaceQuickCreateAction[];
        quickCreateMenuOpen?: boolean;
        /** Daily Pulse stats */
        todayTaskCount?: number;
        overdueTaskCount?: number;
        recordCount?: number;
        projectCount?: number;
        reviewStatusText?: string;
        taskManagementEnabled?: boolean;
        showPulse?: boolean;
        onGoTasks?: (filter?: string) => void;
        onGoRecords?: () => void;
        onGoProjects?: () => void;
        onGoReview?: () => void;
        mobile?: boolean;
        onClose?: () => void;
    }

    let {
        today,
        loading = false,
        onRefresh,
        onOpenAndAppendTemplate,
        onOpenCommandPalette,
        quickCreateActions,
        quickCreateMenuOpen = $bindable(false),
        todayTaskCount = 0,
        overdueTaskCount = 0,
        recordCount = 0,
        projectCount = 0,
        reviewStatusText = "0/0",
        taskManagementEnabled = true,
        showPulse = true,
        onGoTasks,
        onGoRecords,
        onGoProjects,
        onGoReview,
        mobile = false,
        onClose,
    }: Props = $props();

    let quickCreateTrigger = $state<HTMLButtonElement>();
    let quickCreateMenu = $state<HTMLDivElement>();
    const naturalDate = $derived(formatNaturalDate(today));

    function closeQuickCreateMenu(): void {
        quickCreateMenuOpen = false;
        quickCreateTrigger?.focus({ preventScroll: true });
    }

    $effect(() => {
        if (!quickCreateMenuOpen || !quickCreateMenu) return;
        const menu = quickCreateMenu;
        const navigation = closeOnMobileBack(menu, closeQuickCreateMenu);
        const dismissOutside = (event: PointerEvent) => {
            if (event.target instanceof Node && !menu.contains(event.target) && !quickCreateTrigger?.contains(event.target)) {
                quickCreateMenuOpen = false;
            }
        };
        document.addEventListener("pointerdown", dismissOutside, true);
        return () => {
            navigation?.destroy();
            document.removeEventListener("pointerdown", dismissOutside, true);
        };
    });

    async function openQuickCreateMenu(last = false): Promise<void> {
        quickCreateMenuOpen = true;
        await tick();
        if (!quickCreateMenuOpen || !quickCreateMenu) return;
        const items = quickCreateMenu.querySelectorAll<HTMLButtonElement>("button");
        items[last ? items.length - 1 : 0]?.focus({ preventScroll: true });
    }

    function onQuickCreateKeydown(event: KeyboardEvent): void {
        if (event.key === "Tab") {
            closeQuickCreateMenu();
            return;
        }
        if (event.key === "Escape") {
            event.preventDefault();
            closeQuickCreateMenu();
            return;
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) || !quickCreateMenu) return;
        const items = Array.from(quickCreateMenu.querySelectorAll("button"));
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const direction = event.key === "ArrowDown" ? 1 : -1;
        const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 :
            (index + direction + items.length) % items.length;
        event.preventDefault();
        items[next]?.focus();
    }

    function menuMotionDuration(duration: number): number {
        return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration;
    }

    function formatNaturalDate(dateStr: string): string {
        if (!dateStr) return "";
        try {
            const [y, m, d] = dateStr.split("-").map(Number);
            if (!y || !m || !d) return dateStr;
            const dt = new Date(y, m - 1, d);
            return formatDisplayDate(dt, { month: "long", day: "numeric", weekday: "long" });
        } catch {
            return dateStr;
        }
    }
</script>

<header class="workspace-header" class:workspace-header--mobile={mobile}>
    <div class="header-top">
        <div class="header-left">
            {#if mobile && onClose}
                <button type="button" class="workspace-mobile-close" onclick={onClose} aria-label={workspaceMessage("workspaces.diary.closeEnhancedDiaryWorkspace")} title={workspaceMessage("mobile.back")}>
                    <WorkspaceIcon name="previous" size={20} />
                </button>
            {/if}
            <div class="header-brand">
                <div>
                    <h1>{workspaceMessage("widget.enhancedDiary.title")}</h1>
                    <p class="header-date" aria-live={mobile ? "polite" : undefined}>{mobile && loading ? workspaceMessage("workspaces.diary.refreshing") : naturalDate}</p>
                </div>
            </div>
        </div>
        <div class="header-right">
            {#if onOpenCommandPalette}
                <button type="button" class="command-entry" onclick={onOpenCommandPalette} aria-label={workspaceMessage("workspaces.diary.searchWorkspace")} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" title="Ctrl/Cmd + K">
                    <WorkspaceIcon name="search" size={15} />
                    <span class="command-label-full">{workspaceMessage("workspaces.diary.searchWorkspace")}</span>
                    <span class="command-label-short">{workspaceMessage("workspaces.favorites.search")}</span>
                    <kbd>Ctrl K</kbd>
                </button>
            {/if}
            {#if mobile}
                <button type="button" class="wk-icon-button quick-create-trigger" bind:this={quickCreateTrigger}
                    aria-label={workspaceMessage("workspaces.diary.quickAdd")} aria-haspopup="menu" aria-expanded={quickCreateMenuOpen}
                    disabled={!quickCreateActions.length}
                    onclick={() => quickCreateMenuOpen ? closeQuickCreateMenu() : openQuickCreateMenu()}
                    onkeydown={(event) => {
                        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                        event.preventDefault();
                        void openQuickCreateMenu(event.key === "ArrowUp");
                    }}>
                    <WorkspaceIcon name="create" size={18} />
                </button>
            {:else}
                <button type="button" class="wk-icon-button" onclick={onRefresh} disabled={loading} title={workspaceMessage("widget.news.refresh")}>
                    <WorkspaceIcon name="refresh" size={16} />
                </button>
            {/if}
            <button type="button" class="wk-btn wk-btn-primary open-today-button" onclick={onOpenAndAppendTemplate}>
                <span class="open-today-full">{workspaceMessage("workspaces.diary.openTodaySDiary")}</span><span class="open-today-short">{workspaceMessage("shell.button.diary")}</span>
            </button>
        </div>
    </div>

    {#if mobile && quickCreateMenuOpen && quickCreateActions.length}
        <div class="quick-create-menu" role="menu" tabindex="-1" aria-label={workspaceMessage("workspaces.diary.quickAdd")} bind:this={quickCreateMenu}
            use:floatingPopoverAction={{ referenceEl: quickCreateTrigger, placement: "bottom-end", offset: 6, shiftPadding: 12, open: quickCreateMenuOpen }}
            in:fly={{ y: -4, duration: menuMotionDuration(150), easing: cubicOut }}
            out:fade={{ duration: menuMotionDuration(120) }}
            onkeydown={onQuickCreateKeydown}>
            {#each quickCreateActions as action (action.icon)}
                <button type="button" role="menuitem" tabindex="-1" onclick={async () => {
                    closeQuickCreateMenu();
                    await action.run();
                }}>
                    <WorkspaceIcon name={action.icon} size={16} />
                    {action.label}
                </button>
            {/each}
        </div>
    {/if}

    {#if showPulse}<div class="daily-pulse">
        {#if taskManagementEnabled}
            <button type="button" class="wk-inline-stat" onclick={() => onGoTasks?.("today")}>
                <span class="wk-inline-stat-value">{todayTaskCount}</span> {workspaceMessage("workspaces.diary.todaySTasks")}
            </button>
            <span class="pulse-sep">·</span>
            <button type="button" class="wk-inline-stat" onclick={() => onGoTasks?.("overdue")}>
                <span class="wk-inline-stat-value" class:stat-danger={overdueTaskCount > 0}>{overdueTaskCount}</span> {workspaceMessage("widget.tasks.overdue")}
            </button>
            <span class="pulse-sep">·</span>
        {/if}
        <button type="button" class="wk-inline-stat" onclick={() => onGoRecords?.()}>
            <span class="wk-inline-stat-value">{recordCount}</span> {workspaceMessage("workspaces.diary.entries")}
        </button>
        {#if taskManagementEnabled}
            <span class="pulse-sep">·</span>
            <button type="button" class="wk-inline-stat" onclick={() => onGoProjects?.()}>
                <span class="wk-inline-stat-value">{projectCount}</span> {workspaceMessage("widget.time.project")}
            </button>
        {/if}
        <span class="pulse-sep">·</span>
        <button type="button" class="wk-inline-stat" onclick={() => onGoReview?.()}>
            <span class="wk-inline-stat-value">{reviewStatusText}</span> {workspaceMessage("workspaces.diary.review")}
        </button>
    </div>{/if}
</header>

<style>
    .workspace-header {
        background: transparent;
        border-bottom: none;
        padding: 20px clamp(20px, 2.5vw, 40px) 16px;
        border-bottom: 1px solid var(--wk-divider);
    }

    .header-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 20px;
    }

    .header-left {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
    }

    .workspace-mobile-close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 44px;
        flex: 0 0 44px;
        padding: 0;
        border: 1px solid var(--wk-border-light);
        border-radius: var(--wk-radius-sm);
        background: var(--wk-bg-card);
        color: var(--wk-ink-secondary);
        cursor: pointer;
    }

    h1 {
        margin: 0 0 2px;
        font-size: 24px;
        font-weight: 720;
        color: var(--wk-ink);
        letter-spacing: -0.02em;
        line-height: 1.22;
    }

    .header-date {
        margin: 4px 0 0;
        color: var(--wk-ink-muted);
        font-size: var(--wk-text-sm);
    }

    .header-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
    }

    .command-entry {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 9px 13px;
        border: 1px solid var(--wk-border-light);
        border-radius: var(--wk-radius-sm);
        background: color-mix(in srgb, var(--wk-bg-card) 88%, transparent);
        color: var(--wk-ink-secondary);
        font-size: var(--wk-text-sm);
        cursor: pointer;
        transition: all var(--wk-transition-fast);
        min-width: min(240px, 24vw);
    }

    .command-entry:hover {
        border-color: var(--wk-primary-border);
        color: var(--wk-ink);
    }

    .command-entry kbd {
        margin-left: auto;
        padding: 1px 6px;
        font-size: 12px;
        font-weight: 500;
        border: 1px solid var(--wk-border-light);
        border-radius: 3px;
        background: var(--wk-bg-card);
        color: var(--wk-ink-secondary);
        font-family: inherit;
    }

    .command-label-short,
    .open-today-short {
        display: none;
    }

    .daily-pulse {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 14px;
        padding-top: 0;
        border-top: none;
        gap: 20px;
    }

    .pulse-sep {
        display: none;
    }

    .daily-pulse :global(.wk-inline-stat) {
        min-height: 32px;
        padding: 4px 0;
        border: 0;
        border-radius: 0;
        background: transparent;
        box-shadow: none;
    }

    .stat-danger {
        color: var(--wk-error) !important;
    }

    @container (max-width: 760px) {
        .workspace-header {
            padding: 20px 16px 16px;
        }

        .header-top {
            flex-direction: column;
            align-items: stretch;
        }

        .command-entry {
            min-width: 0;
            flex: 1;
        }

        .daily-pulse {
            overflow-x: auto;
            flex-wrap: nowrap;
            padding-bottom: 3px;
        }

        h1 {
            font-size: 22px;
        }
    }

    .workspace-header--mobile {
        padding: max(12px, var(--siyuan-homepage-mobile-safe-area-top, env(safe-area-inset-top))) 12px 10px;
    }

    .workspace-header--mobile .header-top {
        flex-direction: row;
        align-items: center;
        gap: 8px;
    }

    .workspace-header--mobile .header-brand {
        min-width: 0;
    }

    .workspace-header--mobile h1,
    .workspace-header--mobile .header-date {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .workspace-header--mobile h1 {
        font-size: 17px;
    }

    .workspace-header--mobile .header-date {
        margin-top: 2px;
        font-size: 11px;
    }

    .workspace-header--mobile .header-right {
        min-width: 0;
        gap: 4px;
    }

    .workspace-header--mobile .header-right :is(.command-entry, .quick-create-trigger, .open-today-button) {
        min-width: 44px;
        min-height: 44px;
    }

    .workspace-header--mobile .command-entry {
        width: 44px;
        flex: 0 0 44px;
        justify-content: center;
        padding: 0;
    }

    .workspace-header--mobile .quick-create-trigger {
        flex: 0 0 44px;
        width: 44px;
        height: 44px;
        padding: 0;
        border: 1px solid var(--wk-border-subtle);
        background: var(--b3-theme-surface);
        color: var(--wk-ink-secondary);
    }

    .workspace-header--mobile .quick-create-trigger[aria-expanded="true"] {
        border-color: var(--wk-primary-border);
        background: var(--wk-primary-subtle);
        color: var(--wk-ink);
    }

    .workspace-header--mobile .quick-create-trigger:active {
        background: color-mix(in srgb, var(--wk-primary) 15%, var(--b3-theme-surface));
    }

    .workspace-header--mobile .quick-create-trigger:focus-visible,
    .quick-create-menu button:focus-visible {
        outline: 2px solid var(--wk-primary);
        outline-offset: -2px;
    }

    .workspace-header--mobile .quick-create-trigger:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .quick-create-menu {
        position: fixed;
        width: min(220px, calc(100vw - 24px));
        max-height: min(60dvh, 320px);
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 6px;
        border: 1px solid var(--wk-border-subtle);
        border-radius: 12px;
        background: var(--b3-theme-surface);
        box-shadow: var(--wk-shadow-popover);
    }

    .workspace-header--mobile .quick-create-menu button[role="menuitem"] {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        min-height: 46px;
        padding: 6px 10px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: var(--wk-ink);
        font-size: var(--wk-text-sm);
        text-align: left;
        cursor: pointer;
    }

    @media (hover: hover) {
        .workspace-header--mobile .quick-create-trigger:hover:not(:active, :disabled) {
            border-color: var(--wk-primary-border);
            background: var(--wk-primary-subtle);
            color: var(--wk-ink);
        }

        .workspace-header--mobile .quick-create-menu button:hover {
            background: var(--wk-primary-subtle);
        }
    }

    .workspace-header--mobile .quick-create-menu button:active {
        background: color-mix(in srgb, var(--wk-primary) 15%, var(--b3-theme-surface));
    }

    .workspace-header--mobile .open-today-button {
        flex: 0 0 auto;
        padding: 0 10px;
        font-size: 13px;
        white-space: nowrap;
    }

    .workspace-header--mobile .command-entry kbd,
    .workspace-header--mobile .command-label-full,
    .workspace-header--mobile .open-today-full {
        display: none;
    }

    .workspace-header--mobile .command-label-short,
    .workspace-header--mobile .open-today-short {
        display: inline;
    }

    .workspace-header--mobile .command-label-short {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
    }

    .workspace-header--mobile .daily-pulse {
        overflow-x: auto;
        flex-wrap: nowrap;
        gap: 10px;
        margin-top: 10px;
        padding-bottom: 2px;
        scrollbar-width: none;
        overscroll-behavior-inline: contain;
        touch-action: pan-x;
    }

    .workspace-header--mobile .daily-pulse::-webkit-scrollbar {
        display: none;
    }

    .workspace-header--mobile .daily-pulse :global(.wk-inline-stat) {
        min-height: 44px;
        padding: 0 8px;
        flex: 0 0 auto;
        white-space: nowrap;
    }

    @container (max-width: 339px) {
        .workspace-header--mobile .header-top {
            flex-direction: column;
            align-items: stretch;
        }

        .workspace-header--mobile .open-today-button {
            flex: 1;
        }
    }
</style>
