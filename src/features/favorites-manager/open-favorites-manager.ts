import { getHostI18n } from "@/i18n/pluginI18n";
import { mount } from "svelte";
import { showMessage } from "siyuan";
import { isSiyuanMobileFrontend, svelteDialog } from "@/libs/dialog";
import FavoritesManagerDialog from "./components/FavoritesManagerDialog.svelte";
import {
    ensureHomepageEntitlementGranted,
    resolveHomepageEntitlementMessage,
} from "@/features/entitlement/homepage-entitlement";

export async function openFavoritesManagerDialog(plugin: any): Promise<void> {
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
