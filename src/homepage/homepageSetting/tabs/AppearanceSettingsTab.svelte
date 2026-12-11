<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
    import type { HomepageThemeDefinition, HomepageThemeFallbackReason } from "../../theme/api/types";
    import { getThemeDisplayDescription, getThemeDisplayName } from "../../theme/api/displayNames";
    import "../homepageSettingStyle/_appearance.scss";

    const { t } = useI18n();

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
        not_registered: t("settings.theme.fallback.unavailable"),
        unsupported_surface: t("settings.theme.fallback.surface"),
        vip_required: t("settings.theme.fallback.premium"),
        invalid_definition: t("settings.theme.fallback.error"),
    };
</script>

<section class="appearance-settings" data-homepage-setting-id="homepage.appearance.theme" tabindex="-1">
    <div class="appearance-settings__intro">
        <h3>{t("settings.nav.appearance")}</h3>
        {#if fallbackReason}<div class="appearance-settings__notice">{reasonLabel[fallbackReason]}</div>{/if}
        {#if switchingThemeId}
            <div class="appearance-settings__switching" role="status" aria-live="polite">
                <span class="appearance-settings__switching-indicator" aria-hidden="true"></span>
                <span>
                    <strong>{t("settings.theme.switchingTo", { theme: switchingTheme ? getThemeDisplayName(switchingTheme, t) : t("settings.homepageTheme") })}</strong>
                    <small>{switchingFirstActivation ? t("settings.preparingTheThemeForFirstUse") : t("settings.checkingWidgetsAndLayout")}</small>
                </span>
            </div>
        {/if}
    </div>
    <div class="theme-card-grid">
        {#each themes as theme (theme.id)}
            {@const themeName = getThemeDisplayName(theme, t)}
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
                        <span>{themeName}</span>
                        {#if theme.access === "vip"}<PremiumMark />{/if}
                    </h4>
                    {#if effective && !preferred}<span class="theme-card__badge">{t("settings.inUse")}</span>{/if}
                </div>
                <p>{getThemeDisplayDescription(theme, t) ?? t("settings.homepageTheme")}</p>
                <button
                    type="button"
                    class="b3-button theme-card__action"
                    class:theme-card__action--selected={preferred}
                    class:theme-card__action--locked={locked}
                    aria-pressed={preferred}
                    aria-label={locked ? t("settings.requiresPremiumAccess", { theme: themeName }) : undefined}
                    title={locked ? t("settings.requiresPremiumAccess2") : undefined}
                    disabled={themeSwitchInProgress || preferred || locked}
                    onclick={() => onSelectTheme(theme.id)}
                >
                    {switching ? t("settings.switching") : preferred ? (effective ? t("settings.inUse") : t("settings.preferred")) : t("settings.useTheme")}
                </button>
            </article>
        {/each}
    </div>
</section>
