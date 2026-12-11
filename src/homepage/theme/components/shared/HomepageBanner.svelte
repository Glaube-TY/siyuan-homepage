<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
    import type { HomepageBannerModel } from "../../api/types";

    const { t } = useI18n();

    interface Props {
        banner: HomepageBannerModel;
        class?: string;
        imageClass?: string;
        resetClass?: string;
        style?: string;
        ariaLabel?: string;
        children?: import("svelte").Snippet;
    }

    let {
        banner,
        class: className = "",
        imageClass = "",
        resetClass = "",
        style = "",
        ariaLabel = "主页横幅",
        children,
    }: Props = $props();
    let loadedImageSrc = $state("");
    let imageReady = $derived(Boolean(banner.imageSrc && loadedImageSrc === banner.imageSrc && !banner.fallbackReason));

    function bannerImageNode(node: HTMLImageElement) {
        banner.setImageElement(node);
        return { destroy: () => banner.setImageElement(undefined) };
    }
</script>

<section
    class={`hp-banner ${className}`.trim()}
    class:hp-banner--empty={banner.emptyReason === "unconfigured" && !banner.imageSrc && !banner.fallbackReason}
    class:hp-banner--awaiting-image={banner.integrated && !imageReady}
    class:hp-banner--image-ready={imageReady}
    data-hp-context-region="banner"
    {style}
    aria-label={ariaLabel}
>
    {#if banner.fallbackReason === "premium_required"}
        <div class="hp-banner__premium-fallback" role="status">
            <PremiumMark size={14} />
            <span>{t("shell.dailyImageUnavailable")}</span>
        </div>
    {:else if banner.imageSrc}
        <img
            use:bannerImageNode
            src={banner.imageSrc}
            crossorigin="anonymous"
            alt=""
            class={`hp-banner__image ${imageClass}`.trim()}
            aria-hidden="true"
            onload={(event) => loadedImageSrc = event.currentTarget.getAttribute("src") ?? ""}
            onerror={() => loadedImageSrc = ""}
        />
    {:else if banner.emptyReason === "unconfigured"}
        <div class="hp-banner__empty-state" role="status">{t("shell.noBannerImageConfigured")}</div>
    {/if}
    {#if banner.imageSrc && !banner.fallbackReason}
        {@render children?.()}
    {/if}
    {#if banner.imageSrc && !banner.fallbackReason}
        <button
            class={`hp-banner__reset ${resetClass}`.trim()}
            type="button"
            title={t("shell.resetPosition")}
            aria-label={t("shell.resetBannerPosition")}
            onclick={() => void banner.resetPosition()}
        >↺</button>
    {/if}
</section>

<style>
    .hp-banner__empty-state {
        position: relative;
        z-index: 3;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
        min-height: 100%;
        box-sizing: border-box;
        padding: 16px;
        color: var(--hp-text-muted, var(--b3-theme-on-surface, CanvasText));
        font-size: 13px;
        line-height: 1.4;
        text-align: center;
        user-select: none;
        pointer-events: none;
    }

    .hp-banner__premium-fallback {
        position: relative;
        z-index: 3;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        width: 100%;
        height: 100%;
        min-height: 100%;
        box-sizing: border-box;
        background: color-mix(
            in srgb,
            var(--b3-theme-primary, #3578e5) 5%,
            var(--hp-surface, var(--b3-theme-background, #fff))
        );
        color: color-mix(
            in srgb,
            var(--b3-theme-on-surface, #6b7280) 72%,
            transparent
        );
        font-size: 13px;
        line-height: 1.4;
        pointer-events: none;
        user-select: none;
        white-space: nowrap;
    }

    .hp-banner.hp-banner--dragging .hp-banner__image {
        transition: none !important;
        cursor: grabbing !important;
    }
</style>
