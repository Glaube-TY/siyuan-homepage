<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import type { MobileWidgetContextAction } from "./mobileWidgetBlock";

    const { t } = useI18n();

    interface Props {
        title: string;
        canDrag: boolean;
        onEditContent: () => void | Promise<void>;
        onEditStyle: () => void | Promise<void>;
        contextActions?: readonly MobileWidgetContextAction[];
        onRunContextAction: (action: MobileWidgetContextAction) => void | Promise<void>;
        onRefresh: () => void | Promise<void>;
        onDelete: () => void | Promise<void>;
        onClose: () => void;
    }

    let {
        title,
        canDrag,
        onEditContent,
        onEditStyle,
        contextActions = [],
        onRunContextAction,
        onRefresh,
        onDelete,
        onClose,
    }: Props = $props();
</script>

<button class="mobile-widget-sheet-backdrop" type="button" aria-label={t("mobile.closeActionMenu")} onclick={onClose}></button>
<div class="mobile-widget-sheet mobile-widget-action-sheet" role="dialog" aria-modal="true" aria-label={t("mobile.widgetActions")}>
    <header class="mobile-widget-sheet-header">
        <div>
            <div class="mobile-widget-sheet-eyebrow">{t("mobile.widgetActions")}</div>
            <h3>{title}</h3>
        </div>
        <button class="mobile-widget-sheet-close" type="button" aria-label={t("common.close")} onclick={onClose}>
            <SiyuanIcon name="cancel" size={16} />
        </button>
    </header>

    <div class="mobile-widget-action-list">
        <button type="button" onclick={onEditContent}>
            <SiyuanIcon name="settings" size={18} />
            <span>{t("mobile.editContent")}</span>
        </button>
        <button type="button" onclick={onEditStyle}>
            <SiyuanIcon name="style" size={18} />
            <span>{t("mobile.editStyle")}</span>
        </button>
        {#each contextActions as action (action.id)}
            <button
                type="button"
                disabled={action.disabled}
                onclick={() => onRunContextAction(action)}
            >
                <SiyuanIcon name={action.icon || "settings"} size={18} />
                <span>{action.label}</span>
            </button>
        {/each}
        <button type="button" onclick={onRefresh}>
            <SiyuanIcon name="refresh" size={18} />
            <span>{t("mobile.refreshWidget")}</span>
        </button>
    </div>

    {#if canDrag}
        <p class="mobile-widget-action-tip">{t("mobile.dragTheHandleAtTheTopRight")}</p>
    {:else}
        <p class="mobile-widget-action-tip">{t("mobile.switchToAllWidgetsToReorderYou")}</p>
    {/if}

    <div class="mobile-widget-action-danger">
        <button type="button" class="mobile-danger-button" onclick={onDelete}>
            <SiyuanIcon name="delete" size={18} />
            <span>{t("shell.deleteWidget")}</span>
        </button>
    </div>
</div>
