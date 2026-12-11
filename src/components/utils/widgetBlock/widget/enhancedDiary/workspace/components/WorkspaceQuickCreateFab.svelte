<script module lang="ts">
    import type { I18n } from "@/i18n/createI18n";
    import type { WorkspaceIconName } from "./WorkspaceIcon.svelte";

    export interface WorkspaceQuickCreateAction {
        label: string;
        badge: string;
        icon: WorkspaceIconName;
        run: () => void | Promise<void>;
    }

    export function getWorkspaceQuickCreateActions(
        workspaceMessage: I18n["t"],
        taskManagementEnabled: boolean,
        onCreateTask: () => void,
        onCreateRecord: () => void,
        onOpenAndAppendTemplate: () => void | Promise<void>,
    ): WorkspaceQuickCreateAction[] {
        const createTask: WorkspaceQuickCreateAction = {
            label: workspaceMessage("workspaces.diary.newTask"), badge: workspaceMessage("workspaces.diary.tasks5"), icon: "tasks", run: onCreateTask,
        };
        return [
            ...(taskManagementEnabled ? [createTask] : []),
            { label: workspaceMessage("workspaces.diary.quickEntry"), badge: workspaceMessage("workspaces.diary.entries"), icon: "records", run: onCreateRecord },
            { label: workspaceMessage("workspaces.diary.openAndFillInTemplate"), badge: workspaceMessage("workspaces.diary.diary"), icon: "diary", run: onOpenAndAppendTemplate },
        ];
    }
</script>

<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { closeOnMobileBack } from "@/libs/mobileDialogNavigation";
    import WorkspaceIcon from "./WorkspaceIcon.svelte";
    const { t: workspaceMessage } = useI18n();

    let { actions }: { actions: readonly WorkspaceQuickCreateAction[] } = $props();

    let expanded = $state(false);

    async function runAction(action: () => void | Promise<void>): Promise<void> {
        expanded = false;
        await action();
    }
</script>

<div class="quick-create-fab">
    {#if expanded}
        <div class="fab-menu" use:closeOnMobileBack={() => (expanded = false)}>
            {#each actions as action (action.icon)}
                <button type="button" onclick={() => runAction(action.run)}>
                    <span>{action.badge}</span>
                    <strong>{action.label}</strong>
                </button>
            {/each}
        </div>
    {/if}

    <button
        type="button"
        class="fab-button"
        class:expanded
        aria-expanded={expanded}
        aria-label={expanded ? workspaceMessage("workspaces.diary.closeQuickAdd") : workspaceMessage("workspaces.diary.openQuickAdd")}
        onclick={() => (expanded = !expanded)}
    >
        <WorkspaceIcon name={expanded ? "close" : "create"} size={22} />
    </button>
</div>

<style>
    .quick-create-fab {
        position: fixed;
        right: 28px;
        bottom: 28px;
        z-index: 50;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 10px;
        pointer-events: none;
    }

    .fab-menu,
    .fab-button {
        pointer-events: auto;
    }

    .fab-menu {
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: 210px;
        border: 1px solid var(--wk-border);
        border-radius: 10px;
        background: var(--wk-background);
        box-shadow: var(--wk-shadow-popover);
        padding: 8px;
    }

    .fab-menu button {
        display: grid;
        grid-template-columns: 42px minmax(0, 1fr);
        align-items: center;
        gap: 10px;
        width: 100%;
        border: 1px solid transparent;
        border-radius: 8px;
        background: transparent;
        color: var(--wk-ink-secondary);
        padding: 8px;
        text-align: left;
        cursor: pointer;
    }

    .fab-menu button:hover {
        border-color: color-mix(in srgb, var(--wk-primary) 24%, transparent);
        background: color-mix(in srgb, var(--wk-primary) 7%, transparent);
    }

    .fab-menu span {
        width: fit-content;
        border-radius: 999px;
        background: color-mix(in srgb, var(--wk-primary) 10%, transparent);
        color: var(--wk-primary);
        border: 1px solid color-mix(in srgb, var(--wk-primary) 24%, transparent);
        padding: 2px 7px;
        font-size: 12px;
        line-height: 1.4;
    }

    .fab-menu strong {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 13px;
        color: var(--wk-ink);
    }

    .fab-button {
        width: 48px;
        height: 48px;
        border: 1px solid var(--wk-primary);
        border-radius: 999px;
        background: var(--wk-primary);
        color: var(--b3-theme-on-primary);
        cursor: pointer;
        box-shadow: var(--wk-shadow-elevated);
        transition: filter 0.14s;
        display: inline-flex;
        align-items: center;
        justify-content: center;
    }

    .fab-button:hover {
        filter: brightness(1.06);
    }

    @container (max-width: 900px) {
        .quick-create-fab {
            right: 16px;
            bottom: calc(104px + env(safe-area-inset-bottom));
        }

        .fab-menu {
            width: min(210px, calc(100cqw - 32px));
        }
    }
</style>
