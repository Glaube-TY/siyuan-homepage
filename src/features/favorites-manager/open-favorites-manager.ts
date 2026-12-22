import { getHostI18n } from "@/i18n/pluginI18n";
import { mount } from "svelte";
import { showMessage } from "siyuan";
import { isSiyuanMobileFrontend, svelteDialog } from "@/libs/dialog";
import FavoritesManagerDialog from "./components/FavoritesManagerDialog.svelte";
import type { WidgetContextMenuAction } from "@/components/utils/widgetBlock/widgetContextMenuActions";
import {
    ensureHomepageEntitlementGranted,
    resolveHomepageEntitlementMessage,
} from "@/features/entitlement/homepage-entitlement";

export async function openFavoritesManagerDialog(plugin: any, trigger?: HTMLElement): Promise<void> {
    if (!await ensureHomepageEntitlementGranted(plugin)) {
        showMessage(resolveHomepageEntitlementMessage(getHostI18n().t("workspaces.favorites.manageFavorites")), 5000, "error");
        return;
    }
    try {
        const mobile = isSiyuanMobileFrontend();
        let ref: ReturnType<typeof svelteDialog>;
        ref = svelteDialog({
            title: "",
            mobileCloseControl: "content",
            callback: () => {
                if (!trigger?.isConnected) return;
                if (trigger.tabIndex < 0 && !trigger.hasAttribute("tabindex")) trigger.tabIndex = -1;
                trigger.focus({ preventScroll: true });
            },
            width: "min(900px, calc(100vw - 32px))",
            height: "min(650px, calc(100vh - 48px))",
            constructor: (container) =>
                mount(FavoritesManagerDialog, {
                    target: container,
                    props: {
                        plugin,
                        mobile,
                        onClose: () => ref.close(),
                    },
                }),
        });
        ref.dialog.element.classList.add("favorites-manager-dialog-host");
    } catch (error) {
        console.warn("[favorites-manager] 打开失败", error);
        showMessage(
            error instanceof Error ? error.message : getHostI18n().t("workspaces.favorites.openFailed"),
            5000,
            "error",
        );
    }
}

export const favoritesContextMenuActions: readonly WidgetContextMenuAction[] = Object.freeze([
    {
        id: "favorites.manage",
        label: () => getHostI18n().t("widget.docs.manageFavorites"),
        icon: "iconVIP",
        visible: ({ placement }) => placement === "homepage",
        execute: ({ plugin, element }) => openFavoritesManagerDialog(plugin, element),
    },
]);
