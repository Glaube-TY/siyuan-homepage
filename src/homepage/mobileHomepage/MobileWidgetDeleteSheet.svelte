<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";

    const { t } = useI18n();

    interface Props {
        title: string;
        onConfirm: () => void | Promise<void>;
        onClose: () => void;
    }

    let { title, onConfirm, onClose }: Props = $props();
</script>

<button class="mobile-widget-sheet-backdrop" type="button" aria-label={t("mobile.cancelDeletion")} onclick={onClose}></button>
<div class="mobile-widget-sheet mobile-widget-delete-sheet" role="dialog" aria-modal="true" aria-label={t("shell.deleteWidget")}>
    <header class="mobile-widget-sheet-header">
        <div>
            <div class="mobile-widget-sheet-eyebrow">{t("mobile.confirmDeletion")}</div>
            <h3>{title}</h3>
        </div>
        <button class="mobile-widget-sheet-close" type="button" aria-label={t("common.close")} onclick={onClose}>
            <SiyuanIcon name="cancel" size={16} />
        </button>
    </header>

    <div class="mobile-delete-body">
        <p>{t("mobile.removeThisWidgetFromTheMobileHomepage")}</p>
        <div class="mobile-delete-actions">
            <button type="button" class="mobile-delete-cancel" onclick={onClose}>{t("common.cancel")}</button>
            <button type="button" class="mobile-delete-confirm" onclick={onConfirm}>
                <SiyuanIcon name="delete" size={16} />
                <span>{t("common.delete")}</span>
            </button>
        </div>
    </div>
</div>
