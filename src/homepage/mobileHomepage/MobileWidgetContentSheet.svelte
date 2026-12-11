<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import MobileWidgetContentForm from "./MobileWidgetContentForm.svelte";
    import WidgetCatalogScope from "@/components/utils/widgetBlock/WidgetCatalogScope.svelte";
    import MusicCloudConnectionDialog from "@/components/utils/widgetBlock/widget/musicPlayer/MusicCloudConnectionDialog.svelte";
    import FavoritesManagerDialog from "@/features/favorites-manager/components/FavoritesManagerDialog.svelte";
    import CountdownCenterDialog from "@/features/countdown-center/components/CountdownCenterDialog.svelte";
    import ReviewNotifySettingsDialog from "@/features/review-notify/components/ReviewNotifySettingsDialog.svelte";
    import FocusNotifySettingsDialog from "@/features/focus-notify/components/FocusNotifySettingsDialog.svelte";
    import {
        getHomepageEntitlementSnapshot,
        subscribeHomepageEntitlement,
    } from "@/features/entitlement/homepage-entitlement";
    import {
        MOBILE_WIDGET_CATEGORIES,
        MOBILE_WIDGET_CATALOG,
        getMobileWidgetCategory,
        getMobileWidgetLabel,
        getMobileWidgetDescription,
        type MobileWidgetCategoryId,
    } from "./mobile-widget-categories";
    import { isPremiumWidgetType } from "@/features/entitlement/homepage-premium-features";
    import type { DeviceViewContext } from "@/homepage/deviceView/deviceViewTypes";

    interface Props {
        plugin: any;
        currentBlockId: string;
        initialContentType?: string;
        directEdit: boolean;
        busy: boolean;
        onClose: () => void;
        onConfirm: (contentTypeJson: string) => void | Promise<void>;
        deviceViewContext: DeviceViewContext;
    }

    let {
        plugin,
        currentBlockId,
        initialContentType = "",
        directEdit,
        busy,
        onClose,
        onConfirm,
        deviceViewContext,
    }: Props = $props();
    const { t } = useI18n(() => plugin);

    type MobileWidgetContentSubpage =
        | "music-cloud"
        | "favorites-manager"
        | "countdown-center"
        | "review-notify"
        | "focus-notify";
    type SheetView = "categories" | "widgets" | "settings" | MobileWidgetContentSubpage;

    const contentCategories: { id: MobileWidgetCategoryId; label: string; description: string }[] = [
        ...MOBILE_WIDGET_CATEGORIES.map((category) => ({
            id: category.id,
            label: t(category.labelKey),
            description: ({
                all: t("mobile.browseAllAvailableWidgets"),
                note: t("mobile.documentsTasksAndNotes"),
                visualization: t("mobile.statisticsCalendarsAndCharts"),
                tool: t("mobile.timeWeatherAndProductivity"),
                info: t("mobile.trendingTopicsNewsAndDailyInformation"),
                custom: t("mobile.textWebsitesAndDocumentBlocks"),
            } as const)[category.id],
        })),
    ];

    let view = $state<SheetView>("categories");
    let subpageRevision = $state(0);
    let advancedEnabled = $state(getHomepageEntitlementSnapshot().advanced);
    let selectedCategory = $state<MobileWidgetCategoryId>("all");
    let selectedContentType = $state("");
    const title = $derived(({
        "music-cloud": t("mobile.catalog.musicService"),
        "favorites-manager": t("mobile.catalog.favoritesManager"),
        "countdown-center": t("mobile.catalog.anniversaryCenter"),
        "review-notify": t("mobile.catalog.reviewAlerts"),
        "focus-notify": t("mobile.catalog.focusAlerts"),
    } as Partial<Record<SheetView, string>>)[view]
        || (selectedContentType ? getMobileWidgetLabel(selectedContentType, t) : t("mobile.catalog.choose")));
    const widgetsInCategory = $derived(
        MOBILE_WIDGET_CATALOG.filter((item) => {
            if (selectedCategory === "all") return true;
            return item.activeTab === selectedCategory;
        }),
    );

    function getContentCategory(widgetType: string): MobileWidgetCategoryId {
        return getMobileWidgetCategory(widgetType);
    }

    function openCategory(category: MobileWidgetCategoryId): void {
        selectedCategory = category;
        view = "widgets";
    }

    function openWidget(widgetType: string): void {
        selectedContentType = widgetType;
        view = "settings";
    }

    export function requestBack(): boolean {
        if (busy) return true;
        if (view === "categories" || (view === "settings" && directEdit)) onClose();
        else if (view === "settings") {
            selectedContentType = "";
            view = "widgets";
        } else if (view === "widgets") view = "categories";
        else {
            subpageRevision += 1;
            view = "settings";
        }
        return true;
    }

    function closeSheet(): void {
        if (!busy) onClose();
    }

    onMount(() => {
        if (initialContentType) {
            selectedContentType = initialContentType;
            selectedCategory = getContentCategory(initialContentType);
            view = "settings";
        }
        return subscribeHomepageEntitlement((snapshot) => {
            advancedEnabled = snapshot.advanced;
        });
    });
</script>

<button class="mobile-widget-sheet-backdrop" type="button" aria-label={t("mobile.closeContentSettings")} disabled={busy} onclick={closeSheet}></button>
<div class="mobile-widget-sheet mobile-widget-content-sheet" role="dialog" aria-modal="true" aria-label={t("mobile.widgetContentSettings")}>
    <header class="mobile-widget-sheet-header">
        {#if view !== "categories" && !(view === "settings" && directEdit)}
            <button class="mobile-widget-sheet-back" type="button" aria-label={t("mobile.goBackOneLevel")} disabled={busy} onclick={requestBack}>
                <SiyuanIcon name="previous" size={16} />
            </button>
        {/if}
        <div>
            <h3>{title}{#if isPremiumWidgetType(selectedContentType)}<PremiumMark />{/if}</h3>
            <WidgetCatalogScope surface={deviceViewContext.surface} />
        </div>
        <button class="mobile-widget-sheet-close" type="button" aria-label={t("common.close")} disabled={busy} onclick={closeSheet}>
            <SiyuanIcon name="cancel" size={16} />
        </button>
    </header>

    <div class="mobile-widget-sheet-body">
        {#if view === "categories"}
            <div class="mobile-content-menu">
                {#each contentCategories as category}
                    <button type="button" class="mobile-content-menu-card" onclick={() => openCategory(category.id)}>
                        <strong>{category.label}</strong>
                        <span>{category.description}</span>
                    </button>
                {/each}
            </div>
        {:else if view === "widgets"}
            <div class="mobile-content-menu">
                {#each widgetsInCategory as item}
                    <button type="button" class="mobile-content-menu-card" onclick={() => openWidget(item.type)}>
                        <strong>{getMobileWidgetLabel(item.type, t)}{#if item.requiresAdvanced}<PremiumMark />{/if}</strong>
                        <span>{getMobileWidgetDescription(item, t)}</span>
                    </button>
                {/each}
            </div>
        {:else if selectedContentType}
            {#key selectedContentType}
                <div class="mobile-widget-content-panel" hidden={view !== "settings"}>
                    <MobileWidgetContentForm
                        {plugin}
                        {currentBlockId}
                        widgetType={selectedContentType}
                        onClose={closeSheet}
                        onConfirm={onConfirm}
                        onOpenSubpage={(subpage) => (view = subpage)}
                        {subpageRevision}
                        {deviceViewContext}
                    />
                </div>
                {#if view === "music-cloud"}
                    <div class="mobile-widget-content-panel mobile-widget-content-subpage">
                        <MusicCloudConnectionDialog {plugin} onClose={requestBack} />
                    </div>
                {:else if view === "favorites-manager"}
                    <div class="mobile-widget-content-panel mobile-widget-content-subpage">
                        <FavoritesManagerDialog {plugin} mobile={true} onClose={requestBack} />
                    </div>
                {:else if view === "countdown-center"}
                    <div class="mobile-widget-content-panel mobile-widget-content-subpage">
                        <CountdownCenterDialog {plugin} mobile={true} initialTab="overview" onClose={requestBack} />
                    </div>
                {:else if view === "review-notify"}
                    <div class="mobile-widget-content-panel mobile-widget-content-subpage">
                        <ReviewNotifySettingsDialog {advancedEnabled} onClose={requestBack} />
                    </div>
                {:else if view === "focus-notify"}
                    <div class="mobile-widget-content-panel mobile-widget-content-subpage">
                        <FocusNotifySettingsDialog {advancedEnabled} onClose={requestBack} />
                    </div>
                {/if}
            {/key}
        {/if}
    </div>
</div>
