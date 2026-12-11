<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        city: string;
        temperature: string;
        weather: string;
        humidity: string;
        wind_direction: string;
        wind_power: string;
        plugin: any;
        mobile?: boolean;
    }

    let {
        city,
        temperature,
        weather,
        humidity,
        wind_direction,
        wind_power,
        plugin,
        mobile = false
    }: Props = $props();

    let advancedEnabled = $state(false);

    // 城市名称裁剪函数
    function truncateCityName(cityName: string): string {
        if (cityName.length > 5) {
            return cityName.substring(0, 5) + "…";
        }
        return cityName;
    }

    // 天气渐变颜色映射表（右上角颜色）- 极低饱和度版本
    const weatherGradientMap: { [key: string]: string } = {
        // 晴天相关 - 极柔和的暖色调
        晴: "#FFF5CC",
        晴天: "#FFF5CC",
        晴朗: "#FFF5CC",
        多云: "#E6F3FF",
        少云: "#E6F3FF",
        疏云: "#E6F3FF",
        晴间多云: "#E6F3FF",
        晴转多云: "#E6F3FF",

        // 阴天相关 - 极柔和的灰色调
        阴: "#F0F0F0",
        阴天: "#F0F0F0",
        阴霾: "#F0F0F0",
        阴郁: "#F0F0F0",
        阴转晴: "#F0F0F0",
        晴转阴: "#F0F0F0",

        // 雪天相关 - 极柔和的冷色调
        小雪: "#F5F9FF",
        中雪: "#F0F5FF",
        大雪: "#EBF0FF",
        暴雪: "#E6EBFF",
        雪: "#F5F9FF",
        阵雪: "#F5F9FF",
        雨夹雪: "#F5F9FF",
        小雪转中雪: "#F0F5FF",
        中雪转大雪: "#EBF0FF",

        // 雨天相关 - 极柔和的蓝色调
        小雨: "#E6F0FF",
        中雨: "#E0EBFF",
        大雨: "#DAE6FF",
        暴雨: "#D4E1FF",
        雷阵雨: "#E6E6FF",
        阵雨: "#E6F0FF",
        雨: "#E6F0FF",
        雷雨: "#E6E6FF",
        雷暴: "#E6E6FF",
        强降雨: "#DAE6FF",
        暴雨到大暴雨: "#D4E1FF",
        大暴雨: "#D4E1FF",

        // 雾天相关 - 极柔和的浅灰色调
        雾: "#F8F8F8",
        浓雾: "#F0F0F0",
        薄雾: "#FCFCFC",
        雾霾: "#E0E0E0",
        霾: "#E0E0E0",
        雾霾天气: "#E0E0E0",
        重度雾霾: "#C0C0C0",
        轻度雾霾: "#E8E8E8",

        // 极端天气 - 极柔和的深色调
        沙尘暴: "#F0E6D6",
        沙尘: "#F0E6D6",
        扬沙: "#F0E6D6",
        龙卷风: "#E8DED0",
        台风: "#E8DED0",
        飓风: "#E8DED0",
        冰雹: "#F0F2F5",
        霜冻: "#F0F2F5",
        霜: "#F0F2F5",
        结冰: "#F0F2F5",

        // 默认颜色
        default: "#E6F3FF",
    };

    // 天气图标映射表
    const weatherIconMap: { [key: string]: string } = {
        // 晴天相关
        晴: "晴.svg",
        晴天: "晴.svg",
        晴朗: "晴.svg",
        多云: "多云.svg",
        少云: "多云.svg",
        疏云: "多云.svg",
        晴间多云: "多云.svg",
        晴转多云: "多云.svg",

        // 阴天相关
        阴: "阴.svg",
        阴天: "阴.svg",
        阴霾: "阴.svg",
        阴郁: "阴.svg",
        阴转晴: "阴.svg",
        晴转阴: "阴.svg",

        // 雪天相关
        小雪: "小雪.svg",
        中雪: "中雪.svg",
        大雪: "大雪.svg",
        暴雪: "大雪.svg",
        雪: "小雪.svg",
        阵雪: "小雪.svg",
        雨夹雪: "小雪.svg",
        小雪转中雪: "中雪.svg",
        中雪转大雪: "大雪.svg",

        // 雨天相关（使用对应的雨图标）
        小雨: "小雨.svg",
        中雨: "中雨.svg",
        大雨: "大雨.svg",
        暴雨: "暴雨.svg",
        雷阵雨: "雷阵雨.svg",
        阵雨: "阵雨.svg",
        雨: "小雨.svg",
        雷雨: "雷阵雨.svg",
        雷暴: "雷阵雨.svg",
        强降雨: "大雨.svg",
        暴雨到大暴雨: "暴雨.svg",
        大暴雨: "暴雨.svg",

        // 雾天相关
        雾: "雾.svg",
        浓雾: "雾.svg",
        薄雾: "雾.svg",
        雾霾: "霾.svg",
        霾: "霾.svg",
        雾霾天气: "霾.svg",
        重度雾霾: "霾.svg",
        轻度雾霾: "霾.svg",

        // 极端天气
        沙尘暴: "沙尘暴.svg",
        沙尘: "沙尘暴.svg",
        扬沙: "沙尘暴.svg",
        龙卷风: "龙卷风.svg",
        台风: "龙卷风.svg",
        飓风: "龙卷风.svg",
        冰雹: "冰雹.svg",
        霜冻: "霜冻.svg",
        霜: "霜冻.svg",
        结冰: "霜冻.svg",

        // 默认图标
        default: "多云.svg",
    };

    // 基于 props 直接派生
    let displayCity = $derived(truncateCityName(city));
    let weatherIconPath = $derived(
        `/plugins/siyuan-homepage/asset/Icon/${weatherIconMap[weather] || weatherIconMap["default"]}`
    );

    onMount(() => {
        advancedEnabled = plugin.ADVANCED;
    });
</script>

<div
    class="content-display-simple1"
    style:background={`linear-gradient(135deg, #C0E3FF 0%, ${weatherGradientMap[weather] || weatherGradientMap["default"]} 100%)`}
>
    {#if advancedEnabled && mobile}
        <div class="mobile-weather-details">
            <div class="mobile-current">
                <strong>{temperature === "未知" ? temperature : `${temperature}°`}</strong>
                <span>{displayCity} · {weather}</span>
                <img src={weatherIconPath} alt="" />
            </div>
            <dl>
                <div><dt>{widgetMessage("widget.media.humidity")}</dt><dd>{humidity === "未知" ? humidity : `${humidity}%`}</dd></div>
                <div><dt>{widgetMessage("widget.media.windDirection")}</dt><dd>{wind_direction}</dd></div>
                <div><dt>{widgetMessage("widget.media.windSpeed")}</dt><dd>{wind_power === "未知" ? wind_power : widgetMessage("widget.media.force", { value1: String(wind_power) })}</dd></div>
            </dl>
        </div>
    {:else if advancedEnabled}
        <svg viewBox="0 0 100 100">
            <!-- 渐变定义 -->
            <defs>
                <linearGradient
                    id="weatherGradient"
                    x1="100%"
                    y1="0%"
                    x2="0%"
                    y2="100%"
                >
                    <stop
                        offset="0%"
                        stop-color={weatherGradientMap[weather] ||
                            weatherGradientMap["default"]}
                    />
                    <stop offset="50%" stop-color="#C0E3FF" />
                    <stop offset="100%" stop-color="#C0E3FF" />
                </linearGradient>
            </defs>

            <!-- 使用渐变填充的背景矩形 -->
            <rect
                x="0"
                y="0"
                width="100"
                height="100"
                fill="url(#weatherGradient)"
            />

            <text
                x="10"
                y="30"
                font-size="25"
                font-weight="bold"
                font-family="Arial"
                fill="black">{temperature}°</text
            >

            {#if weatherIconPath}
                <image
                    href={weatherIconPath}
                    x="60"
                    y="10"
                    width="30"
                    height="30"
                />
            {/if}

            <text x="10" y="40" font-size="8" fill="black">{displayCity}</text>

            <text x="10" y="52" font-size="8" fill="black">{weather}</text>

            <rect
                x="5"
                y="65"
                width="90"
                height="30"
                fill="white"
                rx="5"
                ry="5"
            />

            <text x="20" y="76" font-size="6" fill="black" text-anchor="middle"
                >{humidity}%</text
            >
            <text
                x="20"
                y="86"
                font-size="5"
                fill="#2A2B2E"
                text-anchor="middle">{widgetMessage("widget.media.humidity")}</text
            >

            <text x="50" y="76" font-size="6" fill="black" text-anchor="middle"
                >{wind_direction}</text
            >
            <text
                x="50"
                y="86"
                font-size="5"
                fill="#2A2B2E"
                text-anchor="middle">{widgetMessage("widget.media.windDirection")}</text
            >

            <text x="80" y="76" font-size="6" fill="black" text-anchor="middle"
                >{wind_power}{widgetMessage("widget.media.force2")}</text
            >
            <text
                x="80"
                y="86"
                font-size="5"
                fill="#2A2B2E"
                text-anchor="middle">{widgetMessage("widget.media.windSpeed")}</text
            >
        </svg>
    {:else}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title={widgetMessage("widget.media.weather")}
                subtitle={widgetMessage("widget.media.seeCurrentWeatherConditionsOnTheHomepage")}
                icon="cloud"
                features={[
                    widgetMessage("widget.media.seeCurrentWeatherOnTheHomepage"),
                    widgetMessage("widget.media.compactCardStyles"),
                    widgetMessage("widget.media.planForTheWeather")
                ]}
                highlights={[widgetMessage("widget.media.currentWeather"), widgetMessage("widget.media.compactCard"), widgetMessage("widget.media.dailyPlanning")]}
                compact
            />
        </div>
    {/if}
</div>

<style lang="scss">
    .mobile-weather-details {
        box-sizing: border-box;
        display: grid;
        grid-template-rows: minmax(0, 1fr) auto;
        gap: 4px;
        height: 100%;
        padding: 6px;
        color: #17263d;
        overflow-wrap: anywhere;
    }

    .mobile-current {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 33px;
        align-content: center;
        align-items: center;
        font-size: 11px;
    }

    .mobile-current strong {
        font-size: clamp(16px, 15cqw, 25px);
        line-height: 1;
    }

    .mobile-current img {
        grid-column: 2;
        grid-row: 1 / span 2;
        width: 33px;
    }

    .mobile-weather-details dl {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        margin: 0;
        padding: 4px 2px;
        border-radius: 6px;
        background: #fff;
        text-align: center;
        font-size: 11px;
        line-height: 1.2;
    }

    .mobile-weather-details dd {
        margin: 0;
        font-weight: 600;
    }

    .content-display-simple1 {
        width: 100%;
        height: 100%;
        overflow: hidden;
        border-radius: inherit;

        svg {
            display: block;
            width: 100%;
            height: 100%;
        }

        .content-not-advanced {
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 1rem;
            text-align: center;
            color: #666;
        }
    }
</style>
