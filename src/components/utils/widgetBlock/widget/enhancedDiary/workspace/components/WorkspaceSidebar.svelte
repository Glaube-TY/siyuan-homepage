<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { closeOnMobileBack } from "@/libs/mobileDialogNavigation";
    import WorkspaceIcon, { type WorkspaceIconName } from "./WorkspaceIcon.svelte";
    const { t: workspaceMessage } = useI18n();

    export type WorkspaceTab = "overview" | "tasks" | "projects" | "records" | "plans" | "review" | "calendar" | "globalCalendar" | "notifications" | "settings";

    interface Props {
        activeTab: WorkspaceTab;
        onSelect: (tab: WorkspaceTab) => void;
        notificationCount?: number;
        taskManagementEnabled?: boolean;
        mobile?: boolean;
        onRefresh?: () => void;
        refreshing?: boolean;
        onOpenMore?: () => void;
    }

    let {
        activeTab, onSelect, notificationCount = 0, taskManagementEnabled = true, mobile = false,
        onRefresh, refreshing = false, onOpenMore,
    }: Props = $props();
    let moreSheetOpen = $state(false);

    const mainTabs: Array<{ key: WorkspaceTab; label: string; shortLabel?: string; icon: WorkspaceIconName; requiresTasks?: boolean }> = [
        { key: "overview", label: workspaceMessage("workspaces.diary.overview"), shortLabel: workspaceMessage("mobile.diary.nav.overview"), icon: "overview" },
        { key: "tasks",    label: workspaceMessage("widget.time.task"), shortLabel: workspaceMessage("mobile.diary.nav.tasks"), icon: "tasks", requiresTasks: true },
        { key: "projects", label: workspaceMessage("widget.time.project"), shortLabel: workspaceMessage("mobile.diary.nav.projects"), icon: "projects" },
        { key: "records",  label: workspaceMessage("workspaces.diary.entries"), shortLabel: workspaceMessage("mobile.diary.nav.records"), icon: "records" },
        { key: "plans",    label: workspaceMessage("workspaces.diary.plan"), icon: "plans" },
        { key: "review",   label: workspaceMessage("workspaces.diary.review"), shortLabel: workspaceMessage("mobile.diary.nav.review"), icon: "review" },
    ];

    const auxTabs: Array<{ key: WorkspaceTab; label: string; icon: WorkspaceIconName }> = [
        { key: "calendar",       label: workspaceMessage("workspaces.diary.calendar"),   icon: "calendar" },
        { key: "globalCalendar", label: workspaceMessage("widget.globalCalendar.title"), icon: "calendar" },
        { key: "notifications",  label: workspaceMessage("workspaces.diary.notifications"),   icon: "notifications" },
        { key: "settings",       label: workspaceMessage("mobile.action.settings.label"),   icon: "settings" },
    ];

    const visibleMainTabs = $derived(mainTabs.filter((tab) => taskManagementEnabled || !tab.requiresTasks));
    const mobileTabs = $derived(visibleMainTabs.filter((tab) => tab.key !== "plans" && (tab.key !== "review" || !taskManagementEnabled)));
    const moreTabs = $derived([...visibleMainTabs.filter((tab) => !mobileTabs.includes(tab)), ...auxTabs]);
    const badge = $derived(notificationCount > 99 ? "99+" : notificationCount);

    function openMoreSheet(dialog: HTMLDialogElement) {
        dialog.showModal();
        return { destroy: () => dialog.close() };
    }

    function handleMoreBackdropClick(event: MouseEvent & { currentTarget: HTMLDialogElement }): void {
        if (event.target === event.currentTarget && event.clientY < event.currentTarget.getBoundingClientRect().top) {
            moreSheetOpen = false;
        }
    }
</script>

{#snippet tabButton(tab: (typeof mainTabs)[number], sheet = false)}
    <button
        type="button"
        class:active={activeTab === tab.key}
        aria-current={activeTab === tab.key ? "page" : undefined}
        aria-label={tab.label}
        title={tab.label}
        onclick={() => {
            moreSheetOpen = false;
            onSelect(tab.key);
        }}
    >
        <span class="tab-icon" aria-hidden="true"><WorkspaceIcon name={tab.icon} size={16} /></span>
        <span class="tab-label">{mobile && !sheet ? tab.shortLabel ?? tab.label : tab.label}</span>
        {#if tab.key === "notifications" && notificationCount > 0}
            <span class="notification-badge" aria-label={workspaceMessage("workspaces.diary.unreadNotifications", { value1: String(notificationCount) })}>{badge}</span>
        {/if}
        {#if sheet && activeTab === tab.key}
            <WorkspaceIcon name="check" size={16} />
        {/if}
    </button>
{/snippet}

<nav class="workspace-sidebar" class:workspace-sidebar--mobile={mobile} aria-label={workspaceMessage("workspaces.diary.enhancedDiaryNavigation")}>
    {#if mobile}
        {#each mobileTabs as tab (tab.key)}
            {@render tabButton(tab)}
        {/each}
        <button type="button" class:active={moreTabs.some((tab) => tab.key === activeTab)}
            aria-label={workspaceMessage("workspaces.diary.moreFeatures")} aria-haspopup="dialog" aria-expanded={moreSheetOpen} onclick={() => {
                onOpenMore?.();
                moreSheetOpen = true;
            }}>
            <span class="tab-icon" aria-hidden="true"><WorkspaceIcon name="more" size={16} /></span>
            <span class="tab-label">{workspaceMessage("shell.more")}</span>
            {#if notificationCount > 0}<span class="notification-badge" aria-label={workspaceMessage("workspaces.diary.unreadNotifications", { value1: String(notificationCount) })}>{badge}</span>{/if}
        </button>
    {:else}
        <div class="nav-group">
            <div class="nav-section-label">{workspaceMessage("workspaces.diary.workspace2")}</div>
            {#each visibleMainTabs as tab}
                {@render tabButton(tab)}
            {/each}
        </div>

        <div class="nav-divider"></div>

        <div class="nav-group">
            {#each auxTabs as tab}
                {@render tabButton(tab)}
            {/each}
        </div>
    {/if}
</nav>

{#if mobile && moreSheetOpen}
    <dialog class="workspace-more-sheet" aria-label={workspaceMessage("workspaces.diary.moreFeatures")}
        use:openMoreSheet use:closeOnMobileBack={() => (moreSheetOpen = false)}
        onclick={handleMoreBackdropClick}
        oncancel={(event) => { event.preventDefault(); moreSheetOpen = false; }}>
        <div class="sheet-handle" aria-hidden="true"></div>
        <header>
            <h2>{workspaceMessage("workspaces.diary.moreFeatures")}</h2>
            <button type="button" aria-label={workspaceMessage("workspaces.diary.closeMoreFeatures")} onclick={() => (moreSheetOpen = false)}>
                <WorkspaceIcon name="close" size={18} />
            </button>
        </header>
        <div class="sheet-options">
            {#each moreTabs as tab (tab.key)}
                {@render tabButton(tab, true)}
            {/each}
            {#if onRefresh}
                <div class="sheet-actions">
                    <button type="button" disabled={refreshing} onclick={() => {
                        moreSheetOpen = false;
                        onRefresh();
                    }}>
                        <span class="tab-icon"><WorkspaceIcon name="refresh" size={16} /></span>
                        <span class="tab-label">{refreshing ? workspaceMessage("workspaces.diary.refreshing") : workspaceMessage("workspaces.diary.refreshData")}</span>
                    </button>
                </div>
            {/if}
        </div>
    </dialog>
{/if}

<style>
    .workspace-sidebar {
        border: 0;
        border-right: 1px solid var(--wk-divider);
        border-radius: 0;
        background: var(--b3-theme-surface);
        padding: 14px 11px;
        width: 188px;
        box-sizing: border-box;
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
        box-shadow: none;
    }

    .nav-group {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .nav-section-label {
        font-size: var(--wk-text-xs);
        text-transform: uppercase;
        letter-spacing: 0.07em;
        color: var(--wk-ink-faint);
        padding: 0 10px 10px;
        font-weight: 600;
    }

    .nav-divider {
        height: 1px;
        background: var(--wk-border-light);
        margin: 8px 10px;
    }

    button {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 9px;
        border: none;
        border-radius: 8px;
        background: transparent;
        color: var(--wk-ink-muted);
        padding: 10px 11px;
        cursor: pointer;
        text-align: left;
        font-size: var(--wk-text-base);
        font-weight: 500;
        transition: background var(--wk-transition-fast), color var(--wk-transition-fast), transform var(--wk-transition-fast);
        position: relative;
    }

    button:hover {
        background: var(--wk-primary-subtle);
        color: var(--wk-ink-secondary);
    }

    button.active {
        background: color-mix(in srgb, var(--b3-theme-primary) 9%, transparent);
        color: var(--wk-primary);
        font-weight: 600;
    }

    button.active::before {
        content: "";
        position: absolute;
        left: 1px;
        top: 24%;
        bottom: 24%;
        width: 3px;
        border-radius: 3px;
        background: var(--wk-primary);
    }

    .tab-icon {
        font-size: 16px;
        flex-shrink: 0;
        line-height: 1;
        opacity: 0.72;
        transition: opacity var(--wk-transition-fast);
    }

    button:hover .tab-icon,
    button.active .tab-icon {
        opacity: 1;
    }

    .tab-label {
        flex: 1;
        min-width: 0;
    }

    .notification-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: var(--wk-radius-pill);
        background: var(--wk-error);
        color: var(--b3-theme-on-error, var(--b3-theme-on-primary));
        font-size: 12px;
        font-weight: 700;
        text-align: center;
        flex-shrink: 0;
        line-height: 1;
    }

    /* Medium width: icon-only mode */
    @container (max-width: 1100px) and (min-width: 901px) {
        .workspace-sidebar {
            width: 56px;
            padding: 10px 6px;
        }

        .tab-label,
        .nav-section-label,
        .nav-divider,
        button.active::before {
            display: none;
        }

        button {
            justify-content: center;
            padding: 10px 6px;
            border-radius: var(--wk-radius-sm);
        }

        .notification-badge {
            position: absolute;
            top: 2px;
            inset-inline-end: 2px;
            height: 15px;
            min-width: 15px;
            padding-inline: 4px;
            font-size: 10px;
        }

        .nav-group {
            gap: 4px;
        }
    }

    /* Narrow: horizontal scrollable */
    @container (max-width: 900px) {
        .workspace-sidebar {
            position: fixed;
            z-index: 60;
            left: 12px;
            right: 12px;
            bottom: 10px;
            width: auto;
            flex-direction: row;
            gap: 4px;
            overflow-x: auto;
            overflow-y: hidden;
            border: 1px solid var(--wk-border-subtle);
            padding: 7px 8px calc(7px + env(safe-area-inset-bottom));
            border-radius: 20px;
            box-shadow: var(--wk-shadow-sm);
            background: var(--b3-theme-surface);
        }

        .nav-group {
            display: contents;
        }

        .nav-section-label,
        .nav-divider {
            display: none;
        }

        button {
            flex: 1 0 52px;
            width: auto;
            min-width: 52px;
            box-sizing: border-box;
            flex-direction: column;
            gap: 3px;
            padding: 7px 9px 6px;
            font-size: var(--wk-text-xs);
            text-align: center;
            border-radius: 13px;
        }

        .workspace-sidebar--mobile button {
            flex: 1 1 0;
            min-width: 0;
            min-height: 44px;
            padding-inline: 2px;
        }

        button.active::before {
            left: 20%;
            right: 20%;
            top: auto;
            bottom: 2px;
            width: auto;
            height: 2px;
            border-radius: 1px 1px 0 0;
        }

        .tab-label {
            font-size: 12px;
            white-space: nowrap;
        }

        .notification-badge {
            position: absolute;
            top: 3px;
            right: 5px;
            box-sizing: border-box;
            min-width: 16px;
            height: 16px;
            padding: 0 4px;
            font-size: 11px;
        }
    }

    .workspace-more-sheet::backdrop {
        background: rgb(0 0 0 / 42%);
    }

    .workspace-more-sheet {
        position: fixed;
        inset: auto 0 0;
        width: 100%;
        max-width: 100%;
        max-height: 85dvh;
        margin: 0;
        border: 0;
        overflow: auto;
        overscroll-behavior: contain;
        padding: 8px 12px max(12px, env(safe-area-inset-bottom));
        border-radius: 18px 18px 0 0;
        background: var(--b3-theme-background);
        color: var(--b3-theme-on-background);
    }

    .sheet-handle {
        width: 36px;
        height: 4px;
        margin: 0 auto;
        border-radius: 4px;
        background: var(--b3-border-color);
    }

    .workspace-more-sheet header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-inline-start: 8px;
    }

    .workspace-more-sheet h2 {
        margin: 0;
        font-size: 16px;
    }

    .workspace-more-sheet header button {
        justify-content: center;
        align-items: center;
        width: 44px;
        min-width: 44px;
        height: 44px;
        flex: 0 0 44px;
        padding: 0;
    }

    .workspace-more-sheet .sheet-options button[type="button"] {
        width: 100%;
        min-height: 48px;
        flex-direction: row;
        padding: 8px 12px;
        font-size: 14px;
        text-align: left;
    }

    .sheet-options .tab-label {
        display: block;
        flex: 1;
        font-size: inherit;
    }

    .sheet-actions {
        margin-top: 4px;
        padding-top: 4px;
        border-top: 1px solid var(--wk-border-subtle);
    }

    .sheet-actions button {
        color: var(--wk-ink-secondary);
    }

    .sheet-actions button:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .sheet-options .notification-badge {
        position: static;
    }
</style>
