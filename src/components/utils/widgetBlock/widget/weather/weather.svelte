<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { UapiClient } from "uapi-sdk-typescript";

    import Simple1 from "./_simple1.svelte";
    import Simple2 from "./_simple2.svelte";
    import { parseWeatherConfig } from "./weatherConfigParser";
    import Thermometer from "@lucide/svelte/icons/thermometer";
    import CloudSun from "@lucide/svelte/icons/cloud-sun";
    import Wind from "@lucide/svelte/icons/wind";
    import Droplets from "@lucide/svelte/icons/droplets";
    import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";
    import WidgetFeedback from "@/homepage/theme/widgetPresentation/components/WidgetFeedback.svelte";
    import { describeDesktopWidgetFailure, fetchDesktopWidget } from "@/utils/desktopWidgetRequest";
    const { t: widgetMessage } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin = $bindable(), contentTypeJson = "{}", placement }: Props = $props();
    const mobile = $derived(placement === "mobile");

    function parseContentTypeJson(raw: string): any {
        try {
            return JSON.parse(raw || "{}");
        } catch {
            return {};
        }
    }

    const parsedContent = $derived(parseContentTypeJson(contentTypeJson));
    const weatherConfig = $derived(parseWeatherConfig(parsedContent?.data));
    const cityName = $derived(weatherConfig.cityName);
    const cityCode = $derived(weatherConfig.cityCode);
    const weatherStyle = $derived(weatherConfig.weatherStyle);

    let city: string = $state(widgetMessage("mobile.loading"));
    let temperature: string = $state(widgetMessage("mobile.loading"));
    let weather: string = $state(widgetMessage("mobile.loading"));
    let wind_direction: string = $state(widgetMessage("mobile.loading"));
    let wind_power: string = $state(widgetMessage("mobile.loading"));
    let humidity: string = $state(widgetMessage("mobile.loading"));
    let reportTime: string = $state(widgetMessage("mobile.loading"));
    let destroyed = false;
    let weatherStatus = $state<"loading" | "ready" | "failed" | "empty">("loading");
    let classicDesktop = $state(false);
    let weatherFailure = $state("");
    let requestPending = false;

    function buildWeatherParams(cityName: string, cityCode: string): Record<string, string> {
        // cityCode 优先，因为更精确
        if (cityCode) {
            return { adcode: cityCode };
        }
        if (cityName) {
            return { city: cityName };
        }
        // 两者都为空时传空对象，不携带 city 和 adcode 字段
        return {};
    }

    async function loadWeather() {
        const payload = buildWeatherParams(cityName, cityCode);
        if (classicDesktop) {
            const query = new URLSearchParams(payload);
            const response = await fetchDesktopWidget("https://uapis.cn/api/v1/misc/weather?" + query);
            return response.json();
        }
        const client = new UapiClient("https://uapis.cn");
        // @ts-expect-error - SDK 通过 (this as any) 动态挂载 misc，类型声明中不存在
        const response = await client.misc.getMiscWeather(payload);
        return response;
    }

    async function refreshWeather(): Promise<void> {
        if (requestPending) return;
        requestPending = true;
        weatherStatus = "loading";
        weatherFailure = "";
        try {
            const result = await loadWeather();
            if (destroyed) return;
            if (classicDesktop && (result?.temperature == null || result.temperature === "")) {
                weatherStatus = "empty";
                return;
            }
            if (!result) {
                weatherStatus = "failed";
                return;
            }
            city = result.city || widgetMessage("widget.media.unknownCity");
            temperature = result.temperature !== undefined ? `${result.temperature}` : widgetMessage("widget.media.unknown");
            weather = result.weather || widgetMessage("widget.media.unknown");
            wind_direction = result.wind_direction && result.wind_direction !== "无" ? `${result.wind_direction}` : widgetMessage("widget.media.unknown");
            wind_power = result.wind_power && result.wind_power !== "无" ? `${result.wind_power}` : widgetMessage("widget.media.unknown");
            humidity = result.humidity !== undefined ? `${result.humidity}` : widgetMessage("widget.media.unknown");
            reportTime = result.report_time ? `${result.report_time}` : "";
            weatherStatus = "ready";
        } catch (error) {
            if (destroyed) return;
            if (classicDesktop) weatherFailure = describeDesktopWidgetFailure(error, widgetMessage);
            if (!mobile) city = temperature = weather = wind_direction = wind_power = humidity = widgetMessage("widget.media.couldNotLoad");
            weatherStatus = "failed";
        } finally {
            requestPending = false;
        }
    }

    onMount(() => {
        void refreshWeather();
        return () => { destroyed = true; };
    });
</script>

<div class="content-display" class:mobile data-weather-style={weatherStyle} use:observeCompactDesktopWidget={(classic) => { classicDesktop = classic; }}>
    {#if classicDesktop && (weatherStyle === "default" || plugin.ADVANCED) && weatherStatus !== "ready"}
        <WidgetFeedback title={weatherStatus === "loading" ? widgetMessage("widget.media.loadingWeather2") : weatherStatus === "empty" ? widgetMessage("widget.media.noWeatherData") : widgetMessage("widget.media.couldNotLoadTheWeather")}
            detail={weatherFailure} failed={weatherStatus === "failed"} loading={weatherStatus === "loading"}
            onAction={weatherStatus === "loading" ? undefined : refreshWeather} />
    {:else if mobile && (weatherStyle === "default" || plugin.ADVANCED) && weatherStatus !== "ready"}
        <div class="mobile-weather-status">
            <span role="status">{weatherStatus === "failed" ? widgetMessage("widget.media.couldNotLoadTheWeather") : widgetMessage("widget.media.loadingWeather")}</span>
            {#if weatherStatus === "failed"}
                <button type="button" onclick={refreshWeather}>{widgetMessage("common.retry")}</button>
            {/if}
        </div>
    {:else if classicDesktop && weatherStyle === "default"}
        <section class="classic-weather" aria-label={widgetMessage("widget.weather.title")}>
            <header><CloudSun size={15} aria-hidden="true" /><h3>{widgetMessage("widget.weather.title")}</h3></header>
            <div class="weather-reading">
                <strong>{temperature}<small>°C</small></strong>
                <div><b>{city}</b><span>{weather}</span></div>
            </div>
            <div class="weather-details">
                <span><Wind size={13} aria-hidden="true" />{wind_direction} {wind_power === widgetMessage("widget.media.unknown") ? "—" : widgetMessage("widget.media.force3", { value1: String(wind_power) })}</span>
                <span><Droplets size={13} aria-hidden="true" />{humidity === "未知" ? "—" : humidity + "%"}</span>
            </div>
            {#if reportTime}<small class="weather-report" title={reportTime}>{widgetMessage("widget.docs.updated")} {reportTime}</small>{/if}
        </section>
    {:else if weatherStyle === "default"}
        <div
            class="weather-default-content"
            style="display: flex; flex-direction: column; padding: 1rem; overflow: auto;"
        >
            <h3 class="widget-title">🌦{city}{widgetMessage("widget.media.weather2")}</h3>
            <div class="weather-content-container">
                <div class="weather-info-grid">
                    <div class="info-item">
                        <Thermometer class="weather-icon" size={20} />
                        <span id="temperature">{temperature}℃</span>
                    </div>
                    <div class="info-item">
                        <CloudSun class="weather-icon" size={20} />
                        <span id="weather">{weather}</span>
                    </div>
                    <div class="info-item">
                        <Wind class="weather-icon" size={20} />
                        <span id="wind-direction">{wind_direction}</span>
                        <span id="wind-power">{wind_power}{widgetMessage("widget.media.force2")}</span>
                    </div>
                    <div class="info-item">
                        <Droplets class="weather-icon" size={20} />
                        <span id="humidity">{humidity}%</span>
                    </div>
                </div>
                {#if reportTime}
                    <div class="report-time">{widgetMessage("widget.media.lastUpdated")}{reportTime}</div>
                {/if}
            </div>
        </div>
    {:else if weatherStyle === "simple1"}
        <Simple1 {city} {temperature} {weather} {plugin} {mobile} />
    {:else if weatherStyle === "simple2"}
        <Simple2 {city} {temperature} {weather} {humidity} {wind_direction} {wind_power} {plugin} {mobile} />
    {/if}
</div>

<style lang="scss">
    .widget-title {
        font-size: 18px;
        font-weight: 600;
        margin-bottom: 0.5rem;
        padding-bottom: 0.3rem;
        border-bottom: 1px solid var(--b3-border-color);
        text-align: center;
        display: inline-block;
        line-height: 1.2;
    }

    .content-display {
        width: 100%;
        height: calc(100%);
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        border-radius: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
    }

    .weather-content-container {
        flex: 1;
        overflow-y: auto;
    }

    .weather-info-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
        gap: 0.75rem;
        margin-bottom: 1rem;
    }

    .info-item {
        background-color: var(--b3-theme-surface);
        padding: 0.75rem;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
        display: flex;
        align-items: center;
        font-size: 1rem;
        color: var(--b3-theme-primary);
        font-weight: bold;
    }

    .info-item :global(.weather-icon) {
        margin-right: 8px;
        min-width: 20px;
        text-align: center;
    }

    .info-item :global(.weather-icon:hover) {
        transform: scale(1.1);
        transition: transform 0.2s ease-in-out;
    }

    .mobile-weather-status {
        box-sizing: border-box;
        min-width: 0;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 5px;
        padding: 6px;
        border-radius: inherit;
        background: #142237;
        color: #f4f7fc;
        font-size: 14px;
        font-weight: 600;
        text-align: center;
    }

    .mobile-weather-status button {
        box-sizing: border-box;
        min-width: 72px;
        min-height: 44px;
        padding: 6px 12px;
        border: 1px solid #9bb0cb;
        border-radius: 8px;
        background: #293e59;
        color: inherit;
        font: inherit;
        touch-action: manipulation;
    }

    .content-display.mobile .weather-default-content {
        padding: 8px !important;
    }

    .content-display.mobile .weather-info-grid {
        grid-template-columns: minmax(0, 1fr);
        gap: 4px;
        margin-bottom: 4px;
    }

    .content-display.mobile .info-item {
        min-width: 0;
        flex-wrap: wrap;
        padding: 4px;
        color: var(--b3-theme-on-background);
        overflow-wrap: anywhere;
    }

    .content-display.mobile .widget-title,
    .content-display.mobile .report-time {
        overflow-wrap: anywhere;
    }

    @media (max-width: 480px) {
        .widget-title {
            font-size: 16px;
        }
    }
</style>
