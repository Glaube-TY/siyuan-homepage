<script lang="ts">
    import type { Snippet } from "svelte";
    import type { HomepageThemeProps } from "../../api/types";
    import HomepageActions from "./HomepageActions.svelte";
    import HomepageBanner from "./HomepageBanner.svelte";
    import HomepageIdentity from "./HomepageIdentity.svelte";
    import HomepageStatus from "./HomepageStatus.svelte";

    interface Props extends Pick<HomepageThemeProps, "identity" | "status" | "actions" | "topLayout"> {
        banner?: HomepageThemeProps["banner"];
        class?: string;
        bannerSurface?: Snippet;
    }

    let { identity, banner, status, actions, topLayout, class: className = "", bannerSurface }: Props = $props();
    let integrated = $derived(banner?.enabled && banner.integrated && topLayout.bannerContent === "all");
    let glass = $derived(integrated && banner?.glassEnabled ? banner : undefined);
    let actionsFirst = $derived(topLayout.primaryPosition === "actions-first");
</script>

<header
    class={`hp-top-layout ${className}`.trim()}
    data-content-layout={topLayout.contentLayout}
    data-banner-position={topLayout.bannerPosition}
    data-primary-position={topLayout.primaryPosition}
    data-banner-content={integrated ? "all" : "none"}
    data-align={topLayout.align}
    data-banner-glass={glass?.glassColorMode}
    data-hp-context-region="title"
    style:--hp-top-banner-height={banner ? `${banner.height}px` : undefined}
    style:--hp-top-glass-color={glass?.glassColorMode === "custom" ? glass.glassColor : undefined}
    style:--hp-top-glass-opacity={glass ? `${glass.glassOpacity}%` : undefined}
    style:--hp-top-glass-blur={glass ? `${glass.glassBlur}px` : undefined}
>
    {#each (topLayout.bannerPosition === "before" ? ["banner", "content"] : ["content", "banner"]) as area (area)}
        {#if area === "content"}
            <div class="hp-top-content">
                {#each (actionsFirst ? ["actions", "primary"] : ["primary", "actions"]) as group (group)}
                    {#if group === "primary"}
                        <div class="hp-top-primary" data-multiline={status.text.includes("\n") ? "" : undefined}>
                            <HomepageIdentity {identity} />
                            <HomepageStatus {status} />
                        </div>
                    {:else if actions.items.length}
                        <div class="hp-top-actions">
                            <HomepageActions {actions} menuAlign={actionsFirst ? "start" : "end"} />
                        </div>
                    {/if}
                {/each}
            </div>
        {:else if banner?.enabled}
            <div class="hp-top-banner" data-hp-context-region="banner">
                {#if bannerSurface}
                    {@render bannerSurface()}
                {:else}
                    <HomepageBanner {banner} />
                {/if}
            </div>
        {/if}
    {/each}
</header>
