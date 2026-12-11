<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy } from 'svelte';
    import { showMessage } from 'siyuan';
    import { pickWorkspaceImage } from '@/homepage/utils/workspaceImage';
    import type { StylesSettingsState, StylesSettingsActions } from '../types';
    import SettingSection from '@/libs/components/SettingSection.svelte';
    import SettingRow from '@/libs/components/SettingRow.svelte';
    import AdvancedFeatureLock from '@/components/utils/widgetBlock/widget/common/AdvancedFeatureLock.svelte';
    import SiyuanIcon from '@/components/utils/shared/SiyuanIcon.svelte';

    const { t } = useI18n();

    interface Props {
        state: StylesSettingsState;
        actions: StylesSettingsActions;
        advancedEnabled?: boolean;
    }

    let { state: settingsState, actions, advancedEnabled = false }: Props = $props();
    let backgroundFileInputEl: HTMLInputElement | null = $state(null);
    let assetPickerBusy = $state(false);
    let alive = true;
    let previewSource = $derived(settingsState.backgroundImageType === "local" ? settingsState.backgroundImageLocalData : settingsState.backgroundImageRemoteUrl);
    let previewErrorSource = $state("");
    onDestroy(() => { alive = false; });

    async function handleAssetSelect(): Promise<void> {
        if (assetPickerBusy || !advancedEnabled || !settingsState.backgroundImageEnabled) return;
        assetPickerBusy = true;
        try {
            const url = await pickWorkspaceImage();
            if (!alive || !advancedEnabled || !settingsState.backgroundImageEnabled || url === null) return;
            actions.onBackgroundImageRemoteUrlChange(url);
            actions.onBackgroundImageTypeChange("remote");
        } catch {
            if (alive) showMessage(t("settings.couldNotSelectASiyuanAssetUse"), 5000, "error");
        } finally {
            if (alive) assetPickerBusy = false;
        }
    }
</script>

<SettingSection title={t("settings.footer")} focusKey="footer" premium>
    {#if !advancedEnabled}
        <div class="footer-vip-note">{t("settings.theDefaultFooterIsDisplayedSavedFooter")}</div>
    {/if}
    <SettingRow settingId="homepage.styles.footer" title={t("settings.showFooter")} description={advancedEnabled ? t("settings.showACustomFooterAtTheBottom") : t("settings.theDefaultFooterIsInUseSaved")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={settingsState.footerEnabled}
            disabled={!advancedEnabled}
            onchange={(e) => actions.onFooterEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>

    {#if settingsState.footerEnabled}
        <SettingRow settingId="homepage.styles.footer-content" title={t("settings.footerContent")} description={t("settings.htmlTagsAreSupported")}>
            <textarea
                class="control-full"
                rows="3"
                placeholder={t("settings.enterFooterContent")}
                value={settingsState.footerContent}
                disabled={!advancedEnabled}
                oninput={(e) => actions.onFooterContentChange((e.currentTarget as HTMLTextAreaElement).value)}
            ></textarea>
        </SettingRow>
    {/if}
</SettingSection>

{#if advancedEnabled}
<SettingSection title={t("settings.pointerStyle")} premium>
    <SettingRow settingId="homepage.styles.cursor" title={t("settings.pointerIcon")} description={t("settings.chooseACustomPointer")}>
        <select
            class="control-md"
            value={settingsState.mouseIcon}
            onchange={(e) => actions.onMouseIconChange((e.currentTarget as HTMLSelectElement).value)}
        >
            <option value="default">{t("settings.default")}</option>
            <option value="arrow1">{t("settings.arrow")}</option>
            <option value="arrow2">{t("settings.arrow2")}</option>
            <option value="arrow3">{t("settings.arrow3")}</option>
            <option value="arrow4">{t("settings.arrow4")}</option>
            <option value="arrow5">{t("settings.arrow5")}</option>
            <option value="arrow6">{t("settings.arrow6")}</option>
            <option value="arrow7">{t("settings.arrow7")}</option>
            <option value="LOL1">LOL1</option>
            <option value="LOL2">LOL2</option>
            <option value="LOL3">LOL3</option>
            <option value="LOL4">LOL4</option>
            <option value="CBPK2077">{t("settings.cyberpunk")}</option>
            <option value="CYWL1">{t("settings.hatsuneMiku")}</option>
            <option value="CYWL2">{t("settings.hatsuneMiku2")}</option>
            <option value="cat1">{t("settings.cat")}</option>
            <option value="cat2">{t("settings.cat2")}</option>
            <option value="cat3">{t("settings.cat3")}</option>
            <option value="WDSJsword">{t("settings.diamondSword")}</option>
            <option value="WDSJpickaxe">{t("settings.diamondPickaxe")}</option>
        </select>
    </SettingRow>
    <SettingRow settingId="homepage.styles.cursor-global" title={t("settings.applyGlobally")} description={t("settings.useThisPointerThroughoutSiyuan")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={settingsState.mouseGlobalEnabled}
            onchange={(e) => actions.onMouseGlobalEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>
    <SettingRow settingId="homepage.styles.mouse-trail" title={t("settings.pointerTrail")} description={t("settings.showATrailWhenThePointerMoves")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={settingsState.mouseTrailEnabled}
            onchange={(e) => actions.onMouseTrailEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>
    <SettingRow settingId="homepage.styles.click-effect" title={t("settings.clickEffect")} description={t("settings.showTextWhenYouClick")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={settingsState.clickEffectEnabled}
            onchange={(e) => actions.onClickEffectEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>

    {#if settingsState.clickEffectEnabled}
        <SettingRow settingId="homepage.styles.click-content" title={t("settings.effectText")} description={t("settings.enterOnePhrasePerLine")}>
            <textarea
                class="control-full"
                rows="3"
                placeholder={t("settings.enterEffectTextOnePhrasePerLine")}
                value={settingsState.clickEffectContent}
                oninput={(e) => actions.onClickEffectContentChange((e.currentTarget as HTMLTextAreaElement).value)}
            ></textarea>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={t("settings.backgroundImage")} premium>
    <SettingRow settingId="homepage.styles.background" title={t("settings.showBackgroundImage")} description={t("settings.showABackgroundImageOnTheHomepage")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={settingsState.backgroundImageEnabled}
            onchange={(e) => actions.onBackgroundImageEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>

    {#if settingsState.backgroundImageEnabled}
        <SettingRow settingId="homepage.styles.background-global" title={t("settings.applyGlobally")} description={t("settings.applyTheBackgroundToAllOfSiyuan")}>
            <input
                type="checkbox"
                class="b3-switch fn__flex-center"
                checked={settingsState.backgroundImageGlobalEnabled}
                onchange={(e) => actions.onBackgroundImageGlobalEnabledChange((e.currentTarget as HTMLInputElement).checked)}
            />
        </SettingRow>

        <SettingRow settingId="homepage.styles.background-source" title={t("settings.imageSource")} description={t("settings.uploadALocalImageOrEnterA")}>
            <select
                class="control-md"
                value={settingsState.backgroundImageType}
                onchange={(e) => actions.onBackgroundImageTypeChange((e.currentTarget as HTMLSelectElement).value as "local" | "remote")}
            >
                <option value="local">{t("settings.localImage")}</option>
                <option value="remote">{t("settings.webOrSiyuanImage")}</option>
            </select>
        </SettingRow>

        {#if settingsState.backgroundImageType === "local"}
            <SettingRow settingId="homepage.styles.background-image" title={t("settings.chooseImage")} description={t("settings.chooseALocalBackgroundImage")}>
                <button
                    type="button"
                    onclick={() => backgroundFileInputEl?.click()}
                    class="file-action-btn"
                >
                    <SiyuanIcon name="folder" size={14} />
                </button>
                <input
                    type="file"
                    accept="image/*"
                    bind:this={backgroundFileInputEl}
                    onchange={actions.onBackgroundImageSelect}
                    style="display:none;"
                />
            </SettingRow>
        {:else}
            <SettingRow settingId="homepage.styles.background-url" title={t("settings.imageAddress")} description={t("settings.useAnHttpSUrlOrA")}>
                <input
                    type="text"
                    class="control-full"
                    value={settingsState.backgroundImageRemoteUrl}
                    oninput={(e) => actions.onBackgroundImageRemoteUrlChange((e.currentTarget as HTMLInputElement).value)}
                    placeholder={t("settings.httpsOrAssetsExamplePng")}
                />
            </SettingRow>
        {/if}

        <SettingRow title={t("settings.siyuanAssets")} description={t("settings.chooseAnExistingImageFromThisWorkspace")}>
            <button type="button" class="b3-button b3-button--outline" disabled={assetPickerBusy}
                aria-busy={assetPickerBusy} onclick={handleAssetSelect}>
                {assetPickerBusy ? t("settings.choosing") : t("settings.chooseAnImageFromSiyuanAssets")}
            </button>
        </SettingRow>

        <SettingRow settingId="homepage.styles.background-opacity" title={t("mobile.opacity")} description={t("settings.adjustImageOpacity")}>
            <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={settingsState.backgroundImageOpacity}
                oninput={(e) => actions.onBackgroundImageOpacityChange(Number((e.currentTarget as HTMLInputElement).value))}
            />
            <span class="style-value-label">{settingsState.backgroundImageOpacity}%</span>
        </SettingRow>

        <SettingRow settingId="homepage.styles.background-blur" title={t("settings.blur")} description={t("settings.adjustBackgroundBlur")}>
            <input
                type="range"
                min="0"
                max="40"
                step="1"
                value={settingsState.backgroundImageBlur}
                oninput={(e) => actions.onBackgroundImageBlurChange(Number((e.currentTarget as HTMLInputElement).value))}
            />
            <span class="style-value-label">{settingsState.backgroundImageBlur}px</span>
        </SettingRow>

        {#if previewSource}
            <div class="background-preview-wrapper">
                <img src={previewSource} alt={t("settings.backgroundImagePreview")} class="background-preview-image"
                    onerror={(e) => previewErrorSource = e.currentTarget.getAttribute("src") || ""}
                    onload={() => previewErrorSource = ""} />
            </div>
            {#if previewErrorSource === previewSource}
                <p class="ft__secondary" role="status">{t("settings.couldNotLoadTheImageCheckThe")}</p>
            {/if}
        {/if}
    {/if}
</SettingSection>

<SettingSection title={t("settings.fallingEffects")} premium>
    <SettingRow settingId="homepage.styles.falling" title={t("settings.showFallingEffects")} description={t("settings.showFallingShapesOnThePage")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={settingsState.fallEffectsEnabled}
            onchange={(e) => actions.onFallEffectsEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>
    <SettingRow settingId="homepage.styles.falling-global" title={t("settings.applyGlobally")} description={t("settings.showFallingShapesThroughoutSiyuan")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={settingsState.globalFallingEffectsEnabled}
            onchange={(e) => actions.onGlobalFallingEffectsEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>
    <SettingRow settingId="homepage.styles.falling-icon" title={t("settings.shape")} description={t("settings.chooseAFallingShape")}>
        <select
            class="control-md"
            value={settingsState.fallingIcon}
            onchange={(e) => actions.onFallingIconChange((e.currentTarget as HTMLSelectElement).value)}
        >
            <option value="snow">{t("settings.snowflake")}</option>
            <option value="heart">{t("settings.heart")}</option>
            <option value="star">{t("settings.star")}</option>
            <option value="greenery">{t("settings.greenLeaf")}</option>
            <option value="mapleLeaf">{t("settings.mapleLeaf")}</option>
            <option value="ginkgoLeaf">{t("settings.ginkgoLeaf")}</option>
            <option value="bodhiLeaf">{t("settings.bodhiLeaf")}</option>
            <option value="bambooLeaf">{t("settings.bambooLeaf")}</option>
            <option value="cherry">{t("settings.cherryBlossom")}</option>
            <option value="cherryPetal">{t("settings.cherryPetal")}</option>
            <option value="Rinka">{t("settings.pearBlossom")}</option>
            <option value="rose">{t("settings.rose")}</option>
            <option value="dandelion">{t("settings.dandelion")}</option>
            <option value="QZHIHE">{t("settings.paperCrane")}</option>
            <option value="paperPlane">{t("settings.paperPlane")}</option>
            <option value="HMBB">{t("settings.spongebob")}</option>
            <option value="PDX">{t("settings.patrickStar")}</option>
        </select>
    </SettingRow>
    <SettingRow settingId="homepage.styles.falling-density" title={t("settings.density")} description={t("settings.numberOfFallingShapes")}>
        <select
            class="control-sm"
            value={settingsState.fallingDensity}
            onchange={(e) => actions.onFallingDensityChange((e.currentTarget as HTMLSelectElement).value)}
        >
            <option value="low">{t("settings.low")}</option>
            <option value="medium">{t("settings.medium")}</option>
            <option value="high">{t("settings.high")}</option>
        </select>
    </SettingRow>
    <SettingRow settingId="homepage.styles.falling-speed" title={t("settings.speed")} description={t("settings.setHowFastShapesFall")}>
        <select
            class="control-sm"
            value={settingsState.fallingSpeed}
            onchange={(e) => actions.onFallingSpeedChange((e.currentTarget as HTMLSelectElement).value)}
        >
            <option value="low">{t("settings.low")}</option>
            <option value="medium">{t("settings.medium")}</option>
            <option value="high">{t("settings.high")}</option>
        </select>
    </SettingRow>
</SettingSection>
{:else}
<AdvancedFeatureLock
    title={t("settings.nav.styles")}
    subtitle={t("settings.styles.premiumSubtitle")}
    icon="style"
    features={[
        t("ai.settings.customFooterAndHomepageAppearance"),
        t("ai.settings.pointerTrailAndClickEffects"),
        t("ai.settings.homepageOrGlobalBackgroundImage"),
        t("ai.settings.fallingEffectsAndPageDecorations"),
        t("ai.settings.personalizeTheSiyuanHomepage")
    ]}
    highlights={[t("ai.settings.homepageCustomization"), t("ai.settings.backgroundImages"), t("ai.settings.pointerEffects"), t("ai.settings.fallingEffects")]}
/>
{/if}

<style>
    .footer-vip-note {
        padding: 0.65rem 0.75rem;
        border: 1px solid color-mix(in srgb, var(--b3-theme-primary) 28%, var(--b3-border-color));
        border-radius: 6px;
        background: color-mix(in srgb, var(--b3-theme-primary) 7%, var(--b3-theme-surface));
        color: var(--b3-theme-on-surface-light);
        font-size: 12px;
        line-height: 1.55;
    }

    .style-value-label {
        min-width: 44px;
        font-size: 13px;
        color: var(--b3-theme-on-surface-light);
        text-align: right;
    }

    .background-preview-wrapper {
        display: flex;
        justify-content: center;
        padding: 0.75rem 0 0.25rem;
    }

    .background-preview-image {
        width: min(100%, 360px);
        max-height: 180px;
        border-radius: 8px;
        object-fit: cover;
        border: 1px solid var(--b3-border-color);
    }
</style>
