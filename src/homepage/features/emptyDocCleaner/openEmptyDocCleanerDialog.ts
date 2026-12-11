import { getHostI18n } from "@/i18n/pluginI18n";
import { svelteDialog } from "@/libs/dialog";
import EmptyDocCleanerDialog from "./EmptyDocCleanerDialog.svelte";
import { mount } from "svelte";

export function openEmptyDocCleanerDialog(plugin: any) {
    svelteDialog({
        title: getHostI18n().t("shell.button.cleanEmptyDocs"),
        width: "960px",
        height: "72vh",
        constructor: (container: HTMLElement) => {
            return mount(EmptyDocCleanerDialog, {
                target: container,
                props: {
                    plugin,
                },
            });
        },
    });
}
