<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import {
        getHomepageEntitlementSnapshot,
        subscribeHomepageEntitlement,
    } from "@/features/entitlement/homepage-entitlement";
    import ImageSourceSetting from "../../shared/ImageSourceSetting.svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import PremiumSelect, { type PremiumSelectOption } from "@/components/utils/shared/PremiumSelect.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import { isPremiumTimedateMode } from "@/features/entitlement/homepage-premium-features";
    const { t: widgetMessage } = useI18n();

    interface Props {
        plugin: any;
        // 时间样式
        timeType?: string;
        // 时钟配置
        showSeconds?: boolean;
        dateFormat?: string;
        showLunar?: boolean;
        showZodiac?: boolean;
        showSolarTerm?: boolean;
        showWeek?: boolean;
        showDate?: boolean;
        timedateFontSize?: number;
        // 背景图片配置
        morningImageType?: string;
        afternoonImageType?: string;
        nightImageType?: string;
        morningBgUrl?: string;
        afternoonBgUrl?: string;
        nightBgUrl?: string;
        morningBgImage?: string;
        afternoonBgImage?: string;
        nightBgImage?: string;
        // 简单时钟配置
        simple1Size?: number;
        simple1FontWeight?: number;
        simple1ShowSecond?: boolean;
        simple1ShowDate?: boolean;
        // 简单时钟2配置
        simple2BgSelect?: string;
        simple2RemoteBg?: string;
        simple2LocalBg?: string;
        // 表盘时钟配置
        dial1ShowSecond?: boolean;
        dial1ShowMarkers?: boolean;
        dial1ShowDate?: boolean;
        // 表盘2配置
        dial2ShowSecond?: boolean;
        dial2ShowMarkers?: boolean;
        dial2ShowDate?: boolean;
        // 表盘3配置
        dial3ShowSecond?: boolean;
        // 表盘4配置
        dial4ShowSecond?: boolean;
        // 表盘5配置
        dial5ShowSecond?: boolean;
        // 表盘6配置
        dial6ShowSecond?: boolean;
        // 表盘7配置
        dial7ShowSecond?: boolean;
        // 表盘8配置
        dial8ShowSecond?: boolean;
        // 表盘9配置
        dial9ShowSecond?: boolean;
    }

    let {
        plugin,
        timeType = $bindable("classic"),
        showSeconds = $bindable(true),
        dateFormat = $bindable("YYYY年MM月DD日"),
        showLunar = $bindable(true),
        showZodiac = $bindable(true),
        showSolarTerm = $bindable(true),
        showWeek = $bindable(true),
        showDate = $bindable(true),
        timedateFontSize = $bindable(3),
        morningImageType = $bindable("remote"),
        afternoonImageType = $bindable("remote"),
        nightImageType = $bindable("remote"),
        morningBgUrl = $bindable(""),
        afternoonBgUrl = $bindable(""),
        nightBgUrl = $bindable(""),
        morningBgImage = $bindable<string | null>(""),
        afternoonBgImage = $bindable<string | null>(""),
        nightBgImage = $bindable<string | null>(""),
        simple1Size = $bindable(3),
        simple1FontWeight = $bindable(4),
        simple1ShowSecond = $bindable(true),
        simple1ShowDate = $bindable(true),
        simple2BgSelect = $bindable("remote"),
        simple2RemoteBg = $bindable("https://haowallpaper.com/link/common/file/previewFileImg/17882739641666944"),
        simple2LocalBg = $bindable(""),
        dial1ShowSecond = $bindable(true),
        dial1ShowMarkers = $bindable(true),
        dial1ShowDate = $bindable(true),
        dial2ShowSecond = $bindable(true),
        dial2ShowMarkers = $bindable(true),
        dial2ShowDate = $bindable(true),
        dial3ShowSecond = $bindable(true),
        dial4ShowSecond = $bindable(true),
        dial5ShowSecond = $bindable(true),
        dial6ShowSecond = $bindable(true),
        dial7ShowSecond = $bindable(true),
        dial8ShowSecond = $bindable(true),
        dial9ShowSecond = $bindable(true)
    }: Props = $props();

    let advancedEnabled = $state(getHomepageEntitlementSnapshot().advanced);

    const TIME_MODE_OPTIONS: readonly Pick<PremiumSelectOption, "value" | "label">[] = [
        { value: "classic", label: widgetMessage("theme.classic.name") },
        { value: "simple1", label: widgetMessage("widget.time.minimal1") },
        { value: "simple2", label: widgetMessage("widget.time.minimal2") },
        { value: "dial1", label: widgetMessage("widget.time.dial1") },
        { value: "dial2", label: widgetMessage("widget.time.dial2") },
        { value: "dial3", label: widgetMessage("widget.time.dial3") },
        { value: "dial4", label: widgetMessage("widget.time.dial4") },
        { value: "dial5", label: widgetMessage("widget.time.dial5") },
        { value: "dial6", label: widgetMessage("widget.time.dial6") },
        { value: "dial7", label: widgetMessage("widget.time.chineseStyleDial") },
        { value: "dial8", label: widgetMessage("widget.time.inkWashDial") },
        { value: "dial9", label: widgetMessage("widget.time.bearDial") },
    ];

    function getTimeModeOptions(): PremiumSelectOption[] {
        return TIME_MODE_OPTIONS.map((option) => {
            const requiresAdvanced = isPremiumTimedateMode(option.value);
            return requiresAdvanced
                ? { ...option, requiresAdvanced: true, disabled: !advancedEnabled }
                : option;
        });
    }

    onMount(() => subscribeHomepageEntitlement((snapshot) => {
        advancedEnabled = snapshot.advanced;
    }));
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.time.timeFormat")}>
        <PremiumSelect
            bind:value={timeType}
            options={getTimeModeOptions()}
            ariaLabel={widgetMessage("widget.time.timeFormat")}
            size="md"
        />
    </SettingRow>
</SettingSection>

{#if timeType === "classic"}
    <SettingSection title={widgetMessage("widget.time.displayOptions")}>
        <SettingRow title={widgetMessage("widget.time.showSeconds")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showSeconds} />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showDate")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showDate} />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showWeekday")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showWeek} />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showLunarDate")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showLunar} />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showZodiacAnimal")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showZodiac} />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showSolarTerm")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showSolarTerm} />
        </SettingRow>
    </SettingSection>

    {#if showDate}
        <SettingSection>
            <SettingRow title={widgetMessage("widget.time.dateFormat")}>
                <select bind:value={dateFormat} class="control-md">
                    <option value="YYYY年MM月DD日">{widgetMessage("widget.time.localizedDateFormat")}</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="YYYY/MM/DD">YYYY/MM/DD</option>
                    <option value="YYYY.MM.DD">YYYY.MM.DD</option>
                </select>
            </SettingRow>
        </SettingSection>
    {/if}

    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.fontSize2")}>
            <input type="number" min="1" max="10" bind:value={timedateFontSize} class="control-xs" />
        </SettingRow>
    </SettingSection>

    <ImageSourceSetting
        title={widgetMessage("widget.time.morningBackground06001200")}
        bind:source={morningImageType}
        bind:remoteUrl={morningBgUrl}
        bind:localDataUrl={morningBgImage}
        remotePlaceholder={widgetMessage("widget.time.enterTheMorningBackgroundImageUrl")}
        uploadLabel={widgetMessage("widget.time.uploadImage")}
        previewAlt={widgetMessage("widget.time.morningBackgroundPreview")}
    />

    <ImageSourceSetting
        title={widgetMessage("widget.time.afternoonBackground12001800")}
        bind:source={afternoonImageType}
        bind:remoteUrl={afternoonBgUrl}
        bind:localDataUrl={afternoonBgImage}
        remotePlaceholder={widgetMessage("widget.time.enterTheAfternoonBackgroundImageUrl")}
        uploadLabel={widgetMessage("widget.time.uploadImage")}
        previewAlt={widgetMessage("widget.time.afternoonBackgroundPreview")}
    />

    <ImageSourceSetting
        title={widgetMessage("widget.time.eveningBackground18000600")}
        bind:source={nightImageType}
        bind:remoteUrl={nightBgUrl}
        bind:localDataUrl={nightBgImage}
        remotePlaceholder={widgetMessage("widget.time.enterTheEveningBackgroundImageUrl")}
        uploadLabel={widgetMessage("widget.time.uploadImage")}
        previewAlt={widgetMessage("widget.time.eveningBackgroundPreview")}
    />

{:else if timeType === "simple1"}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.clockSize")}>
            <input type="number" bind:value={simple1Size} class="control-xs" />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.fontWeight")}>
            <input type="number" bind:value={simple1FontWeight} class="control-xs" />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showSeconds2")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={simple1ShowSecond} />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showDate")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={simple1ShowDate} />
        </SettingRow>
    </SettingSection>

{:else if timeType === "simple2"}
    <ImageSourceSetting
        title={widgetMessage("widget.time.backgroundSettings")}
        bind:source={simple2BgSelect}
        bind:remoteUrl={simple2RemoteBg}
        bind:localDataUrl={simple2LocalBg}
        remotePlaceholder={widgetMessage("widget.time.enterARemoteImageUrl")}
        uploadLabel={widgetMessage("widget.time.uploadImage")}
        previewAlt={widgetMessage("widget.time.minimal2ClockBackgroundPreview")}
    />

{:else if timeType === "dial1"}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.showSecondHand")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial1ShowSecond} />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showHourMarkers")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial1ShowMarkers} />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showDate")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial1ShowDate} />
        </SettingRow>
    </SettingSection>

{:else if timeType === "dial2"}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.showSecondHand")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial2ShowSecond} />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showHourMarkers")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial2ShowMarkers} />
        </SettingRow>
        <SettingRow title={widgetMessage("widget.time.showDate")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial2ShowDate} />
        </SettingRow>
    </SettingSection>

{:else if timeType === "dial3"}
    {#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.showSecondHand")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial3ShowSecond} />
        </SettingRow>
    </SettingSection>
    {:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.time.clock")}
        subtitle={widgetMessage("widget.time.showTheCurrentTimeInAChoiceOf")}
        icon="clock"
        features={[
            widgetMessage("widget.time.chooseAClockStyle"),
            widgetMessage("widget.time.analogDials"),
            widgetMessage("widget.time.showTheTimeOnTheHomepage")
        ]}
        highlights={[widgetMessage("widget.time.analogClock"), widgetMessage("widget.time.multipleStyles"), widgetMessage("widget.time.homepageDisplay")]}
    />
    {/if}

{:else if timeType === "dial4"}
    {#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.showSecondHand")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial4ShowSecond} />
        </SettingRow>
    </SettingSection>
    {:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.time.clock")}
        subtitle={widgetMessage("widget.time.showTheCurrentTimeInAChoiceOf")}
        icon="clock"
        features={[
            widgetMessage("widget.time.chooseAClockStyle"),
            widgetMessage("widget.time.analogDials"),
            widgetMessage("widget.time.showTheTimeOnTheHomepage")
        ]}
        highlights={[widgetMessage("widget.time.analogClock"), widgetMessage("widget.time.multipleStyles"), widgetMessage("widget.time.homepageDisplay")]}
    />
    {/if}

{:else if timeType === "dial5"}
    {#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.showSecondHand")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial5ShowSecond} />
        </SettingRow>
    </SettingSection>
    {:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.time.clock")}
        subtitle={widgetMessage("widget.time.showTheCurrentTimeInAChoiceOf")}
        icon="clock"
        features={[
            widgetMessage("widget.time.chooseAClockStyle"),
            widgetMessage("widget.time.analogDials"),
            widgetMessage("widget.time.showTheTimeOnTheHomepage")
        ]}
        highlights={[widgetMessage("widget.time.analogClock"), widgetMessage("widget.time.multipleStyles"), widgetMessage("widget.time.homepageDisplay")]}
    />
    {/if}

{:else if timeType === "dial6"}
    {#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.showSecondHand")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial6ShowSecond} />
        </SettingRow>
    </SettingSection>
    {:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.time.clock")}
        subtitle={widgetMessage("widget.time.showTheCurrentTimeInAChoiceOf")}
        icon="clock"
        features={[
            widgetMessage("widget.time.chooseAClockStyle"),
            widgetMessage("widget.time.analogDials"),
            widgetMessage("widget.time.showTheTimeOnTheHomepage")
        ]}
        highlights={[widgetMessage("widget.time.analogClock"), widgetMessage("widget.time.multipleStyles"), widgetMessage("widget.time.homepageDisplay")]}
    />
    {/if}

{:else if timeType === "dial7"}
    {#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.showSecondHand")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial7ShowSecond} />
        </SettingRow>
    </SettingSection>
    {:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.time.clock")}
        subtitle={widgetMessage("widget.time.showTheCurrentTimeInAChoiceOf")}
        icon="clock"
        features={[
            widgetMessage("widget.time.chooseAClockStyle"),
            widgetMessage("widget.time.analogDials"),
            widgetMessage("widget.time.showTheTimeOnTheHomepage")
        ]}
        highlights={[widgetMessage("widget.time.analogClock"), widgetMessage("widget.time.multipleStyles"), widgetMessage("widget.time.homepageDisplay")]}
    />
    {/if}

{:else if timeType === "dial8"}
    {#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.showSecondHand")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial8ShowSecond} />
        </SettingRow>
    </SettingSection>
    {:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.time.clock")}
        subtitle={widgetMessage("widget.time.showTheCurrentTimeInAChoiceOf")}
        icon="clock"
        features={[
            widgetMessage("widget.time.chooseAClockStyle"),
            widgetMessage("widget.time.analogDials"),
            widgetMessage("widget.time.showTheTimeOnTheHomepage")
        ]}
        highlights={[widgetMessage("widget.time.analogClock"), widgetMessage("widget.time.multipleStyles"), widgetMessage("widget.time.homepageDisplay")]}
    />
    {/if}

{:else if timeType === "dial9"}
    {#if advancedEnabled}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.time.showSecondHand")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dial9ShowSecond} />
        </SettingRow>
    </SettingSection>
    {:else}
    <AdvancedFeatureLock
        title={widgetMessage("widget.time.clock")}
        subtitle={widgetMessage("widget.time.showTheCurrentTimeInAChoiceOf")}
        icon="clock"
        features={[
            widgetMessage("widget.time.chooseAClockStyle"),
            widgetMessage("widget.time.analogDials"),
            widgetMessage("widget.time.showTheTimeOnTheHomepage")
        ]}
        highlights={[widgetMessage("widget.time.analogClock"), widgetMessage("widget.time.multipleStyles"), widgetMessage("widget.time.homepageDisplay")]}
    />
    {/if}
{/if}
