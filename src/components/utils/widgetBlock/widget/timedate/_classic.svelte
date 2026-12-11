<script lang="ts">
    import { calendarLabel } from "../almanac/calendarLabels";
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { subscribeSharedSecondClock } from "./sharedSecondClock";
    import { getImage } from "@/components/tools/getImage";
    import { SolarDay, LunarDay, EarthBranch } from "tyme4ts";
    const { t: widgetMessage, date: localizedDate, language } = useI18n();

    interface Props {
        contentTypeJson?: string;
        mobile?: boolean;
    }

    let { contentTypeJson = "{}", mobile = false }: Props = $props();

    // 时间相关状态
    let currentTime = $state(new Date());
    let timeOfDay = $state("afternoon");

    // 初始化时间段
    const initTimeOfDay = () => {
        const hour = currentTime.getHours();
        if (hour >= 6 && hour < 12) {
            timeOfDay = "morning";
        } else if (hour >= 12 && hour < 18) {
            timeOfDay = "afternoon";
        } else {
            timeOfDay = "night";
        }
    };
    let timedateFontSize = $state(2);

    // 设置项默认值
    let showSeconds: boolean = $state(true);
    let dateFormat: string = "YYYY-MM-DD";
    let showLunar: boolean = $state(true);
    let showZodiac: boolean = $state(true);
    let showSolarTerm: boolean = $state(true);
    let showWeek: boolean = $state(true);
    let showDate: boolean = $state(true);

    // 更新时间段（早/中/晚）
    const updateTimeOfDay = () => {
        const hour = currentTime.getHours();
        let newTimeOfDay = "afternoon";

        if (hour >= 6 && hour < 12) {
            newTimeOfDay = "morning";
        } else if (hour >= 12 && hour < 18) {
            newTimeOfDay = "afternoon";
        } else {
            newTimeOfDay = "night";
        }

        timeOfDay = newTimeOfDay;
    };

    // 根据当前时间更新显示内容
    const updateTime = () => {
        currentTime = new Date();
        updateTimeOfDay();
    };

    // 日期格式化函数
    const formatDateString = (date: Date): string => {
        const year = date.getFullYear().toString();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        switch (dateFormat) {
            case "YYYY年MM月DD日":
                return language === "zh-CN" ? year + "年" + month + "月" + day + "日" : localizedDate(date, { year: "numeric", month: "short", day: "numeric" });
            case "YYYY-MM-DD":
                return `${year}-${month}-${day}`;
            case "YYYY/MM/DD":
                return `${year}/${month}/${day}`;
            case "YYYY.MM.DD":
                return `${year}.${month}.${day}`;
            default:
                return localizedDate(date);
        }
    };

    let lunarDayStr = $state("");
    let zodiac = $state(""); // 生肖
    let lunarZodiacIcon = $state(""); // 生肖图标
    let solarTerm = $state(""); // 节气
    // 获取农历等信息
    const updateDateAndLunar = () => {
        try {
            // 使用当前时间创建公历日期
            const y = currentTime.getFullYear();
            const m = currentTime.getMonth() + 1;
            const d = currentTime.getDate();
            const solarDay: SolarDay = SolarDay.fromYmd(y, m, d);
            const lunarDay: LunarDay = solarDay.getLunarDay(); // 获取农历日期

            lunarDayStr = lunarDay.toString().replace("农历", ""); // 转换为中文格式


            // 获取生肖（从lunarDayStr中提取地支）
            const earthBranchName = lunarDayStr.charAt(1);
            const earthBranch = EarthBranch.fromName(earthBranchName);
            const zodiacName = earthBranch.getZodiac().getName();
            zodiac = calendarLabel(zodiacName, widgetMessage);
            // 生肖图标映射
            const zodiacIcons: Record<string, string> = {
                鼠: "🐭",
                牛: "🐮",
                虎: "🐯",
                兔: "🐰",
                龙: "🐉",
                蛇: "🐍",
                马: "🐴",
                羊: "🐑",
                猴: "🐵",
                鸡: "🐔",
                狗: "🐶",
                猪: "🐷",
            };
            // 获取生肖图标
            lunarZodiacIcon = zodiacIcons[zodiacName] || "";

            // 获取节气
            solarTerm = calendarLabel(solarDay.getTerm().getName() || "", widgetMessage);
            if (language === "en") {
                const lunarMonth = lunarDay.getLunarMonth();
                lunarDayStr = widgetMessage(lunarMonth.isLeap() ? "calendar.lunar.leapDate" : "widget.media.lunarDateValue", {
                    month: lunarMonth.getMonth(), day: lunarDay.getDay(),
                });
            }
        } catch (error) {
            console.error("获取农历失败:", error);
            lunarDayStr = "";
            zodiac = "";
            lunarZodiacIcon = "";
            solarTerm = "";
        }
    };

    // 当前日期字符串（根据格式变化）
    let currentDateStr = $derived(formatDateString(currentTime));
    const civilDate = $derived([showDate && currentDateStr, showWeek && localizedDate(currentTime, { weekday: "long" })].filter(Boolean).join(" · "));
    const traditionalDate = $derived([showLunar && lunarDayStr, showZodiac && zodiac, showSolarTerm && solarTerm].filter(Boolean).join(" · "));
    const clockText = $derived(currentTime.toLocaleTimeString(language, {
        hour: "2-digit",
        minute: "2-digit",
        second: showSeconds ? "2-digit" : undefined,
        hour12: false,
    }));

    // 获取今天零点的时间戳
    const getMidnightTimestamp = (): number => {
        const now = new Date();
        const midnight = new Date(now);
        midnight.setHours(24, 0, 0, 0); // 设置为明天零点
        return midnight.getTime();
    };

    let morningImageType = $state("remote");
    let afternoonImageType = $state("remote");
    let nightImageType = $state("remote");

    let morningBgUrl: string =
        $state("https://haowallpaper.com/link/common/file/previewFileImg/16637944029171072");
    let afternoonBgUrl: string =
        $state("https://haowallpaper.com/link/common/file/previewFileImg/16989237330693504");
    let nightBgUrl: string =
        $state("https://haowallpaper.com/link/common/file/previewFileImg/15477811848581440");

    let morningBgImage: string = $state("");
    let afternoonBgImage: string = $state("");
    let nightBgImage: string = $state("");

    onMount(() => {
        if (contentTypeJson) {
            try {
                const config = JSON.parse(contentTypeJson);
                if (config.type === "timedate" && config.data) {
                    // 时钟组件经典样式相关变量
                    showSeconds = config.data.showSeconds ?? true;
                    dateFormat = config.data.dateFormat ?? "YYYY-MM-DD";
                    showLunar = config.data.showLunar ?? true;
                    showZodiac = config.data.showZodiac ?? true;
                    showSolarTerm = config.data.showSolarTerm ?? true;
                    showWeek = config.data.showWeek ?? true;
                    showDate = config.data.showDate ?? true;

                    morningImageType =
                        config.data.morningImageType || morningImageType;
                    afternoonImageType =
                        config.data.afternoonImageType || afternoonImageType;
                    nightImageType =
                        config.data.nightImageType || nightImageType;

                    morningBgUrl = config.data.morningBgUrl || morningBgUrl;
                    afternoonBgUrl =
                        config.data.afternoonBgUrl || afternoonBgUrl;
                    nightBgUrl = config.data.nightBgUrl || nightBgUrl;

                    // 保留本地图片设置
                    morningBgImage =
                        config.data.morningBgImage || morningBgImage;
                    afternoonBgImage =
                        config.data.afternoonBgImage || afternoonBgImage;
                    nightBgImage = config.data.nightBgImage || nightBgImage;

                    timedateFontSize =
                        config.data.timedateFontSize || timedateFontSize;
                }
            } catch (e) {
                console.warn("无法解析 contentTypeJson", e);
            }
        }
        initTimeOfDay(); // 初始化时间段
        loadImageForTimeOfDay();
        updateTime();
        updateDateAndLunar();

        const unsubscribeClock = subscribeSharedSecondClock((now) => {
            currentTime = now;
            initTimeOfDay();
        });
        let dailyUpdateInterval: ReturnType<typeof setInterval> | null = null;
        const timeUntilMidnight = getMidnightTimestamp() - Date.now();
        const tomorrowUpdateTimeout = setTimeout(() => {
            updateDateAndLunar();
            dailyUpdateInterval = setInterval(updateDateAndLunar, 24 * 60 * 60 * 1000);
        }, timeUntilMidnight);

        return () => {
            unsubscribeClock();
            clearTimeout(tomorrowUpdateTimeout);
            if (dailyUpdateInterval) {
                clearInterval(dailyUpdateInterval);
            }
        };
    });

    async function loadImageForTimeOfDay() {
        if (morningImageType === "remote") {
            morningBgUrl = await getImage(morningBgUrl);
        }

        if (afternoonImageType === "remote") {
            afternoonBgUrl = await getImage(afternoonBgUrl);
        }

        if (nightImageType === "remote") {
            nightBgUrl = await getImage(nightBgUrl);
        }
    }
    const clockBackdrop = $derived(timeOfDay === "morning"
        ? (morningImageType === "remote" ? morningBgUrl : morningBgImage)
        : timeOfDay === "afternoon"
            ? (afternoonImageType === "remote" ? afternoonBgUrl : afternoonBgImage)
            : (nightImageType === "remote" ? nightBgUrl : nightBgImage));
</script>

<div
    class="content-display-classic"
    class:mobile
    class:morning={timeOfDay === "morning"}
    class:afternoon={timeOfDay === "afternoon"}
    class:night={timeOfDay === "night"}
    data-clock-backdrop={clockBackdrop ? "true" : undefined}
    style:--hp-clock-font-size={`${timedateFontSize}rem`}
    style:background-image={`url(${clockBackdrop})`}
>
    {#if mobile}
        <div class="mobile-time-info" style:--hp-clock-size={`${timedateFontSize}rem`}>
            <span class="mobile-clock">{clockText}</span>
            {#if civilDate}<span>{civilDate}</span>{/if}
            {#if traditionalDate}<span>{traditionalDate}</span>{/if}
        </div>
    {:else}
    <!-- 时间 -->
    <div class="time-line">
        <span
            class="time text-overlay"
            style="font-size: {timedateFontSize}rem;"
        >
            {clockText}
        </span>
    </div>

    <!-- 日期 -->
    {#if showDate}
        <div class="date-line">
            <span
                class="date text-overlay"
                style="font-size: {timedateFontSize / 2}rem;"
                >{currentDateStr}</span
            >
        </div>
    {/if}

    <!-- 星期 + 工作日状态 -->
    {#if showWeek}
        <div class="week-day-line">
            <span
                class="day-status text-overlay"
                style="font-size: {timedateFontSize / 2}rem;"
            >
                {localizedDate(currentTime, { weekday: "long" })}
            </span>
        </div>
    {/if}

    <!-- 农历 -->
    {#if showLunar}
        <div class="lunar-line">
            <span
                class="lunar text-overlay"
                style="font-size: {timedateFontSize / 2}rem;"
                >{lunarDayStr}</span
            >
        </div>
    {/if}

    <!-- 生肖 -->
    {#if showZodiac}
        <div class="zodiac-line">
            <span
                class="zodiac text-overlay"
                style="font-size: {timedateFontSize / 2}rem;"
                >{zodiac}{lunarZodiacIcon}</span
            >
        </div>
    {/if}

    <!-- 节气 -->
    {#if showSolarTerm}
        <div class="solar-term-line">
            <span
                class="text-overlay"
                style="font-size: {timedateFontSize / 2}rem;"
                >{solarTerm}</span
            >
        </div>
    {/if}
    {/if}
</div>

<style lang="scss">
    .content-display-classic {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        border-radius: 16px;
        padding: 0.5rem;
        box-sizing: border-box;
        text-align: center;
        word-wrap: break-word;
        word-break: break-all;
        white-space: normal;
        position: relative;
        max-width: 100%;
        max-height: 100%;

        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
        background-blend-mode: overlay;

        .text-overlay {
            background-color: color-mix(
                in srgb,
                var(--b3-theme-surface) 70%,
                transparent
            );
            padding: 0 0.5rem;
            border-radius: 8px;
            display: inline-block;
            margin: 0.3rem 0;
        }

        .time,
        .date,
        .day-status,
        .lunar,
        .zodiac,
        .solar-term-line span {
            transition: color 0.5s ease-in-out;
        }

        .time-line,
        .date-line,
        .week-day-line,
        .lunar-line,
        .zodiac-line,
        .solar-term-line {
            display: flex;
            align-items: center;
            opacity: 0.95;
            transition:
                transform 0.2s ease,
                opacity 0.3s ease;
            flex-wrap: wrap;
            justify-content: center;
            text-align: center;
            width: 100%;
            padding: 0 0.5rem;
            box-sizing: border-box;
        }

        @keyframes pulse {
            0% {
                opacity: 0.6;
            }
            50% {
                opacity: 1;
            }
            100% {
                opacity: 0.6;
            }
        }

        .time {
            font-weight: bold;
            letter-spacing: 1px;
            word-wrap: break-word;
            word-break: break-all;
            white-space: normal;
            max-width: 100%;
        }

        .date,
        .day-status,
        .lunar,
        .zodiac,
        .solar-term-line span {
            word-wrap: break-word;
            word-break: break-all;
            white-space: normal;
            max-width: 100%;
        }
    }
    .content-display-classic.mobile {
        padding: 6px;
        word-break: normal;
    }

    .mobile-time-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
        box-sizing: border-box;
        max-width: 100%;
        padding: 6px;
        border-radius: 8px;
        background: color-mix(in srgb, var(--b3-theme-background, Canvas) 94%, transparent);
        color: var(--b3-theme-on-background, CanvasText);
        font-size: clamp(11px, 6.6cqw, 14px);
        line-height: 1.35;
        overflow-wrap: anywhere;
    }

    .mobile-clock {
        font-size: clamp(18px, min(var(--hp-clock-size), 15cqw), 32px);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        line-height: 1.1;
        white-space: nowrap;
    }
</style>
