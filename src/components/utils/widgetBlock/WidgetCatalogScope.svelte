<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { DeviceViewSurface } from "@/homepage/deviceView/deviceViewTypes";

    let { surface }: { surface: DeviceViewSurface } = $props();

    const { t } = useI18n();
    const labels = {
        "desktop-homepage": "shell.widget.scopeDesktop",
        "desktop-sidebar": "shell.widget.scopeSidebar",
        "mobile-homepage": "shell.widget.scopeMobile",
    } as const;
</script>

<span class="widget-catalog-scope">{t("shell.widget.scope", { scope: t(labels[surface]) })}</span>

<style>
    .widget-catalog-scope {
        display: inline-flex;
        width: max-content;
        max-width: 100%;
        padding: 3px 8px;
        box-sizing: border-box;
        border: 1px solid var(--b3-border-color, ButtonBorder);
        border-radius: 8px;
        color: var(--b3-theme-on-surface, CanvasText);
        background: var(--b3-theme-surface, Canvas);
        font-size: 12px;
        line-height: 1.4;
    }
</style>
