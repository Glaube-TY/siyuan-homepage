<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import { MOBILE_ALL_SECTION_ID, getMobileSectionDisplayName, type MobileHomepageSection } from "./mobileSectionLayout";

    const { t } = useI18n();

    interface Props {
        sections: MobileHomepageSection[];
        activeSectionId: string;
        onSelect: (sectionId: string) => void;
        onManage: () => void | Promise<void>;
        onClose: () => void;
    }

    let { sections, activeSectionId, onSelect, onManage, onClose }: Props = $props();
</script>

<button class="mobile-widget-sheet-backdrop" type="button" aria-label={t("mobile.closeSectionSwitcher")} onclick={onClose}></button>
<div class="mobile-widget-sheet mobile-section-switcher-sheet" role="dialog" aria-modal="true" aria-label={t("mobile.switchHomepageSection")}>
    <header class="mobile-widget-sheet-header">
        <div>
            <div class="mobile-widget-sheet-eyebrow">{t("mobile.mobileHomepage")}</div>
            <h3>{t("mobile.switchSection")}</h3>
        </div>
        <button class="mobile-widget-sheet-close" type="button" aria-label={t("common.close")} onclick={onClose}>
            <SiyuanIcon name="cancel" size={16} />
        </button>
    </header>
    <div class="mobile-widget-sheet-body mobile-section-switcher-body">
        <div class="mobile-section-switcher-list">
            {#each sections as section (section.id)}
                <button
                    type="button"
                    class:active={activeSectionId === section.id}
                    aria-current={activeSectionId === section.id ? "page" : undefined}
                    onclick={() => onSelect(section.id)}
                >
                    <span><strong>{getMobileSectionDisplayName(section, t)}</strong><small>{t("mobile.widgetCount", { count: section.widgetIds.length })}</small></span>
                    {#if activeSectionId === section.id}<SiyuanIcon name="confirm" size={16} />{/if}
                </button>
            {/each}
            <button
                type="button"
                class="mobile-section-all-row"
                class:active={activeSectionId === MOBILE_ALL_SECTION_ID}
                aria-current={activeSectionId === MOBILE_ALL_SECTION_ID ? "page" : undefined}
                onclick={() => onSelect(MOBILE_ALL_SECTION_ID)}
            >
                <span><strong>{t("mobile.allWidgets")}</strong><small>{t("mobile.viewAndReorderWidgets")}</small></span>
                {#if activeSectionId === MOBILE_ALL_SECTION_ID}<SiyuanIcon name="confirm" size={16} />{/if}
            </button>
        </div>
        <button class="mobile-section-manage-link" type="button" onclick={onManage}>
            <SiyuanIcon name="settings" size={17} />
            <span>{t("mobile.manageSections")}</span>
        </button>
    </div>
</div>
