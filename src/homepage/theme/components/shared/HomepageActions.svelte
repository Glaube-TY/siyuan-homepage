<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { tick } from "svelte";
    import { dismissHomepageMenu, homepageNavigationIndex } from "./homepageKeyboard";
    import { floatingPopoverAction } from "@/components/utils/shared/floating-popover-action";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
    import { getButtonActionMeta } from "@/homepage/buttonRegistry";
    import type { HomepageActionsModel } from "../../api/types";

    const { t } = useI18n();
    interface Props {
        actions: HomepageActionsModel;
        compact?: boolean;
        exclude?: readonly string[];
        menuAlign?: "start" | "end";
    }
    let { actions, compact = false, exclude = [], menuAlign = "start" }: Props = $props();
    let overflowOpen = $state(false);
    let overflowButton: HTMLButtonElement | undefined = $state();
    let overflowMenu: HTMLDivElement | undefined = $state();
    let excluded = $derived(new Set(exclude));
    let visibleItems = $derived(actions.items.filter((item) => !excluded.has(item.id) && !excluded.has(item.action)));
    let primary = $derived(visibleItems.filter((item) => item.placement === "primary"));
    let overflow = $derived(visibleItems.filter((item) => item.placement === "overflow"));

    function closeOverflow(focusTrigger = true): void {
        overflowOpen = false;
        dismissHomepageMenu(overflowButton, focusTrigger);
    }

    function menuItems(): HTMLButtonElement[] {
        return Array.from(overflowMenu?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
    }

    async function openOverflow(last = false): Promise<void> {
        overflowOpen = true;
        await tick();
        const items = menuItems();
        items[last ? items.length - 1 : 0]?.focus({ preventScroll: true });
    }

    function handleOutsideClick(event: PointerEvent): void {
        if (!overflowOpen || !(event.target instanceof Node)) return;
        if (overflowButton?.contains(event.target) || overflowMenu?.contains(event.target)) return;
        closeOverflow();
    }

    function handleWindowKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape" && overflowOpen) {
            event.preventDefault();
            closeOverflow();
            return;
        }
        if (event.target === overflowButton && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            void openOverflow(event.key === "ArrowUp");
            return;
        }
        if (!overflowOpen || !(event.target instanceof HTMLButtonElement) || !overflowMenu?.contains(event.target)) return;
        if (event.key === "Tab") {
            closeOverflow();
            return;
        }
        const items = menuItems();
        const next = homepageNavigationIndex(event.key, items.indexOf(event.target), items.length, true);
        if (next === undefined) return;
        event.preventDefault();
        items[next]?.focus({ preventScroll: true });
    }

    async function invokeOverflowAction(id: string): Promise<void> {
        closeOverflow();
        await actions.invoke(id);
    }

    $effect(() => {
        if (overflow.length === 0) overflowOpen = false;
    });
</script>

<svelte:window onclick={handleOutsideClick} onkeydown={handleWindowKeydown} />

<div class="hp-actions" data-hp-context-region="actions" class:hp-actions--compact={compact} role="navigation" aria-label={t("shell.homepageActions")}>
    <div class="hp-actions__primary">
        {#each primary as item (item.id)}
            <button class="hp-action" type="button" data-hp-action={item.action} aria-label={compact ? item.label : undefined} title={item.shortcut ? `${item.label} · ${item.shortcut}` : item.label} onclick={() => void actions.invoke(item.id)}>
                {#if item.iconName}<span class="hp-action__icon" aria-hidden="true"><SiyuanIcon name={item.iconName} size={14} /></span>{/if}
                {#if !compact}<span class="hp-action__label">{item.label}</span>{/if}
                {#if getButtonActionMeta(item)?.requiresAdvanced}<PremiumMark />{/if}
            </button>
        {/each}
    </div>
    {#if overflow.length > 0}
        <div class="hp-actions__overflow">
            <button class="hp-action hp-action--more" type="button" bind:this={overflowButton} aria-label={t("shell.more")} aria-haspopup="menu" aria-expanded={overflowOpen} onclick={() => (overflowOpen ? closeOverflow() : void openOverflow())}>
                <span class="hp-action__icon" aria-hidden="true"><SiyuanIcon name="more" size={14} /></span>
                {#if !compact}<span class="hp-action__label">{t("shell.more")}</span>{/if}
            </button>
            {#if overflowOpen}
                <div
                    class="hp-actions__menu"
                    bind:this={overflowMenu}
                    role="menu"
                    aria-label={t("shell.moreHomepageActions")}
                    use:floatingPopoverAction={{ referenceEl: overflowButton, placement: menuAlign === "start" ? "bottom-start" : "bottom-end", offset: 8, shiftPadding: 8, open: overflowOpen }}
                >
                    {#each overflow as item (item.id)}
                        <button class="hp-actions__menu-item" type="button" role="menuitem" tabindex="-1" data-hp-action={item.action} onclick={() => void invokeOverflowAction(item.id)}>
                            {#if item.iconName}<span class="hp-action__icon" aria-hidden="true"><SiyuanIcon name={item.iconName} size={14} /></span>{/if}
                            <span class="hp-action__label">{item.label}</span>
                            {#if getButtonActionMeta(item)?.requiresAdvanced}<PremiumMark />{/if}
                        </button>
                    {/each}
                </div>
            {/if}
        </div>
    {/if}
</div>
