<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { closeOnMobileBack } from "@/libs/mobileDialogNavigation";
    import WorkspaceIcon from "./WorkspaceIcon.svelte";

    import type { WorkspaceCommand } from "../enhancedDiaryWorkspaceSearch";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        open: boolean;
        commands: WorkspaceCommand[];
        searchContent: (query: string) => WorkspaceCommand[];
        onClose: () => void;
    }

    let { open, commands, searchContent, onClose }: Props = $props();
    let query = $state("");
    let paletteDialog = $state<HTMLDialogElement>();

    function normalize(value: unknown): string {
        return String(value || "").toLowerCase().trim();
    }

    function commandMatches(command: WorkspaceCommand, keyword: string): boolean {
        if (!keyword) return true;
        return [
            command.title,
            command.description,
            command.group,
            ...(command.keywords || []),
        ].some((value) => normalize(value).includes(keyword));
    }

    const filteredCommands = $derived.by(() => {
        const keyword = normalize(query);
        return [...commands.filter((command) => commandMatches(command, keyword)), ...searchContent(keyword)];
    });

    $effect(() => {
        if (!open || !paletteDialog || paletteDialog.open) return;
        query = "";
        paletteDialog.showModal();
    });

    function closePalette(): void {
        paletteDialog?.close();
        onClose();
    }

    function closeFromBackdrop(event: MouseEvent): void {
        if (event.target === paletteDialog) closePalette();
    }

    async function runCommand(command: WorkspaceCommand): Promise<void> {
        if (command.disabled) return;
        closePalette();
        await command.run();
    }

    function applyPaletteShortcut(event: KeyboardEvent): void {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closePalette();
            return;
        }
        if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
        const firstEnabledCommand = filteredCommands.find((command) => !command.disabled);
        if (!firstEnabledCommand) return;
        event.preventDefault();
        void runCommand(firstEnabledCommand);
    }
</script>

{#if open}
    <dialog
        bind:this={paletteDialog}
        use:closeOnMobileBack={closePalette}
        class="command-palette"
        aria-label={workspaceMessage("workspaces.diary.searchWorkspace")}
        onclick={closeFromBackdrop}
        onkeydown={applyPaletteShortcut}
        oncancel={(event) => { event.preventDefault(); closePalette(); }}
    >
        <header>
            <input
                type="search"
                aria-label={workspaceMessage("workspaces.diary.searchWorkspaceContentAndCommands")}
                placeholder={workspaceMessage("workspaces.diary.searchWorkspaceContentAndCommands")}
                bind:value={query}
            />
            <button type="button" aria-label={workspaceMessage("workspaces.chart.closeSearch")} onclick={closePalette}>
                <WorkspaceIcon name="close" size={14} />
            </button>
        </header>

        <div class="command-list">
            {#if filteredCommands.length === 0}
                <div class="empty-state">{workspaceMessage("workspaces.diary.noMatches")}</div>
            {:else}
                {#each filteredCommands as command (command.id)}
                    <button
                        type="button"
                        class="command-item"
                        disabled={command.disabled}
                        onclick={() => runCommand(command)}
                    >
                        <span class="command-group">{command.group}</span>
                        <span class="command-main">
                            <strong>{command.title}</strong>
                            {#if command.description}<small>{command.description}</small>{/if}
                        </span>
                    </button>
                {/each}
            {/if}
        </div>

        <footer>
            <span>{workspaceMessage("workspaces.diary.enterToRun")}</span>
            <span>{workspaceMessage("workspaces.diary.escToClose")}</span>
        </footer>
    </dialog>
{/if}

<style>
    .command-palette::backdrop {
        background: var(--b3-mask-background, rgba(0, 0, 0, 0.28));
    }

    .command-palette[open] {
        position: fixed;
        top: 72px;
        right: auto;
        left: 50%;
        transform: translateX(-50%);
        width: min(680px, calc(100vw - 36px));
        max-height: min(680px, calc(100dvh - 120px));
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        border: 1px solid var(--wk-border);
        border-radius: 12px;
        background: var(--wk-background);
        color: var(--wk-ink);
        box-shadow: var(--wk-shadow-dialog);
        overflow: hidden;
    }

    header {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px;
        border-bottom: 1px solid var(--wk-border);
        background: var(--wk-surface);
    }

    input {
        width: 100%;
        min-width: 0;
        height: 38px;
        border: 1px solid var(--wk-border);
        border-radius: 8px;
        background: var(--wk-background);
        color: var(--wk-ink);
        padding: 0 12px;
        font-size: 14px;
        outline: none;
    }

    input:focus {
        border-color: var(--wk-primary);
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--wk-primary) 18%, transparent);
    }

    header button {
        width: 32px;
        height: 32px;
        border: none;
        border-radius: 7px;
        background: transparent;
        color: var(--wk-ink-secondary);
        font-size: 20px;
        cursor: pointer;
        flex-shrink: 0;
    }

    header button:hover {
        background: var(--wk-background);
        color: var(--wk-primary);
    }

    .command-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 10px;
        overflow: auto;
    }

    .command-item {
        display: grid;
        flex: 0 0 auto;
        grid-template-columns: 84px minmax(0, 1fr);
        gap: 12px;
        align-items: center;
        width: 100%;
        border: 1px solid transparent;
        border-radius: 9px;
        background: transparent;
        color: var(--wk-ink-secondary);
        padding: 10px 12px;
        text-align: left;
        cursor: pointer;
    }

    .command-item:hover:not(:disabled),
    .command-item:focus-visible {
        border-color: color-mix(in srgb, var(--wk-primary) 22%, transparent);
        background: color-mix(in srgb, var(--wk-primary) 7%, transparent);
        outline: none;
    }

    .command-item:disabled {
        cursor: not-allowed;
        opacity: 0.45;
    }

    .command-group {
        width: fit-content;
        max-width: 100%;
        border-radius: 999px;
        border: 1px solid color-mix(in srgb, var(--wk-primary) 24%, transparent);
        background: color-mix(in srgb, var(--wk-primary) 10%, transparent);
        color: var(--wk-primary);
        padding: 2px 8px;
        font-size: 12px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .command-main {
        min-width: 0;
    }

    .command-main strong,
    .command-main small {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .command-main strong {
        font-size: 14px;
        color: var(--wk-ink);
    }

    .command-main small {
        margin-top: 3px;
        font-size: 12px;
        color: var(--wk-ink-secondary);
    }

    .empty-state {
        padding: 26px 12px;
        text-align: center;
        color: var(--wk-ink-secondary);
        font-size: 13px;
    }

    footer {
        display: flex;
        justify-content: flex-end;
        gap: 12px;
        border-top: 1px solid var(--wk-border);
        background: var(--wk-surface);
        padding: 9px 12px;
        color: var(--wk-ink-secondary);
        font-size: 12px;
    }

    @container (max-width: 640px) {
        .command-palette[open] {
            top: 36px;
        }

        .command-item {
            grid-template-columns: 1fr;
            gap: 6px;
        }

        footer {
            justify-content: flex-start;
            flex-wrap: wrap;
        }
    }
</style>
