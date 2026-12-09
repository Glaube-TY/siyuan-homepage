<script lang="ts">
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
    <section class="mobile-paper" aria-label="传统黄历">
        <header>
            <p>{solarDay.yearNum}年{solarDay.monthNum}月{solarDay.dayNum}日 星期{solarDay.weekCN}</p>
            <strong>{solarDay.dayNum}</strong>
            <p>{lunarDay.lunarMonthStr}月 {lunarDay.lunarDayStr}</p>
            <p>{sixtyCycle.sixtyCycleYearStr} {sixtyCycle.sixtyCycleMonthStr} {sixtyCycle.sixtyCycleDayStr}</p>
            <p>{zodiac.zodiac} · {solarTerm.termStr} · {lunarSeason.lunarSeasonStr} · {phase.lunarPhaseStr}</p>
        </header>
        <div class="day-advice">
            <section>
                <h3 class="suitable">宜</h3>
                <p>{taboo.taboosDayStr}</p>
            </section>
            <section>
                <h3 class="unsuitable">忌</h3>
                <p>{taboo.taboosDay2Str}</p>
            </section>
        </div>
        <dl>
            <dt>彭祖百忌</dt><dd>{pengZu.pengZuDayStr}</dd>
            <dt>吉神宜趋</dt><dd>{god.goodGodsStr}</dd>
            <dt>逐月胎神</dt><dd>{fetusMonth.fetusMonthStr}</dd>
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
            {solarDay.yearNum}年{solarDay.monthNum}月{solarDay.dayNum}日 星期{solarDay.weekCN}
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
            {lunarDay.lunarMonthStr}月 {lunarDay.lunarDayStr}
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
            <tspan>{zodiac.zodiac}</tspan>
            <tspan dx="1">{solarTerm.termStr}</tspan>
            <tspan dx="1">{lunarSeason.lunarSeasonStr}</tspan>
        </text>

        <text
            x="50"
            y="89"
            font-size="6"
            font-family="宋体"
            fill="#7D4141"
            text-anchor="middle"
        >
            {phase.lunarPhaseStr}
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
            宜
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
            忌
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
            彭祖百忌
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
            吉神宜趋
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
            逐月胎神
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
