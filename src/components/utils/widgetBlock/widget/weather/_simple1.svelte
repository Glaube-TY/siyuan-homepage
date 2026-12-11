<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        city: string;
        temperature: string;
        weather: string;
        plugin: any;
        mobile?: boolean;
    }

    let {
        city,
        temperature,
        weather,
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

    // 固定资源路径
    const locationIconPath = "/plugins/siyuan-homepage/asset/Icon/location1.svg";
    const BGImgPath = "/plugins/siyuan-homepage/asset/weatherImg/BGImg1.jpg";

    onMount(() => {
        advancedEnabled = plugin.ADVANCED;
    });
</script>

<div class="content-display-simple1" style:background-image={`url(${BGImgPath})`}>
    {#if advancedEnabled && mobile}
        <div class="mobile-conditions">
            <div>
                <span class="mobile-city"><img src={locationIconPath} alt="" />{city}</span>
                <strong>{temperature === "未知" ? temperature : `${temperature}℃`}</strong>
            </div>
            <img class="mobile-icon" src={weatherIconPath} alt={weather} />
        </div>
    {:else if advancedEnabled}
        <svg viewBox="0 0 100 100">
            {#if weatherIconPath}
                <image
                    href={weatherIconPath}
                    x="50"
                    y="5"
                    width="40"
                    height="40"
                />
            {/if}

            {#if locationIconPath}
                <image
                    href={locationIconPath}
                    x="5"
                    y="50"
                    width="12"
                    height="12"
                />
            {/if}

            <text x="20" y="58" font-size="8" fill="#FDFFFE">{displayCity}</text
            >
            <text
                x="5"
                y="85"
                font-size="25"
                font-weight="bold"
                font-family="Arial"
                fill="white">{temperature}℃</text
            >
            <text x="5" y="95" font-size="8" font-family="Arial" fill="white"
                >{widgetMessage("widget.weather.current")}</text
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
    .mobile-conditions {
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        display: grid;
        grid-template-columns: minmax(0, 1fr) min(36%, 54px);
        align-items: center;
        gap: 6px;
        padding: 8px;
        background: rgba(8, 16, 28, .56);
        color: #fff;
        overflow-wrap: anywhere;
    }

    .mobile-city {
        display: flex;
        align-items: center;
        gap: 3px;
        font-size: 12px;
        line-height: 1.25;
    }

    .mobile-city img {
        flex: 0 0 12px;
        width: 12px;
        height: 12px;
    }

    .mobile-conditions strong {
        display: block;
        margin-top: 3px;
        font-size: clamp(18px, 17cqw, 29px);
        font-variant-numeric: tabular-nums;
        line-height: 1.1;
    }

    .mobile-icon {
        width: 100%;
    }

    .content-display-simple1 {
        width: 100%;
        height: 100%;
        overflow: hidden;
        border-radius: inherit;
        background-position: center;
        background-size: cover;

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
