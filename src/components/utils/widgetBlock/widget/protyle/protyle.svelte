<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy, onMount, tick } from "svelte";
    import { Protyle } from "siyuan";
    import { checkBlockExist } from "@/api";
    import { getContentBearingRootDocumentCandidates } from "@/components/tools/siyuanComponentDataApi";
    import { openDocs } from "@/components/tools/openDocs";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import { isValidSiyuanBlockId } from "../../utils/widget-instance-utils";
    import { normalizeProtyleDisplayConfig } from "./protyleDisplayConfig";
    import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";
    import WidgetFeedback from "@/homepage/theme/widgetPresentation/components/WidgetFeedback.svelte";
    const { t: widgetMessage } = useI18n();

    // 组件销毁后丢弃异步结果，避免更新已卸载状态
    let isDestroyed = false;
    let isMounted = $state(false);
    let sourceGeneration = 0;
    let protyleGeneration = 0;
    let protyleFrame = 0;

    onDestroy(() => {
        isDestroyed = true;
        isMounted = false;
        sourceGeneration += 1;
        destroyProtyle();
    });

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const mobile = $derived(placement === "mobile");
    let compactDesktop = $state(false);
    const validatesSource = $derived(mobile || compactDesktop);

    function parseContentTypeJson(raw: string): any {
        try {
            return JSON.parse(raw || "{}");
        } catch {
            return {};
        }
    }

    const parsed = $derived(parseContentTypeJson(contentTypeJson));
    const configuredBlockID = $derived(String(parsed.data?.[0]?.customBlockId || "").trim());
    const isRandomDoc = $derived(Boolean(parsed.data?.[0]?.isRandomDoc));
    const displayConfig = $derived(normalizeProtyleDisplayConfig(parsed.data?.[0]));
    const protyleOptionsKey = $derived(JSON.stringify({
        showBreadcrumb: displayConfig.showBreadcrumb,
        showDocumentTitle: displayConfig.showDocumentTitle,
    }));
    let blockID = $state("");
    let validatedBlockID = $state("");
    let retryVersion = $state(0);
    let unavailableRandomDoc = $state(false);
    let statusMessage = $state("");
    const mountedBlockID = $derived(validatesSource && validatedBlockID !== blockID ? "" : blockID);

    // 文档来源变化时更新目标。漫游结果异步返回，generation 用于丢弃旧请求。
    $effect(() => {
        if (!isMounted) return;

        const generation = ++sourceGeneration;
        if (isRandomDoc) {
            const validate = validatesSource;
            if (validate) void retryVersion;
            blockID = "";
            unavailableRandomDoc = false;
            void getRandomDocID(generation).then((found) => {
                if (validate && !isDestroyed && generation === sourceGeneration) unavailableRandomDoc = !found;
            }).catch(() => {
                if (validate && !isDestroyed && generation === sourceGeneration) unavailableRandomDoc = true;
            });
        } else {
            blockID = configuredBlockID;
        }
    });

    $effect(() => {
        if (!validatesSource || !isMounted) return;
        void retryVersion;
        const targetID = blockID;
        validatedBlockID = "";
        statusMessage = "";
        if (!targetID) {
            if (unavailableRandomDoc) statusMessage = widgetMessage("widget.custom.noRandomDocumentIsAvailable");
            return;
        }
        if (!isValidSiyuanBlockId(targetID)) {
            statusMessage = widgetMessage("widget.custom.enterAValidDocumentOrBlockId");
            return;
        }

        let pending = true;
        function finish(exists: boolean | null): void {
            if (!pending) return;
            pending = false;
            window.clearTimeout(deadline);
            if (exists === true) {
                validatedBlockID = targetID;
            } else {
                statusMessage = exists === false
                    ? widgetMessage("widget.custom.theDocumentOrBlockCouldNotBeFound")
                    : widgetMessage("widget.custom.theDocumentOrBlockCouldNotBeVerified");
            }
        }
        const deadline = window.setTimeout(() => finish(null), 5000);
        void checkBlockExist(targetID)
            .then((exists) => finish(typeof exists === "boolean" ? exists : null))
            .catch(() => finish(null));
        return () => {
            pending = false;
            window.clearTimeout(deadline);
        };
    });

    // 只在组件挂载、bind:this 与布局稳定后创建编辑器。
    $effect(() => {
        void protyleOptionsKey;
        if (!isMounted || !mountedBlockID || !isValidSiyuanBlockId(mountedBlockID)) {
            destroyProtyle();
            return;
        }
        destroyAndCreateProtyle(mountedBlockID);
    });

    let divProtyle: HTMLDivElement = $state();
    let protyle: any;

    function destroyProtyle(): void {
        protyleGeneration += 1;
        if (protyleFrame) {
            window.cancelAnimationFrame(protyleFrame);
            protyleFrame = 0;
        }
        if (protyle) {
            try { protyle.destroy(); } catch (e) { console.warn("[Protyle] destroy failed:", e); }
            protyle = null;
        }
        if (divProtyle) {
            divProtyle.replaceChildren();
        }
    }

    function destroyAndCreateProtyle(validId: string): void {
        destroyProtyle();
        if (!validId || !isValidSiyuanBlockId(validId) || isDestroyed) return;
        if (!divProtyle || !divProtyle.isConnected) return;
        const gen = ++protyleGeneration;
        protyleFrame = window.requestAnimationFrame(() => {
            protyleFrame = 0;
            if (gen !== protyleGeneration || isDestroyed) return;
            if (!divProtyle || !divProtyle.isConnected) return;
            try {
                divProtyle.replaceChildren();
                protyle = new Protyle(plugin.app, divProtyle, {
                    blockId: validId as string,
                    mode: "wysiwyg",
                    render: {
                        breadcrumb: displayConfig.showBreadcrumb,
                        title: displayConfig.showDocumentTitle,
                    },
                });
            } catch (error) {
                console.warn("[Protyle] new Protyle failed:", error);
                if (validatesSource) {
                    validatedBlockID = "";
                    statusMessage = widgetMessage("widget.custom.theDocumentOrBlockIsTemporarilyUnavailable");
                }
            }
        });
    }

    onMount(async () => {
        isDestroyed = false;
        await tick();
        if (isDestroyed) return;
        isMounted = true;
    });

    async function getRandomDocID(generation: number): Promise<boolean> {
        const docs = await getContentBearingRootDocumentCandidates(200);
        if (isDestroyed || generation !== sourceGeneration || docs.length === 0) {
            return false;
        }
        const candidates = docs.filter((doc) => isValidSiyuanBlockId(doc.id));
        if (candidates.length === 0) return false;
        const candidate = candidates[Math.floor(Math.random() * candidates.length)];
        blockID = candidate.id;
        return true;
    }
</script>

{#snippet openSource()}
    <button
        type="button"
        class="open-source-button"
        title={widgetMessage("widget.custom.openOriginalInSiyuan")}
        aria-label={widgetMessage("widget.custom.openOriginalInSiyuan")}
        onclick={(event) => {
            event.stopPropagation();
            openDocs(plugin, mountedBlockID);
        }}
    >
        <SiyuanIcon name="open" size={15} />
    </button>
{/snippet}

<div
    class="content-display"
    class:mobile
    class:show-mobile-status={mobile && !mountedBlockID}
    class:show-desktop-status={compactDesktop && !mountedBlockID}
    class:content-full-width={displayConfig.contentWidthMode === "full"}
    class:content-padding-custom={displayConfig.contentPadding !== "system"}
    class:inner-card={displayConfig.innerCard}
    style={`--protyle-outer-padding:${displayConfig.outerPadding}px;--protyle-content-padding:${displayConfig.contentPadding === "system" ? 0 : displayConfig.contentPadding}px;`}
    use:observeCompactDesktopWidget={(compact) => { compactDesktop = compact; }}
>
    {#if compactDesktop && mountedBlockID}
        <div class="classic-document-toolbar">
            <span>{widgetMessage("widget.customProtyle.title")}</span>
            {@render openSource()}
        </div>
    {/if}
    <div id="protyle" bind:this={divProtyle}></div>
    {#if compactDesktop && !mountedBlockID}
        {#if statusMessage}
            <WidgetFeedback title={widgetMessage("widget.custom.documentUnavailable")} detail={statusMessage} failed onAction={() => retryVersion += 1} />
        {:else if !blockID && !isRandomDoc}
            <WidgetFeedback title={widgetMessage("widget.custom.noDocumentLinked")} detail={widgetMessage("widget.custom.chooseADocumentOrEnterABlockId")} />
        {:else}
            <WidgetFeedback title={widgetMessage("widget.custom.checkingTheDocumentOrBlock")} loading />
        {/if}
    {:else if mobile && !mountedBlockID}
        <div class="document-status" data-mobile-embed-state role={statusMessage ? "alert" : "status"}>
            {#if statusMessage}
                <p>{statusMessage}</p>
                <button type="button" onclick={() => retryVersion += 1}>{widgetMessage("common.retry")}</button>
            {:else if !blockID && !isRandomDoc}
                <p>{widgetMessage("widget.custom.chooseADocumentOrEnterABlockId2")}</p>
            {:else}
                <p>{widgetMessage("widget.custom.checkingTheDocumentOrBlock")}</p>
            {/if}
        </div>
    {/if}
    {#if !compactDesktop && !displayConfig.showBreadcrumb && mountedBlockID && isValidSiyuanBlockId(mountedBlockID)}
        {@render openSource()}
    {/if}
</div>

<style>
    .content-display {
        position: relative;
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        padding: var(--protyle-outer-padding, 16px);
        box-sizing: border-box;
        border-radius: 0;
        box-shadow: none;
    }

    .content-display.inner-card {
        border-radius: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
    }

    #protyle {
        flex: 1;
        width: 100%;
        height: 100%;
        border: none;
        margin: 0;
        padding: 0;
    }

    .content-display.content-full-width :global(.protyle-wysiwyg),
    .content-display.content-full-width :global(.protyle-title) {
        width: auto !important;
        max-width: none !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
    }

    .content-display.content-padding-custom :global(.protyle-wysiwyg),
    .content-display.content-padding-custom :global(.protyle-title) {
        padding-left: var(--protyle-content-padding) !important;
        padding-right: var(--protyle-content-padding) !important;
    }

    .content-display.content-padding-custom :global(.protyle-wysiwyg) {
        padding-top: var(--protyle-content-padding) !important;
        padding-bottom: var(--protyle-content-padding) !important;
    }

    .open-source-button {
        position: absolute;
        top: max(6px, var(--protyle-outer-padding, 0px));
        right: max(6px, var(--protyle-outer-padding, 0px));
        z-index: 5;
        width: 30px;
        height: 30px;
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--b3-border-color);
        border-radius: 8px;
        color: var(--b3-theme-on-surface);
        background: color-mix(in srgb, var(--b3-theme-background) 88%, transparent);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
        cursor: pointer;
        opacity: 0;
        transition: opacity 0.16s ease, background-color 0.16s ease;
    }

    .content-display:hover .open-source-button,
    .open-source-button:focus-visible {
        opacity: 1;
    }

    .open-source-button:hover {
        background: var(--b3-list-hover);
    }

    @media (hover: none) {
        .open-source-button {
            opacity: 0.72;
        }
    }

    .mobile.show-mobile-status {
        padding: 6px;
    }

    .show-mobile-status #protyle {
        display: none;
    }

    .document-status {
        display: flex;
        flex: 1;
        min-height: 0;
        flex-direction: column;
        align-items: center;
        justify-content: safe center;
        gap: 4px;
        overflow: auto;
        color: var(--b3-theme-on-background);
        text-align: center;
        overflow-wrap: anywhere;
    }

    .document-status p {
        margin: 0;
    }

    .document-status button {
        box-sizing: border-box;
        min-width: 88px;
        min-height: 44px;
        flex: 0 0 auto;
        border: 1px solid var(--b3-border-color);
        border-radius: 8px;
        background: var(--b3-theme-surface);
        color: inherit;
        font: inherit;
        touch-action: manipulation;
    }

    .mobile :global(.protyle-breadcrumb) {
        min-height: 44px;
    }

    .mobile :global(.protyle-breadcrumb) :global(:is(.protyle-breadcrumb__icon, .block__icon)),
    .mobile .open-source-button {
        box-sizing: border-box;
        min-width: 44px;
        min-height: 44px;
    }
</style>
