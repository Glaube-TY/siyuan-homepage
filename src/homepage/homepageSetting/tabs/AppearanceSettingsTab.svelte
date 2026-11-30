<script lang="ts">
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
    import type { HomepageThemeDefinition, HomepageThemeFallbackReason } from "../../theme/api/types";
    import "../homepageSettingStyle/_appearance.scss";

    interface Props {
        themes: readonly HomepageThemeDefinition[];
        preferredThemeId: string;
        effectiveThemeId: string;
        fallbackReason?: HomepageThemeFallbackReason;
        advancedEnabled: boolean;
        switchingThemeId?: string | null;
        switchingFirstActivation?: boolean;
        onSelectTheme: (themeId: string) => void;
    }

    let {
        themes,
        preferredThemeId,
        effectiveThemeId,
        fallbackReason,
        advancedEnabled,
        switchingThemeId = null,
        switchingFirstActivation = false,
        onSelectTheme,
    }: Props = $props();
    const themeSwitchInProgress = $derived(Boolean(switchingThemeId));
    const switchingTheme = $derived(themes.find((theme) => theme.id === switchingThemeId));

    const reasonLabel: Record<HomepageThemeFallbackReason, string> = {
        not_registered: "首选主题当前未安装，已临时使用经典主题",
        unsupported_surface: "首选主题不支持桌面主页，已临时使用经典主题",
        vip_required: "会员权限当前不可用，已临时使用经典主题；恢复会员后会自动恢复",
        invalid_definition: "主题加载失败，已安全回退经典主题",
    };
</script>

<section class="appearance-settings" data-homepage-setting-section="主页主题" tabindex="-1">
    <div class="appearance-settings__intro">
        <h3>外观与主题</h3>
        {#if fallbackReason}<div class="appearance-settings__notice">{reasonLabel[fallbackReason]}</div>{/if}
        {#if switchingThemeId}
            <div class="appearance-settings__switching" role="status" aria-live="polite">
                <span class="appearance-settings__switching-indicator" aria-hidden="true"></span>
                <span>
                    <strong>正在切换到“{switchingTheme?.name ?? "主页主题"}”</strong>
                    <small>{switchingFirstActivation ? "首次使用需要准备主题界面，请稍候。" : "正在确认组件与布局状态。"}</small>
                </span>
            </div>
        {/if}
    </div>
    <div class="theme-card-grid">
        {#each themes as theme (theme.id)}
            {@const locked = theme.access === "vip" && !advancedEnabled}
            {@const switching = theme.id === switchingThemeId}
            {@const preferred = theme.id === preferredThemeId}
            {@const effective = theme.id === effectiveThemeId}
            <article class="theme-card" class:theme-card--preferred={preferred} class:theme-card--effective={effective} class:theme-card--switching={switching} aria-busy={switching}>
                <div class="theme-card__preview" data-theme-preview={theme.id} aria-hidden="true">
                    <div class="theme-card__preview-toolbar"></div>
                    <span class="theme-card__preview-tile"></span>
                    <span class="theme-card__preview-tile"></span>
                    <span class="theme-card__preview-tile"></span>
                </div>
                <div class="theme-card__head">
                    <h4 class="theme-card__title">
                        <span>{theme.name}</span>
                        {#if theme.access === "vip"}<PremiumMark />{/if}
                    </h4>
                    {#if effective && !preferred}<span class="theme-card__badge">正在使用</span>{/if}
                </div>
                <p>{theme.description ?? "主页主题"}</p>
                <button
                    type="button"
                    class="b3-button theme-card__action"
                    class:theme-card__action--selected={preferred}
                    class:theme-card__action--locked={locked}
                    aria-pressed={preferred}
                    aria-label={locked ? `${theme.name}需要高级会员` : undefined}
                    title={locked ? "需要高级会员" : undefined}
                    disabled={themeSwitchInProgress || preferred || locked}
                    onclick={() => onSelectTheme(theme.id)}
                >
                    {switching ? "正在切换…" : preferred ? (effective ? "正在使用" : "已设为首选") : "使用主题"}
                </button>
            </article>
        {/each}
    </div>
</section>
