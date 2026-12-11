<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import WidgetCatalogScope from "@/components/utils/widgetBlock/WidgetCatalogScope.svelte";
    import {
        MOBILE_WIDGET_CATEGORIES,
        MOBILE_WIDGET_CATALOG,
        getMobileWidgetLabel,
        getMobileWidgetDescription,
        type MobileWidgetCategoryId,
    } from "./mobile-widget-categories";

    const { t } = useI18n();

    interface Props {
        activeCategory: MobileWidgetCategoryId;
        onSelect: (widgetType: string) => void;
        onClose: () => void;
    }

    let { activeCategory, onSelect, onClose }: Props = $props();

    const addCategories = MOBILE_WIDGET_CATEGORIES;

    let selectedCategory = $state<MobileWidgetCategoryId>("all");
    let searchText = $state("");

    const filteredWidgets = $derived(
        MOBILE_WIDGET_CATALOG.filter((item) => {
            const matchesCategory =
                selectedCategory === "all" ||
                item.activeTab === selectedCategory;
            const keyword = searchText.trim().toLowerCase();
            const matchesSearch =
                !keyword ||
                item.label.toLowerCase().includes(keyword) ||
                item.type.toLowerCase().includes(keyword) ||
                getMobileWidgetDescription(item, t).toLowerCase().includes(keyword) ||
                getMobileWidgetLabel(item.type, t).toLowerCase().includes(keyword);
            return matchesCategory && matchesSearch;
        }),
    );

    onMount(() => {
        selectedCategory = activeCategory;
    });
</script>

<button class="mobile-widget-sheet-backdrop" type="button" aria-label={t("mobile.closeWidgetPicker")} onclick={onClose}></button>
<div class="mobile-widget-sheet mobile-add-widget-sheet" role="dialog" aria-modal="true" aria-label={t("shell.button.addWidget")}>
    <header class="mobile-widget-sheet-header">
        <div>
            <h3>{t("shell.button.addWidget")}</h3>
            <WidgetCatalogScope surface="mobile-homepage" />
        </div>
        <button class="mobile-widget-sheet-close" type="button" aria-label={t("common.close")} onclick={onClose}>
            <SiyuanIcon name="cancel" size={16} />
        </button>
    </header>

    <div class="mobile-add-search">
        <SiyuanIcon name="search" size={16} />
        <input bind:value={searchText} type="search" aria-label={t("mobile.searchWidgets")} placeholder={t("mobile.searchWidgets")} />
    </div>

    <div class="mobile-add-category-tabs" role="tablist" aria-label={t("mobile.widgetCategories")}>
        {#each addCategories as category}
            <button
                type="button"
                class:active={selectedCategory === category.id}
                onclick={() => (selectedCategory = category.id)}
            >
                {t(category.labelKey)}
            </button>
        {/each}
    </div>

    <div class="mobile-widget-sheet-body">
        <div class="mobile-add-widget-grid">
            {#each filteredWidgets as item}
                <button type="button" class="mobile-add-widget-card" onclick={() => onSelect(item.type)}>
                    <strong>{getMobileWidgetLabel(item.type, t)}{#if item.requiresAdvanced}<PremiumMark />{/if}</strong>
                    <span>{getMobileWidgetDescription(item, t)}</span>
                </button>
            {:else}
                <div class="mobile-add-empty">{t("mobile.noMatchingWidgets")}</div>
            {/each}
        </div>
    </div>
</div>
