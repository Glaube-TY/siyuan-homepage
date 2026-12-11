<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import MobileWidgetStyleSheet from "./MobileWidgetStyleSheet.svelte";
    import { saveLayout } from "./mobileHomepage_layout";

    const { t } = useI18n();

    interface Props {
        plugin: any;
        onClose: () => void;
        onDelete: () => void;
        blockElement: HTMLElement | null;
    }

    let {
        plugin,
        onClose,
        onDelete,
        blockElement,
    }: Props = $props();
</script>

{#if blockElement}
    <MobileWidgetStyleSheet
        {blockElement}
        widgetType={blockElement.dataset.widgetType || ""}
        {onClose}
        {onDelete}
        onStyleChanged={() => {
            const container = blockElement.closest(".mobile-homepage-widget") as HTMLElement | null;
            saveLayout(plugin, container);
        }}
    />
{:else}
    <div class="mobile-widget-style-missing">
        <p>{t("mobile.currentWidgetUnavailable")}</p>
        <button type="button" onclick={onClose}>{t("common.close")}</button>
    </div>
{/if}
