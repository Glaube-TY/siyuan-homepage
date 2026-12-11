<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";

    const { t } = useI18n();

    interface Props {
        onAddWidget: () => void | Promise<void>;
        onEdit: () => void | Promise<void>;
        onManageSections: () => void | Promise<void>;
        onClose: () => void;
    }

    let { onAddWidget, onEdit, onManageSections, onClose }: Props = $props();
</script>

<button class="mobile-widget-sheet-backdrop" type="button" aria-label={t("mobile.closeHomepageMenu")} onclick={onClose}></button>
<div class="mobile-widget-sheet mobile-homepage-menu-sheet" role="dialog" aria-modal="true" aria-label={t("mobile.homepageActions")}>
    <header class="mobile-widget-sheet-header">
        <h3>{t("mobile.homepageActions")}</h3>
        <button class="mobile-widget-sheet-close" type="button" aria-label={t("common.close")} onclick={onClose}>
            <SiyuanIcon name="cancel" size={16} />
        </button>
    </header>
    <div class="mobile-homepage-menu-list">
        <button type="button" onclick={onAddWidget}>
            <span class="mobile-homepage-menu-icon"><SiyuanIcon name="create" size={18} /></span>
            <span><strong>{t("shell.button.addWidget")}</strong><small>{t("mobile.chooseAndConfigureAHomepageWidget")}</small></span>
        </button>
        <button type="button" onclick={onEdit}>
            <span class="mobile-homepage-menu-icon"><SiyuanIcon name="edit" size={18} /></span>
            <span><strong>{t("mobile.editHomepage")}</strong><small>{t("mobile.moveConfigureOrDeleteWidgets")}</small></span>
        </button>
        <button type="button" onclick={onManageSections}>
            <span class="mobile-homepage-menu-icon"><SiyuanIcon name="settings" size={18} /></span>
            <span><strong>{t("mobile.manageSections")}</strong><small>{t("mobile.createRenameAndReorderSections")}</small></span>
        </button>
    </div>
</div>
