<script lang="ts">
    import { onDestroy } from 'svelte';
    import { showMessage } from 'siyuan';
    import { pickWorkspaceImage } from '@/homepage/utils/workspaceImage';
    import SettingSection from '@/libs/components/SettingSection.svelte';
    import SettingRow from '@/libs/components/SettingRow.svelte';
    import PremiumSelect, { type PremiumSelectOption } from '@/components/utils/shared/PremiumSelect.svelte';
    import AdvancedFeatureLock from '@/components/utils/widgetBlock/widget/common/AdvancedFeatureLock.svelte';
    import SiyuanIcon from '@/components/utils/shared/SiyuanIcon.svelte';
    import { isPremiumBannerGlobalType } from '@/features/entitlement/homepage-premium-features';
    import { useI18n } from "@/i18n/svelteI18n";

    const { t } = useI18n();
    let fileInputEl: HTMLInputElement | null = $state(null);

    interface Props {
        tempBannerEnabled: boolean;
        bannerGlobalType: string;
        bingApiType: string;
        tempBannerType: string;
        bannerLocalData: string;
        bannerRemoteUrl: string;
        tempBannerHeight: string;
        advancedEnabled: boolean;
        onTempBannerEnabledChange: (value: boolean) => void;
        onBannerGlobalTypeChange: (value: string) => void;
        onBingApiTypeChange: (value: string) => void;
        onTempBannerTypeChange: (value: string) => void;
        onBannerLocalDataChange: (value: string) => void;
        onBannerRemoteUrlChange: (value: string) => void;
        onTempBannerHeightChange: (value: string) => void;
        handleImageSelect: (event: Event) => void;
    }

    let {
        tempBannerEnabled,
        bannerGlobalType,
        bingApiType,
        tempBannerType,
        bannerLocalData,
        bannerRemoteUrl,
        tempBannerHeight,
        advancedEnabled,
        onTempBannerEnabledChange,
        onBannerGlobalTypeChange,
        onBingApiTypeChange,
        onTempBannerTypeChange,
        onBannerRemoteUrlChange,
        onTempBannerHeightChange,
        handleImageSelect
    }: Props = $props();

    const BANNER_GLOBAL_TYPE_OPTIONS: readonly Pick<PremiumSelectOption, "value" | "label">[] = [
        { value: "custom", label: t("mobile.custom") },
        { value: "bing", label: t("settings.imageOfTheDay") },
    ];

    function getBannerGlobalTypeOptions(): PremiumSelectOption[] {
        return BANNER_GLOBAL_TYPE_OPTIONS.map((option) => {
            const requiresAdvanced = isPremiumBannerGlobalType(option.value);
            return requiresAdvanced
                ? { ...option, requiresAdvanced: true, disabled: !advancedEnabled }
                : option;
        });
    }

    let assetPickerBusy = $state(false);
    let alive = true;
    let previewSource = $derived(tempBannerType === "local" ? bannerLocalData : tempBannerType === "remote" ? bannerRemoteUrl : "");
    let previewErrorSource = $state("");
    onDestroy(() => { alive = false; });

    async function handleAssetSelect(): Promise<void> {
        if (assetPickerBusy || !tempBannerEnabled || bannerGlobalType !== "custom") return;
        assetPickerBusy = true;
        try {
            const url = await pickWorkspaceImage();
            if (!alive || !tempBannerEnabled || bannerGlobalType !== "custom" || url === null) return;
            onBannerRemoteUrlChange(url);
            onTempBannerTypeChange("remote");
        } catch {
            if (alive) showMessage(t("settings.couldNotSelectASiyuanAssetUse"), 5000, "error");
        } finally {
            if (alive) assetPickerBusy = false;
        }
    }
</script>

<SettingSection title={t("settings.search.banner.section")} focusKey="banner">
    <SettingRow settingId="homepage.banner.enabled" title={t("settings.search.banner.title")} description={t("settings.search.banner.description")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            aria-label={t("settings.search.banner.title")}
            checked={tempBannerEnabled}
            onchange={(e) => onTempBannerEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>
</SettingSection>

{#if tempBannerEnabled}
    <SettingSection title={t("shell.bannerSettings")}>
        <SettingRow settingId="homepage.banner.type" title={t("settings.bannerType")} description={t("settings.chooseABannerSource")}>
            <PremiumSelect
                value={bannerGlobalType}
                options={getBannerGlobalTypeOptions()}
                ariaLabel={t("settings.bannerType")}
                size="md"
                onValueChange={onBannerGlobalTypeChange}
            />
        </SettingRow>
        <SettingRow settingId="homepage.banner.height" title={t("settings.bannerHeight")} description={t("settings.setTheBannerHeightPx")}>
            <input
                type="number"
                class="control-sm"
                value={tempBannerHeight}
                oninput={(e) => onTempBannerHeightChange((e.currentTarget as HTMLInputElement).value)}
                min="100"
                max="800"
                step="10"
                placeholder={t("settings.eG")}
            />
        </SettingRow>
    </SettingSection>

    {#if bannerGlobalType === "custom"}
        <SettingSection title={t("settings.imageSource")}>
            <SettingRow settingId="homepage.banner.source" title={t("settings.imageSource")} description={t("settings.uploadALocalImageOrEnterA")}>
                <select
                    class="control-md"
                    value={tempBannerType}
                    onchange={(e) => onTempBannerTypeChange((e.currentTarget as HTMLSelectElement).value)}
                >
                    <option value="local">{t("settings.localImage")}</option>
                    <option value="remote">{t("settings.webOrSiyuanImage")}</option>
                </select>
            </SettingRow>

            {#if tempBannerType === "local"}
                <SettingRow settingId="homepage.banner.local-image" title={t("settings.chooseImage")} description={t("settings.chooseALocalBannerImage")}>
                    <button
                        onclick={() => fileInputEl?.click()}
                        class="file-action-btn"
                    >
                        <SiyuanIcon name="folder" size={14} />
                    </button>
                    <input
                        type="file"
                        accept="image/*"
                        bind:this={fileInputEl}
                        onchange={handleImageSelect}
                        style="display:none;"
                    />
                </SettingRow>
            {:else if tempBannerType === "remote"}
                <SettingRow settingId="homepage.banner.remote-url" title={t("settings.imageAddress")} description={t("settings.useAnHttpSUrlOrA")}>
                    <input
                        type="text"
                        class="control-full"
                        value={bannerRemoteUrl}
                        oninput={(e) => onBannerRemoteUrlChange((e.currentTarget as HTMLInputElement).value)}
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
        </SettingSection>

        <!-- 图片预览 -->
        {#if previewSource}
            <SettingSection title={t("settings.imagePreview")}>
                <div class="banner-preview-wrapper">
                    <img src={previewSource} alt={t("settings.bannerImagePreview")} class="banner-preview-image"
                        onerror={(e) => previewErrorSource = e.currentTarget.getAttribute("src") || ""}
                        onload={() => previewErrorSource = ""} />
                </div>
                {#if previewErrorSource === previewSource}
                    <p class="ft__secondary" role="status">{t("settings.couldNotLoadTheImageCheckThe")}</p>
                {/if}
            </SettingSection>
        {/if}
    {:else if bannerGlobalType === "bing"}
        {#if advancedEnabled}
            <SettingSection title={t("settings.bingImageOfTheDay")} premium>
                <SettingRow settingId="homepage.banner.bing-api" title={t("settings.imageService")} description={t("settings.chooseABingWallpaperService")}>
                    <select
                        class="control-lg"
                        value={bingApiType}
                        onchange={(e) => onBingApiTypeChange((e.currentTarget as HTMLSelectElement).value)}
                    >
                        <option value="POD_UHD">{t("settings.bingImageOfTheDayOriginal")}</option>
                        <option value="POD_1K">{t("settings.bingImageOfTheDayP")}</option>
                        <option value="POD_Normal">{t("settings.bingImageOfTheDayStandard")}</option>
                        <option value="rand_uhd">{t("settings.randomBingArchiveImageOriginal")}</option>
                        <option value="rand_1K">{t("settings.randomBingArchiveImageP")}</option>
                        <option value="rand_Normal">{t("settings.randomBingArchiveImageStandard")}</option>
                        <option value="ECY1">{t("settings.animeWallpaper")}</option>
                        <option value="RAND1">{t("settings.randomWallpaper")}</option>
                    </select>
                </SettingRow>
            </SettingSection>
        {:else}
            <AdvancedFeatureLock
                title={t("settings.imageOfTheDay")}
                subtitle={t("settings.banner.dailyBingSubtitle")}
                icon="image"
                features={[t("ai.settings.bingDailyImageSource"), t("ai.settings.imageResolutionAndRandomPastImages")]}
                highlights={[t("ai.settings.dailyImage"), t("ai.settings.bingImage")]}
            />
        {/if}
    {/if}
{/if}

<style>
    .banner-preview-wrapper {
        display: flex;
        justify-content: center;
        padding: 1rem 0;
    }
    .banner-preview-image {
        max-width: 100%;
        max-height: 200px;
        border-radius: 8px;
        object-fit: cover;
    }
</style>
