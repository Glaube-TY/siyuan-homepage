<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import PremiumSelect, { type PremiumSelectOption } from "@/components/utils/shared/PremiumSelect.svelte";
    import { isPremiumWeatherStyle } from "@/features/entitlement/homepage-premium-features";
    const { t: widgetMessage } = useI18n();

    interface Props {
        customWeatherCityName?: string;
        customWeatherCityCode?: string;
        weatherStyle?: string;
        advancedEnabled?: boolean;
    }

    let { customWeatherCityName = $bindable(""), customWeatherCityCode = $bindable(""), weatherStyle = $bindable("default"), advancedEnabled = false }: Props = $props();

    const WEATHER_STYLE_OPTIONS: readonly Pick<PremiumSelectOption, "value" | "label">[] = [
        { value: "default", label: widgetMessage("settings.default") },
        { value: "simple1", label: widgetMessage("widget.time.minimal1") },
        { value: "simple2", label: widgetMessage("widget.time.minimal2") },
    ];

    function getWeatherStyleOptions(): PremiumSelectOption[] {
        return WEATHER_STYLE_OPTIONS.map((option) => {
            const requiresAdvanced = isPremiumWeatherStyle(option.value);
            return requiresAdvanced
                ? { ...option, requiresAdvanced: true, disabled: !advancedEnabled }
                : option;
        });
    }
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.media.style")}>
        <PremiumSelect
            bind:value={weatherStyle}
            options={getWeatherStyleOptions()}
            ariaLabel={widgetMessage("widget.media.weatherStyle")}
            size="sm"
        />
    </SettingRow>
</SettingSection>

{#if weatherStyle === "default" || weatherStyle === "simple1" || weatherStyle === "simple2"}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.media.cityName")}>
            <input
                type="text"
                bind:value={customWeatherCityName}
                placeholder={widgetMessage("widget.media.forExampleBeijing")}
                class="control-full"
            />
        </SettingRow>

        <SettingRow title={widgetMessage("widget.media.cityCode")}>
            <input
                type="text"
                bind:value={customWeatherCityCode}
                placeholder={widgetMessage("widget.media.forExample110000")}
            />
        </SettingRow>

        <div class="help-text">
            {widgetMessage("widget.media.enterASixDigitCityCodeForExample")}<br />
            {widgetMessage("widget.media.whenBothFieldsAreSetTheCityCode")}
        </div>
    </SettingSection>
{/if}

<style lang="scss">
    .help-text {
        padding: 0.75rem;
        background: var(--b3-theme-surface);
        border-radius: 4px;
        font-size: 12px;
        color: var(--b3-theme-on-surface-light);
        line-height: 1.5;
        margin-top: 0.5rem;
    }
</style>
