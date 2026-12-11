<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount, untrack } from "svelte";
    import type { Swiper } from "swiper/types";
    import { loadPicCaroImages, picCaroPlaybackImages, type PicCaroImage } from "./picCaroData";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import WidgetFeedback from "@/homepage/theme/widgetPresentation/components/WidgetFeedback.svelte";
    import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";
    import { HOMEPAGE_THEME_TRANSITION_EVENT } from "../../../../../homepage/theme/runtime/themeTransitionEvents";
    const { t: widgetMessage } = useI18n();

    interface Props { plugin: any; contentTypeJson?: string; placement?: string }
    let { plugin, contentTypeJson = "{}", placement }: Props = $props();
    const mobile = $derived(placement === "mobile");
    let data = $derived.by(() => {
        try { const config = JSON.parse(contentTypeJson); return config.data === undefined ? {} : config.data; } catch { return null; }
    });
    let PicAutoPlay = $derived(data?.PicAutoPlay ?? false);
    let PicInterval = $derived(data?.PicInterval || 3);
    let PicNavigation = $derived(data?.PicNavigation ?? false);
    let PicPagination = $derived(data?.PicPagination ?? false);
    let PicPaginationType = $derived(data?.PicPaginationType || "bullets");
    let PicPaginationDyBu = $derived(data?.PicPaginationDyBu ?? false);
    let PicPaginationPrOp = $derived(data?.PicPaginationPrOp ?? false);
    let PicEffect = $derived(data?.PicEffect || "slide");
    let PicSlidesPerView = $derived(data?.PicSlidesPerView || "1");
    let advancedEnabled = $state(false);
    let runtimeUnsupported = $state(false);
    let images: PicCaroImage[] = $state([]);
    let failedPaths: string[] = $state([]);
    let loading = $state(true);
    let error = $state("");
    let rootElement: HTMLElement;
    let swiperElement: (HTMLElement & { swiper?: Swiper }) | null = null;
    let mounted = $state(false);
    let widgetVisible = $state(typeof IntersectionObserver === "undefined");
    let documentVisible = $state(true);
    let loadedContent: string | null = null;
    let requestSwiperSync = () => {};
    let classicDesktop = $state(false);
    let reduceMotion = $state(false);

    function isSwiperLayoutReady(node: HTMLElement): boolean {
        if (!advancedEnabled || !widgetVisible || !documentVisible || document.visibilityState === "hidden"
            || !node.isConnected || node.clientWidth <= 0 || node.clientHeight <= 0
            || getComputedStyle(node).visibility !== "visible") return false;
        const homepage = node.closest<HTMLElement>(".homepage-container");
        if (homepage && homepage.dataset.hpInitialState !== "ready") return false;
        const theme = node.closest<HTMLElement>(".hp-initial-theme-content");
        return !theme || (theme.classList.contains("hp-initial-theme-content--ready")
            && theme.getAttribute("aria-hidden") !== "true" && !theme.inert);
    }

    function syncAutoplay(): void {
        const swiper = swiperElement?.swiper;
        if (!swiper || swiper.destroyed) return;
        const shouldPlay = PicAutoPlay && !(classicDesktop && reduceMotion) && images.length - failedPaths.length >= 2 && isSwiperLayoutReady(swiperElement);
        const autoplay = swiper.autoplay;
        if (!autoplay) return;
        if (shouldPlay) {
            if (!autoplay.running) autoplay.start();
            if (autoplay.paused) autoplay.resume();
        } else if (autoplay.running) autoplay.stop();
    }

    function initializeSwiper(node: HTMLElement) {
        let disposed = false;
        let initialized = false;
        let initializationInFlight = false;
        let pendingReadinessFrame: number | null = null;
        let layoutWasReady = false;
        let layoutWidth = 0;
        let layoutHeight = 0;
        swiperElement = node;
        const homepage = node.closest(".homepage-container");
        const theme = node.closest(".hp-initial-theme-content");
        const readinessObserver = typeof MutationObserver === "undefined" ? null : new MutationObserver(requestSync);
        if (homepage) readinessObserver?.observe(homepage, { attributes: true, attributeFilter: ["data-hp-initial-state"] });
        if (theme) readinessObserver?.observe(theme, { attributes: true, attributeFilter: ["class", "aria-hidden", "inert"] });
        const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(requestSync);
        resizeObserver?.observe(node);
        const themeChanged = () => {
            if (!homepage) return;
            if (!initialized || !layoutWasReady || !isSwiperLayoutReady(node)) { requestSync(); return; }
            if (pendingReadinessFrame !== null) return;
            // The window event precedes Svelte's DOM update; inspect only this carousel next frame.
            pendingReadinessFrame = requestAnimationFrame(() => {
                pendingReadinessFrame = null;
                if (!disposed && !isSwiperLayoutReady(node)) requestSync();
            });
        };
        window.addEventListener(HOMEPAGE_THEME_TRANSITION_EVENT, themeChanged);

        function requestSync(): void {
            if (disposed) return;
            if (!isSwiperLayoutReady(node)) { layoutWasReady = false; syncAutoplay(); }
            if (pendingReadinessFrame !== null) return;
            pendingReadinessFrame = requestAnimationFrame(() => {
                pendingReadinessFrame = null;
                void initializeWhenReady();
            });
        }

        function updateAndSync(): void {
            const swiper = (node as HTMLElement & { swiper?: Swiper }).swiper;
            if (!swiper || swiper.destroyed) return;
            if (!layoutWasReady || layoutWidth !== node.clientWidth || layoutHeight !== node.clientHeight) {
                swiper.update();
                layoutWidth = node.clientWidth;
                layoutHeight = node.clientHeight;
            }
            layoutWasReady = true;
            syncAutoplay();
        }

        async function initializeWhenReady(): Promise<void> {
            if (disposed || !isSwiperLayoutReady(node)) {
                layoutWasReady = false;
                if (!disposed) syncAutoplay();
                return;
            }
            if (initialized) {
                updateAndSync();
                return;
            }
            if (initializationInFlight) return;
            initializationInFlight = true;
            try {
                const [element, modules, ...styles] = await Promise.all([
                    import("swiper/element"), import("swiper/modules"),
                    import("swiper/element/css/a11y?inline"), import("swiper/element/css/effect-coverflow?inline"),
                    import("swiper/element/css/effect-cube?inline"), import("swiper/element/css/effect-fade?inline"),
                    import("swiper/element/css/effect-flip?inline"), import("swiper/element/css/navigation?inline"),
                    import("swiper/element/css/pagination?inline"),
                ]);
                if (disposed || !isSwiperLayoutReady(node)) return;
                element.register();
                const swiper = node as HTMLElement & { modules: unknown[]; injectStyles: string[]; initialize: () => void };
                swiper.modules = [modules.A11y, modules.Autoplay, modules.EffectCoverflow, modules.EffectCube,
                    modules.EffectFade, modules.EffectFlip, modules.Navigation, modules.Pagination];
                swiper.injectStyles = styles.map((style) => style.default);
                swiper.initialize();
                const instance = (node as HTMLElement & { swiper?: Swiper }).swiper;
                if (!instance || instance.destroyed) throw new Error("Swiper initialization failed");
                initialized = true;
                readinessObserver?.disconnect();
                updateAndSync();
            } catch { if (!disposed) error = widgetMessage("widget.media.couldNotLoadTheSlideshowReloadTheWidget"); }
            finally { initializationInFlight = false; }
        }
        requestSwiperSync = requestSync;
        requestSync();
        return { destroy() {
            disposed = true;
            if (pendingReadinessFrame !== null) cancelAnimationFrame(pendingReadinessFrame);
            readinessObserver?.disconnect();
            resizeObserver?.disconnect();
            window.removeEventListener(HOMEPAGE_THEME_TRANSITION_EVENT, themeChanged);
            if (requestSwiperSync === requestSync) requestSwiperSync = () => {};
            const swiper = (node as HTMLElement & { swiper?: Swiper }).swiper;
            if (swiper && !swiper.destroyed) swiper.destroy(true, true);
            if (swiperElement === node) swiperElement = null;
        } };
    }

    function loadImages(): void {
        loading = true;
        error = "";
        failedPaths = [];
        images = [];
        runtimeUnsupported = false;
        try {
            const result = loadPicCaroImages(data);
            runtimeUnsupported = result.unsupported;
            images = picCaroPlaybackImages(result.images, Boolean(data.PicRandomSwitch));
            if (!result.unsupported && images.length === 0) error = result.mode === "workspaceAssets"
                ? widgetMessage("widget.media.addImagesFromAssetsInWidgetSettings")
                : data.PicFolderPath ? widgetMessage("widget.media.theFolderContainsNoImages") : widgetMessage("widget.media.chooseAnImageFolder");
        } catch (cause) {
            error = cause instanceof Error ? cause.message : widgetMessage("widget.media.couldNotReadTheImageSourceItsSettings");
        } finally { loading = false; }
    }

    function imageFailed(path: string): void {
        if (!failedPaths.includes(path)) failedPaths = [...failedPaths, path];
    }
    function imageLoaded(path: string): void { failedPaths = failedPaths.filter((failed) => failed !== path); }

    $effect(() => {
        if (mounted && advancedEnabled && widgetVisible && documentVisible && loadedContent !== contentTypeJson) {
            loadedContent = contentTypeJson;
            untrack(loadImages);
        }
    });
    $effect(() => {
        advancedEnabled; PicAutoPlay; widgetVisible; documentVisible; images; failedPaths; classicDesktop; reduceMotion;
        untrack(requestSwiperSync);
    });
    onMount(() => {
        advancedEnabled = Boolean(plugin?.ADVANCED);
        mounted = true;
        documentVisible = document.visibilityState !== "hidden";
        const visibility = () => { documentVisible = document.visibilityState !== "hidden"; };
        const enable = () => { advancedEnabled = true; };
        const disable = () => { advancedEnabled = false; };
        const motion = placement === "homepage" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
        const syncMotion = () => { reduceMotion = motion?.matches ?? false; };
        syncMotion();
        motion?.addEventListener("change", syncMotion);
        document.addEventListener("visibilitychange", visibility);
        window.addEventListener("homepage-advanced-ready", enable);
        window.addEventListener("homepage-advanced-unavailable", disable);
        const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
            widgetVisible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio > 0);
        });
        observer?.observe(rootElement);
        return () => {
            mounted = false;
            motion?.removeEventListener("change", syncMotion);
            observer?.disconnect();
            document.removeEventListener("visibilitychange", visibility);
            window.removeEventListener("homepage-advanced-ready", enable);
            window.removeEventListener("homepage-advanced-unavailable", disable);
        };
    });
</script>

<div class="content-display" class:mobile bind:this={rootElement} use:observeCompactDesktopWidget={(classic) => { classicDesktop = classic; }}>
    {#if advancedEnabled}
        {#if runtimeUnsupported}
            {#if classicDesktop}
                <WidgetFeedback title={widgetMessage("widget.media.localPictureFolderUnavailable")} detail={widgetMessage("widget.media.chooseImagesFromSiyuanAssetsInWidgetSettings")} />
            {:else}
                <div class="runtime-unsupported">
                    <h2>{widgetMessage("widget.media.desktopOnly")}</h2>
                    <h3>{widgetMessage("widget.media.localFoldersRequireTheDesktopAppOnWeb")}</h3>
                </div>
            {/if}
        {:else if classicDesktop && (loading || error || images.length === 0 || failedPaths.length === images.length)}
            <WidgetFeedback title={loading ? widgetMessage("widget.media.loadingImages2") : images.length === 0 ? widgetMessage("widget.media.noImages") : widgetMessage("widget.media.couldNotLoadImages")}
                detail={error} failed={images.length > 0 && !loading} {loading} onAction={loading ? undefined : loadImages} />
        {:else if loading}
            <div class="loading-container">
                <div class="loading-spinner"></div>
                <p>{widgetMessage("widget.media.loadingImages")}</p>
            </div>
        {:else if error}
            <div class="error-container">
                <p class="error-message">{error}</p>
            </div>
        {:else if images.length > 0}
            <div class="carousel-container">
                {#if failedPaths.length > 0}
                    <p class="image-load-status" role="status">{failedPaths.length === images.length
                        ? widgetMessage("widget.media.noneOfTheImagesCouldBeLoaded") : widgetMessage("widget.media.someImagesCouldNotBeLoaded", { value1: String(failedPaths.length), value2: String(images.length) })}。
                        {data.PicSourceMode === "workspaceAssets" ? widgetMessage("widget.media.checkThatTheAssetsStillExistAndHave") : widgetMessage("widget.media.checkThatTheLocalFilesCanStillBe")}{widgetMessage("widget.media.theImageListIsKept")}</p>
                {/if}
                {#key images}
                <swiper-container
                    init="false"
                    use:initializeSwiper
                    class="piccaro-swiper"
                    class:mobile-bullets={mobile && PicPaginationType === "bullets"}
                    slides-per-view={PicEffect === "slide" ? PicSlidesPerView : "1"}
                    speed={classicDesktop ? (reduceMotion ? 0 : 150) : 800}
                    loop="true"
                    autoplay={PicAutoPlay && !(classicDesktop && reduceMotion) && images.length - failedPaths.length >= 2}
                    autoplay-delay={PicAutoPlay ? PicInterval * 1000 : 0}
                    autoplay-disable-on-interaction="false"
                    pagination={PicPagination}
                    pagination-clickable={PicPagination}
                    pagination-type={PicPaginationType}
                    pagination-dynamic-bullets={PicPaginationDyBu ? "true" : "false"}
                    pagination-progressbar-opposite={PicPaginationPrOp ? "true" : "false"}
                    navigation={PicNavigation}
                    space-between="20"
                    effect={PicEffect}
                    fade-effect-cross-fade={PicEffect === "fade" ? "true" : "false"}
                >
                    {#each images as image}
                        <swiper-slide>
                            <div class="slide-wrapper">
                                <img
                                    src={image.path}
                                    alt={image.name}
                                    class="carousel-image"
                                    draggable="false"
                                    loading="lazy"
                                    onerror={() => imageFailed(image.path)}
                                    onload={() => imageLoaded(image.path)}
                                />
                                {#if failedPaths.includes(image.path)}<p class="ft__secondary">{widgetMessage("widget.media.thisImageIsTemporarilyUnavailable")}</p>{/if}
                            </div>
                        </swiper-slide>
                    {/each}
                </swiper-container>
                {/key}
            </div>
        {:else}
            <div class="empty-container">
                <p>{widgetMessage("widget.media.noImagesFound")}</p>
            </div>
        {/if}
    {:else}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title={widgetMessage("widget.picCaro.title")}
                subtitle={widgetMessage("widget.media.rotateACollectionOfPictures")}
                icon="image"
                features={[
                    widgetMessage("widget.media.rotateImagesAutomatically"),
                    widgetMessage("widget.media.chooseASlideTransition"),
                    widgetMessage("widget.media.showPhotosOrWallpapers")
                ]}
                highlights={[widgetMessage("widget.media.autoAdvance"), widgetMessage("widget.media.transitions"), widgetMessage("widget.media.imageDisplay")]}
                compact
            />
        </div>
    {/if}
</div>

<style lang="scss">
    .content-display {
        width: 100%;
        height: calc(100%);
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        border-radius: 12px;
    }

    .content-not-advanced {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1rem;
        text-align: center;
        color: #666;
    }

    .runtime-unsupported {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1rem;
        text-align: center;
        color: var(--b3-theme-on-surface-light);
    }

    .loading-container,
    .error-container,
    .empty-container {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
    }

    .content-display.mobile .error-message,
    .content-display.mobile .empty-container {
        color: var(--b3-theme-on-background);
        overflow-wrap: anywhere;
    }

    .content-display.mobile .carousel-container {
        padding: 6px;
    }

    .content-display.mobile .piccaro-swiper::part(button-prev),
    .content-display.mobile .piccaro-swiper::part(button-next) {
        box-sizing: border-box;
        width: 44px;
        height: 44px;
        padding: 11px;
        margin-top: -22px;
        border-radius: 10px;
        background: rgba(8, 16, 27, .86);
        color: #fff;
        touch-action: manipulation;
    }

    .mobile-bullets::part(pagination) {
        box-sizing: border-box;
        display: flex;
        justify-content: center;
        left: 50%;
        right: auto;
        bottom: 4px;
        width: max-content;
        max-width: calc(100% - 14px);
        min-height: 44px;
        padding-inline: 2px;
        transform: translateX(-50%);
        border-radius: 99px;
        background: rgba(8, 16, 27, .86);
    }

    .mobile-bullets::part(bullet),
    .mobile-bullets::part(bullet-active) {
        box-sizing: border-box;
        flex: 0 1 44px;
        width: 44px;
        min-width: 0;
        height: 44px;
        margin: 0;
        opacity: 1;
        background: radial-gradient(circle at center, #aebaca 0 4px, transparent 4.5px);
        touch-action: manipulation;
    }

    .mobile-bullets::part(bullet-active) {
        background: radial-gradient(circle at center, #fff 0 5px, transparent 5.5px);
    }

    .loading-spinner {
        width: 40px;
        height: 40px;
        border: 4px solid #f3f3f3;
        border-top: 4px solid #3498db;
        border-radius: 50%;
        animation: spin 1s linear infinite;
    }

    @keyframes spin {
        0% {
            transform: rotate(0deg);
        }
        100% {
            transform: rotate(360deg);
        }
    }

    .error-message {
        color: #e74c3c;
        font-size: 14px;
        text-align: center;
        padding: 0 20px;
    }

    .carousel-container {
        width: 100%;
        height: 100%;
        padding: 20px;
        box-sizing: border-box;
    }

    .image-load-status { margin: 0; color: var(--b3-theme-on-surface-light); font-size: 12px; }

    .piccaro-swiper {
        // Custom elements need measurable geometry before their lazy registration.
        display: block;
        width: 100%;
        height: 100%;
        border-radius: 12px;
        overflow: hidden;
    }

    .slide-wrapper {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .carousel-image {
        max-width: 100%;
        max-height: 100%;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        transition: transform 0.3s ease;
        user-select: none;
    }

    .carousel-image:hover {
        transform: scale(1.02);
    }

    // 自定义Swiper样式
    :global(.piccaro-swiper .swiper-pagination-bullet) {
        background: #fff;
        opacity: 0.7;
        width: 8px;
        height: 8px;
    }

    :global(.piccaro-swiper .swiper-pagination-bullet-active) {
        opacity: 1;
        background: #3498db;
    }

    :global(.piccaro-swiper .swiper-button-next),
    :global(.piccaro-swiper .swiper-button-prev) {
        color: #fff;
        background: rgba(0, 0, 0, 0.3);
        border-radius: 50%;
        width: 40px;
        height: 40px;
        backdrop-filter: blur(10px);
    }

    :global(.piccaro-swiper .swiper-button-next:hover),
    :global(.piccaro-swiper .swiper-button-prev:hover) {
        background: rgba(0, 0, 0, 0.5);
    }

    :global(.piccaro-swiper .swiper-button-next::after),
    :global(.piccaro-swiper .swiper-button-prev::after) {
        font-size: 16px;
        font-weight: bold;
    }
</style>
