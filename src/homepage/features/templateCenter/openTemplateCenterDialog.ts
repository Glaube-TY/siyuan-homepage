import { getHostI18n } from "@/i18n/pluginI18n";
import { svelteDialog } from "@/libs/dialog";
import TemplateCenterDialog from "./TemplateCenterDialog.svelte";
import { mount } from "svelte";

export function openTemplateCenterDialog(plugin: any) {
    svelteDialog({
        title: getHostI18n().t("settings.templates.layoutTemplates"),
        width: "1120px",
        height: "78vh",
        constructor: (container: HTMLElement) => {
            return mount(TemplateCenterDialog, {
                target: container,
                props: {
                    plugin,
                },
            });
        },
    });
}
