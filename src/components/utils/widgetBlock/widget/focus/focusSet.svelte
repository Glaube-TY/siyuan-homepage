<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import ImageSourceSetting from "../../shared/ImageSourceSetting.svelte";
    import { openFocusNotifySettingsDialog } from "@/features/focus-notify";
    const { t: widgetMessage } = useI18n();

    interface Props {
        focusImageType?: string;
        breakImageType?: string;
        focusBgImage?: string;
        breakBgImage?: string;
        focusLocalImage?: string | null;
        breakLocalImage?: string | null;
        advancedEnabled?: boolean;
    }

    let {
        focusImageType = $bindable("remote"),
        breakImageType = $bindable("remote"),
        focusBgImage = $bindable("https://haowallpaper.com/link/common/file/previewFileImg/15063728140422464"),
        breakBgImage = $bindable("https://haowallpaper.com/link/common/file/previewFileImg/019ba092d7bb53bcacfdb5a626cbff0d019ba092d7bb53bcacfdb5a626cbff0d"),
        focusLocalImage = $bindable(null),
        breakLocalImage = $bindable(null),
        advancedEnabled = false,
    }: Props = $props();
</script>

<SettingSection title={widgetMessage("widget.time.statistics")}>
    <SettingRow
        title={widgetMessage("widget.time.sharedOnThisDevice")}
        description={widgetMessage("widget.time.focusStatisticsAreStoredLocallyAndSharedBy")}
    />
</SettingSection>

<SettingSection title={widgetMessage("mobile.catalog.focusAlerts")}>
    <SettingRow
        title={widgetMessage("widget.time.globalNotificationRules")}
        description={widgetMessage("widget.time.allFocusWidgetsShareEndOfFocusAnd")}
    >
        <button
            type="button"
            class="b3-button b3-button--text"
            disabled={!advancedEnabled}
            onclick={() => openFocusNotifySettingsDialog(advancedEnabled)}
        >{widgetMessage("widget.time.openFocusNotificationSettings")}</button>
    </SettingRow>
</SettingSection>

<ImageSourceSetting
    title={widgetMessage("widget.time.focusBackground")}
    bind:source={focusImageType}
    bind:remoteUrl={focusBgImage}
    bind:localDataUrl={focusLocalImage}
    remotePlaceholder={widgetMessage("widget.time.enterTheFocusBackgroundImageUrl")}
    uploadLabel={widgetMessage("widget.time.uploadImage")}
    previewAlt={widgetMessage("widget.time.focusBackgroundPreview")}
/>

<ImageSourceSetting
    title={widgetMessage("widget.time.breakBackground")}
    bind:source={breakImageType}
    bind:remoteUrl={breakBgImage}
    bind:localDataUrl={breakLocalImage}
    remotePlaceholder={widgetMessage("widget.time.enterTheBreakBackgroundImageUrl")}
    uploadLabel={widgetMessage("widget.time.uploadImage")}
    previewAlt={widgetMessage("widget.time.breakBackgroundPreview")}
/>
