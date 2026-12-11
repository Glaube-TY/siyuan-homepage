<script lang="ts">
    import { provideI18n, useI18n } from "@/i18n/svelteI18n";
    import { onMount, tick } from "svelte";
    import Sortable from "sortablejs";
    import { saveLayout, restoreLayout } from "./widget_layout";
    import { addCustomBlock } from "./block-creator";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import AdvancedFeatureLock from "../widgetBlock/widget/common/AdvancedFeatureLock.svelte";
    import { destroyMountedWidgetBlocks } from "../widgetBlock/utils/widget-runtime-lifecycle";
    import "./siderBar.scss";

    interface Props {
        plugin: any;
    }

    let { plugin }: Props = $props();
    provideI18n(() => plugin);
    const { t } = useI18n();

    let currentBlockForSettings: HTMLElement | null = null;
    const currentBlockForSettingsRef = { value: currentBlockForSettings };

    let advanced: boolean = $state(false);
    let sortable: Sortable | null = null;
    let sidebarInitialized = false;

    let sidebarWidgetContainer: HTMLElement | null = $state(null);

    async function initSidebarLayout(): Promise<void> {
        await tick();

        if (!advanced) return;

        const container = sidebarWidgetContainer;
        if (!container) {
            console.warn("sidebarWidgetContainer not available");
            return;
        }

        if (sidebarInitialized) {
            return;
        }

        sidebarInitialized = true;

        if (sortable) {
            sortable.destroy();
            sortable = null;
        }

        sortable = new Sortable(container, {
            animation: 150,
            ghostClass: "sortable-ghost",
            handle: ".drag-handle",
            onEnd: () => {
                saveLayout(plugin, sidebarWidgetContainer);
            },
        });

        await restoreLayout(plugin, { value: container }, sidebarWidgetContainer);
        if (!advanced) {
            destroyMountedWidgetBlocks(container);
            sidebarInitialized = false;
        }
    }

    function cleanupSortableState() {
        if (sortable) {
            sortable.destroy();
            sortable = null;
        }
        sidebarInitialized = false;
    }

    onMount(() => {
        advanced = !!plugin.ADVANCED;

        const handleAdvancedReady = async () => {
            advanced = true;
            sidebarInitialized = false;
            await tick();
            await initSidebarLayout();
        };

        const handleAdvancedUnavailable = () => {
            const container = sidebarWidgetContainer || document.querySelector(".sidebar-widget");
            destroyMountedWidgetBlocks(container);
            cleanupSortableState();
            advanced = false;
        };

        window.addEventListener("homepage-advanced-ready", handleAdvancedReady);
        window.addEventListener("homepage-advanced-unavailable", handleAdvancedUnavailable);

        if (advanced) {
            initSidebarLayout();
        }

        return () => {
            window.removeEventListener("homepage-advanced-ready", handleAdvancedReady);
            window.removeEventListener("homepage-advanced-unavailable", handleAdvancedUnavailable);
            cleanupSortableState();

            const container = sidebarWidgetContainer || document.querySelector(".sidebar-widget");
            destroyMountedWidgetBlocks(container);
            sidebarWidgetContainer = null;
        };
    });
</script>

<div class="sidebar-display">
    {#if advanced}
        <div class="sidebar-widget" bind:this={sidebarWidgetContainer}></div>
        <div class="sidebar-setting">
            <button type="button" class="add-widget-btn"
                onclick={() => addCustomBlock(plugin, currentBlockForSettingsRef, sidebarWidgetContainer)}>
                <SiyuanIcon name="create" size={14} />
                <span>{t("shell.button.addWidget")}</span>
            </button>
        </div>
    {:else}
        <div class="sidebar-not-advanced">
            <AdvancedFeatureLock
                title={t("shell.sidebarWidgets")}
                subtitle="自定义侧边栏布局，自由拖拽排序和添加组件。"
                icon="layout"
                features={[
                    "自定义侧边栏布局",
                    "自由拖拽排序",
                    "灵活添加各类组件"
                ]}
                highlights={["拖拽布局", "组件库", "自定义排序"]}
                compact
            />
        </div>
    {/if}
</div>
