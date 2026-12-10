<!--
  SettingSection - 设置块容器
  表示一个设置块，可带标题，内部纵向排列多个 SettingRow
-->
<script lang="ts">
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";

    interface Props {
        title?: string;
        hideTitle?: boolean;
        focusKey?: string;
        premium?: boolean;
        children?: import('svelte').Snippet;
    }

    let {
        title = "",
        hideTitle = false,
        focusKey,
        premium = false,
        children
    }: Props = $props();
</script>

<div
    class="setting-section"
    data-homepage-setting-focus={focusKey}
    data-homepage-setting-section={title}
    tabindex="-1"
>
    {#if title && !hideTitle}
        <div class="setting-section__title">
            <span class="setting-section__title-text">{title}</span>
            {#if premium}<PremiumMark />{/if}
        </div>
    {/if}
    <div class="setting-section__content">
        {@render children?.()}
    </div>
</div>

<style>
    .setting-section {
        background: var(--b3-theme-surface, Canvas);
        border: 1px solid var(--b3-border-color, ButtonBorder);
        border-radius: 10px;
        padding: 1rem;
        margin-bottom: 1rem;
        scroll-margin-top: 12px;
    }

    .setting-section:focus {
        outline: 2px solid color-mix(in srgb, var(--b3-theme-primary, Highlight) 58%, transparent);
        outline-offset: 2px;
    }

    .setting-section__title {
        display: flex;
        width: 100%;
        align-items: center;
        gap: 4px;
        font-size: 14px;
        font-weight: 600;
        color: var(--b3-theme-on-surface, CanvasText);
        padding-bottom: 0.75rem;
        margin-bottom: 0.75rem;
        border-bottom: 1px solid color-mix(in srgb, var(--b3-border-color, ButtonBorder) 70%, transparent);
    }

    .setting-section__title-text {
        min-width: 0;
    }

    .setting-section__content {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
</style>
