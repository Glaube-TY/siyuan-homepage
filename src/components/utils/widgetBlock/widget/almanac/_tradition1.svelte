<script lang="ts">
    import { calendarLabel } from "./calendarLabels";
    import { useI18n } from "@/i18n/svelteI18n";
    import {
        getSolarDay,
        getLunarDay,
        getLunarSeason,
        getSolarTerm,
        getZodiac,
        getPhase,
        getSixtyCycle,
        getPengZu,
        getFetusMonth,
        getTaboo,
        getGod,
    } from "@/components/tools/calendarCalculation";
    const { t: widgetMessage, date: localizedDate, language } = useI18n();
    const today = new Date();
    const gregorianDate = localizedDate(today, { year: "numeric", month: "short", day: "numeric" });
    const weekday = localizedDate(today, { weekday: "short" });


    let { mobile = false }: { mobile?: boolean } = $props();

    const solarDay = getSolarDay();
    const lunarDay = getLunarDay();
    const lunarSeason = getLunarSeason();
    const solarTerm = getSolarTerm();
    const zodiac = getZodiac();
    const phase = getPhase();
    const sixtyCycle = getSixtyCycle();
    const pengZu = getPengZu();
    const fetusMonth = getFetusMonth();
    const taboo = getTaboo();
    const god = getGod();
</script>

{#if mobile}
    <section class="mobile-paper" aria-label={widgetMessage("widget.media.traditionalAlmanac")}>
        <header>
            <p>{gregorianDate} · {weekday}</p>
            <strong>{solarDay.dayNum}</strong>
            <p>{language === "zh-CN" ? lunarDay.lunarDateStr : widgetMessage("widget.media.lunarDateValue", { month: Number(lunarDay.lunarMonth), day: Number(lunarDay.lunarDay) })}</p>
            <p>{sixtyCycle.sixtyCycleYearStr} {sixtyCycle.sixtyCycleMonthStr} {sixtyCycle.sixtyCycleDayStr}</p>
            <p>{calendarLabel(zodiac.zodiac, widgetMessage)} · {calendarLabel(solarTerm.termStr, widgetMessage)} · {calendarLabel(lunarSeason.lunarSeasonStr, widgetMessage)} · {calendarLabel(phase.lunarPhaseStr, widgetMessage)}</p>
        </header>
        <div class="day-advice">
            <section>
                <h3 class="suitable">{widgetMessage("widget.media.favored")}</h3>
                <p>{taboo.taboosDayStr}</p>
            </section>
            <section>
                <h3 class="unsuitable">{widgetMessage("widget.media.avoid")}</h3>
                <p>{taboo.taboosDay2Str}</p>
            </section>
        </div>
        <dl>
            <dt>{widgetMessage("widget.media.pengzuTaboos")}</dt><dd>{pengZu.pengZuDayStr}</dd>
            <dt>{widgetMessage("widget.media.auspiciousDeities")}</dt><dd>{god.goodGodsStr}</dd>
            <dt>{widgetMessage("widget.media.monthlyFetalDeity")}</dt><dd>{fetusMonth.fetusMonthStr}</dd>
        </dl>
    </section>
{:else}
<div class="content-display-tradition1">
    <svg viewBox="0 0 100 150">
        <rect x="0" y="0" width="100" height="150" fill="#E7D9C0" />

        <text
            x="50"
            y="8"
            font-size="6"
            font-weight="bold"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            {gregorianDate} · {weekday}
        </text>

        <line
            x1="5"
            y1="12"
            x2="95"
            y2="12"
            stroke="#7D4141"
            stroke-width="0.5"
        />

        <text
            x="50"
            y="55"
            font-size="40"
            font-weight="bold"
            fill="#7D4141"
            text-anchor="middle"
        >
            {solarDay.dayNum}
        </text>

        <text
            x="50"
            y="65"
            font-size="8"
            font-weight="bold"
            fill="#7D4141"
            text-anchor="middle"
        >
            {language === "zh-CN" ? lunarDay.lunarDateStr : widgetMessage("widget.media.lunarDateValue", { month: Number(lunarDay.lunarMonth), day: Number(lunarDay.lunarDay) })}
        </text>

        <text
            x="50"
            y="73"
            font-size="6"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            <tspan>{sixtyCycle.sixtyCycleYearStr}</tspan>
            <tspan dx="1">{sixtyCycle.sixtyCycleMonthStr}</tspan>
            <tspan dx="1">{sixtyCycle.sixtyCycleDayStr}</tspan>
        </text>

        <text
            x="50"
            y="81"
            font-size="6"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            <tspan>{calendarLabel(zodiac.zodiac, widgetMessage)}</tspan>
            <tspan dx="1">{calendarLabel(solarTerm.termStr, widgetMessage)}</tspan>
            <tspan dx="1">{calendarLabel(lunarSeason.lunarSeasonStr, widgetMessage)}</tspan>
        </text>

        <text
            x="50"
            y="89"
            font-size="6"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            {calendarLabel(phase.lunarPhaseStr, widgetMessage)}
        </text>

        <circle cx="25" cy="103" r="4" fill="#25A84E" />
        <text
            x="25"
            y="103.5"
            font-size="4"
            fill="white"
            text-anchor="middle"
            dominant-baseline="middle"
        >
            {widgetMessage("widget.media.traditionalFavored")}
        </text>

        <foreignObject x="5" y="110" width="40" height="30">
            <div
                style="font-size: 3.5px; color: #7D4141; text-align: center; line-height: 1.2; word-wrap: break-word; overflow-wrap: break-word; font-family: 宋体;"
            >
                {taboo.taboosDayStr}
            </div>
        </foreignObject>

        <line
            x1="50"
            y1="103"
            x2="50"
            y2="123"
            stroke="#7D4141"
            stroke-width="0.1"
        />

        <circle cx="75" cy="103" r="4" fill="#E84E4C" />
        <text
            x="75"
            y="103.5"
            font-size="4"
            fill="white"
            text-anchor="middle"
            dominant-baseline="middle"
        >
            {widgetMessage("widget.media.traditionalAvoid")}
        </text>

        <foreignObject x="55" y="110" width="40" height="30">
            <div
                style="font-size: 3.5px; color: #7D4141; text-align: center; line-height: 1.2; word-wrap: break-word; overflow-wrap: break-word; font-family: 宋体;"
            >
                {taboo.taboosDay2Str}
            </div>
        </foreignObject>

        <line
            x1="5"
            y1="125"
            x2="95"
            y2="125"
            stroke="#7D4141"
            stroke-width="0.1"
            text-anchor="middle"
        />

        <text
            x="20"
            y="130"
            font-size="4"
            font-weight="bold"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            {widgetMessage("widget.media.pengzuTaboos")}
        </text>
        <text
            x="20"
            y="137"
            font-size="3.5"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            {pengZu.pengZuDayStr.split(" ").slice(0, 1)}
        </text>
        <text
            x="20"
            y="142"
            font-size="3.5"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            {pengZu.pengZuDayStr.split(" ").slice(-1)}
        </text>

        <text
            x="55"
            y="130"
            font-size="4"
            font-weight="bold"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            {widgetMessage("widget.media.auspiciousDeities")}
        </text>
        <foreignObject x="35" y="132" width="40" height="30">
            <div
                style="font-size: 3.5px; color: #7D4141; text-align: center; line-height: 1.2; word-wrap: break-word; overflow-wrap: break-word; font-family: 宋体;"
            >
                {god.goodGodsStr}
            </div>
        </foreignObject>

        <text
            x="85"
            y="130"
            font-size="4"
            font-weight="bold"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            {widgetMessage("widget.media.monthlyFetalDeity")}
        </text>
        <text
            x="85"
            y="140"
            font-size="3.5"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            {fetusMonth.fetusMonthStr}
        </text>
    </svg>
</div>
{/if}

<style lang="scss">
    .content-display-tradition1 {
        width: 100%;
        height: 100%;
    }
    .mobile-paper {
        --hp-almanac-ink: var(--b3-theme-on-background, CanvasText);
        box-sizing: border-box;
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        padding: 12px;
        overflow: hidden auto;
        overscroll-behavior-y: contain;
        touch-action: pan-y;
        -webkit-overflow-scrolling: touch;
        color: var(--hp-almanac-ink);
        background: color-mix(in srgb, var(--b3-theme-background, Canvas) 84%, #c99c6e);
        overflow-wrap: anywhere;
        font-size: 12px;
        line-height: 1.45;

        header {
            text-align: center;

            strong {
                display: block;
                margin-block: 4px;
                font-family: Georgia, serif;
                font-size: 34px;
                line-height: 1;
            }
        }

        h3,
        p,
        dl,
        dd {
            margin: 0;
        }

        .day-advice {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
            margin-block: 8px;
            padding-block: 8px;
            border-block: 1px solid color-mix(in srgb, var(--hp-almanac-ink) 26%, transparent);
        }

        .suitable {
            color: color-mix(in srgb, var(--hp-almanac-ink) 70%, var(--b3-theme-success, #286d45));
        }

        .unsuitable {
            color: color-mix(in srgb, var(--hp-almanac-ink) 70%, var(--b3-theme-error, #a83939));
        }

        dt {
            margin-top: 4px;
            font-weight: 650;
        }
    }
</style>
