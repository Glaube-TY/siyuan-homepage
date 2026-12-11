<script lang="ts">
    import { tick, type Snippet } from "svelte";
    import { floatingPopoverAction } from "@/components/utils/shared/floating-popover-action";
    import { homepageNavigationIndex } from "@/homepage/theme/components/shared/homepageKeyboard";

    interface Props {
        id: string;
        anchor: HTMLButtonElement;
        kind: "filters" | "actions" | "postpone";
        label: string;
        focusLast: boolean;
        onDismiss: () => void;
        children: Snippet;
    }

    let { id, anchor, kind, label, focusLast, onDismiss, children }: Props = $props();
    let positioned = $state(false);

    function menuItems(popup: HTMLElement): HTMLButtonElement[] {
        return Array.from(popup.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:enabled'))
            .filter((button) => button.getClientRects().length > 0);
    }

    function showReviewPopover(popup: HTMLDivElement, trigger: HTMLButtonElement) {
        popup.showPopover();
        const placement = floatingPopoverAction(popup, {
            referenceEl: trigger,
            open: true,
            placement: "bottom-end",
            offset: 5,
            onPositionUpdate: async ({ placement: side }) => {
                popup.dataset.placement = side;
                if (positioned) return;
                positioned = true;
                await tick();
                if (!popup.matches(":popover-open")) return;
                const focusTarget = kind === "filters" ? popup.querySelector("select") : menuItems(popup).at(focusLast ? -1 : 0);
                focusTarget?.focus({ preventScroll: true });
            },
        });
        const anchorVisibility = new IntersectionObserver(([entry]) => {
            if (!entry?.isIntersecting && popup.matches(":popover-open")) popup.hidePopover();
        });
        anchorVisibility.observe(trigger);

        return {
            destroy() {
                anchorVisibility.disconnect();
                placement.destroy();
            },
        };
    }

    function handlePopupKeydown(event: KeyboardEvent & { currentTarget: HTMLDivElement }): void {
        const popup = event.currentTarget;
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            popup.hidePopover();
            return;
        }
        if (kind === "filters") return;
        if (event.key === "Tab") {
            popup.hidePopover();
            return;
        }
        const items = menuItems(popup);
        const current = items.findIndex((button) => button === document.activeElement);
        const next = homepageNavigationIndex(event.key, current, items.length, true);
        if (next === undefined) return;
        event.preventDefault();
        event.stopPropagation();
        items[next].focus();
    }
</script>

<div
    {id}
    class="review-desktop-popover"
    class:review-desktop-popover-positioned={positioned}
    data-review-popup={kind}
    popover="auto"
    role={kind === "filters" ? "dialog" : "menu"}
    aria-label={label}
    tabindex="-1"
    use:showReviewPopover={anchor}
    onbeforetoggle={(event) => { if (event.newState === "closed") onDismiss(); }}
    onkeydown={handlePopupKeydown}
>
    {@render children()}
</div>
