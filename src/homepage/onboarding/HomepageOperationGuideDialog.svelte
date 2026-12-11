<script lang="ts">
    import { onMount, onDestroy } from "svelte";
    import { useI18n } from "@/i18n/svelteI18n";

    let { plugin, onClose, onSuppress, readFailed = false }: {
        plugin: object;
        onClose: () => void;
        onSuppress: () => Promise<void>;
        readFailed?: boolean;
    } = $props();
    const { t } = useI18n(() => plugin);
    let errorMessage = $state("");
    let saving = $state(false);
    let closeButton: HTMLButtonElement;
    let destroyed = false;

    onMount(() => closeButton?.focus({ preventScroll: true }));
    onDestroy(() => { destroyed = true; });

    async function suppress() {
        if (saving || destroyed) return;
        saving = true;
        errorMessage = "";
        try {
            await onSuppress();
        } catch (error) {
            if (destroyed) return;
            errorMessage = error instanceof Error ? error.message : t("shell.guide.saveFailed");
            saving = false;
            return;
        }
        if (!destroyed) onClose();
    }

    function close() {
        if (!saving && !destroyed) onClose();
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        close();
    }
</script>

<div class="operation-guide">
    <p class="instruction"><strong>{t("shell.guide.instructions")}</strong></p>
    <div class="menu-items" role="group" aria-label={t("shell.guide.menu")}>
        <span><svg aria-hidden="true"><use href="#iconAdd"></use></svg>{t("shell.button.addWidget")}</span>
        <span><svg aria-hidden="true"><use href="#iconSettings"></use></svg>{t("settings.home.title")}</span>
    </div>
    <p class="description">{t("shell.guide.context")}</p>
    {#if errorMessage || readFailed}<p class="error" role="alert">{errorMessage || t("shell.guide.readFailed")}</p>{/if}
    <div class="actions">
        <button type="button" class="b3-button b3-button--cancel" disabled={saving} onclick={suppress} onkeydown={handleKeydown}>{t("shell.guide.hide")}</button>
        <button type="button" class="b3-button" bind:this={closeButton} disabled={saving} onclick={close} onkeydown={handleKeydown}>{t("common.close")}</button>
    </div>
</div>

<style>
    .operation-guide {
        box-sizing: border-box;
        width: 100%;
        min-width: 0;
        padding: 24px;
        color: var(--b3-theme-on-background, #222);
    }
    p { margin: 0; }
    .instruction { font-size: 20px; font-weight: 600; line-height: 1.6; }
    strong { color: var(--b3-theme-primary, #3578cc); }
    .menu-items { display: flex; flex-wrap: wrap; gap: 12px 24px; margin: 20px 0; }
    .menu-items span { display: inline-flex; align-items: center; gap: 8px; font-weight: 500; }
    svg { width: 18px; height: 18px; fill: currentColor; color: var(--b3-theme-on-surface, #666); }
    .description { color: var(--b3-theme-on-surface, #666); font-size: 14px; line-height: 1.6; }
    .error { color: var(--b3-theme-error, #b3261e); font-size: 14px; line-height: 1.6; margin-top: 12px; }
    .actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin-top: 24px; }
    .actions button { min-height: 36px; min-width: 88px; }
    .actions button:hover { filter: brightness(0.94); }
    .actions button:focus-visible { outline: 2px solid var(--b3-theme-primary, #3578cc); outline-offset: 2px; }
</style>
