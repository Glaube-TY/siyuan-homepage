<script lang="ts">
    import { calendarLabel } from "./calendarLabels";
    import { getConstellationDisplayName } from "../constellation/constellationShared";
    import { useI18n } from "@/i18n/svelteI18n";
    import {
        getSolarDay,
        getLunarDay,
        getLunarSeason,
        getSolarTerm,
        getZodiac,
        getPhase,
        getConstellation,
        getSixtyCycle,
        getJulianDay,
        getThreePhenology,
        getDogDay,
        getThreePillars,
        getSixStar,
        getMinorRen,
        getSevenStar,
        getEightChar,
        getNineStar,
        getDipper,
        getNineDay,
        getDuty,
        getPhenologyDay,
        getHideHeavenStemDay,
        getPengZu,
        getTwenty,
        getSixty,
        getTen,
        getPlumRainDay,
        getFetusMonth,
        getFetusDay,
        getKitchenGodSteed,
        getTaboo,
        getGod,
    } from "@/components/tools/calendarCalculation";
    const { t: widgetMessage, date: localizedDate, language } = useI18n();
    const today = new Date();
    const gregorianDate = localizedDate(today, { year: "numeric", month: "short", day: "numeric" });
    const weekday = localizedDate(today, { weekday: "short" });


    let { mobile = false, classicDesktop = false }: { mobile?: boolean; classicDesktop?: boolean } = $props();

    const solarDay = getSolarDay();
    const lunarDay = getLunarDay();
    const lunarSeason = getLunarSeason();
    const solarTerm = getSolarTerm();
    const zodiac = getZodiac();
    const phase = getPhase();
    const constellation = getConstellation();
    const sixtyCycle = getSixtyCycle();
    const julianDay = getJulianDay();
    const threePhenology = getThreePhenology();
    const dogDay = getDogDay();
    const threePillars = getThreePillars();
    const sixStar = getSixStar();
    const sixteenStar = getMinorRen();
    const sevenStar = getSevenStar();
    const eightChar = getEightChar();
    const nineStar = getNineStar();
    const dipper = getDipper();
    const nineDay = getNineDay();
    const duty = getDuty();
    const phenologyDay = getPhenologyDay();
    const hideHeavenStemDay = getHideHeavenStemDay();
    const pengZu = getPengZu();
    const twenty = getTwenty();
    const sixty = getSixty();
    const ten = getTen();
    const plumRainDay = getPlumRainDay();
    const fetusMonth = getFetusMonth();
    const fetusDay = getFetusDay();
    const kitchenGodSteed = getKitchenGodSteed();
    const taboo = getTaboo();
    const god = getGod();
</script>

{#snippet calendarDetails()}
    <table>
        <tbody>
            <tr>
            <td colspan="2">{widgetMessage("widget.media.gregorianDate")}</td>
            <td colspan="2"
                >{gregorianDate}</td
            >
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.lunarDate")}</td>
            <td colspan="2">{language === "zh-CN" ? lunarDay.lunarDateStr : widgetMessage("widget.media.lunarDateValue", { month: Number(lunarDay.lunarMonth), day: Number(lunarDay.lunarDay) })}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.sexagenaryDate")}</td>
            <td colspan="2">
                {sixtyCycle.sixtyCycleYearStr}
                {sixtyCycle.sixtyCycleMonthStr}
                {sixtyCycle.sixtyCycleDayStr}
                {sixtyCycle.sixtyCycleTimeStr}
            </td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.solarTerm")}</td>
            <td>{calendarLabel(solarTerm.termStr, widgetMessage)}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.lunarSeason")}</td>
            <td>{calendarLabel(lunarSeason.lunarSeasonStr, widgetMessage)}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.zodiacAnimal")}</td>
            <td>{calendarLabel(zodiac.zodiac, widgetMessage)}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.zodiacSign")}</td>
            <td>{language === "zh-CN" ? constellation.constellationStr : getConstellationDisplayName(constellation.constellationStr, widgetMessage)}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.moonPhase")}</td>
            <td>{calendarLabel(phase.lunarPhaseStr, widgetMessage)}</td></tr
        >
        <tr>
            <td colspan="2">{widgetMessage("widget.media.sanfuPeriod")}</td>
            <td>{dogDay.dogDayStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.plumRains")}</td>
            <td>{plumRainDay.plumRainDayStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.winterNines")}</td>
            <td>{nineDay.nineDayStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.julianDay")}</td>
            <td>{julianDay.julianDayStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.seasonalPentads")}</td>
            <td>{threePhenology.threePhenologyStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.threePillars")}</td>
            <td>{threePillars.threePillarsStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.rokuyo")}</td>
            <td>{sixStar.sixStarStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.sevenLuminaries")}</td>
            <td>{sevenStar.sevenStarStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.xiaoLiuRen")}</td>
            <td>{sixteenStar.sixteenStarStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.fourPillars")}</td>
            <td>{eightChar.eightCharStr}</td>
        </tr>
        <tr>
            <td rowspan="4">{widgetMessage("widget.media.nineStars")}</td>
            <td style={mobile ? undefined : "color: black;"}>{widgetMessage("widget.media.year")}</td>
            <td>{nineStar.nineStarYearStr} </td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.month")}</td>
            <td> {nineStar.nineStarMonthStr}</td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.day")}</td>
            <td> {nineStar.nineStarDayStr}</td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.hour")}</td>
            <td> {nineStar.nineStarHourStr}</td>
        </tr>
        <tr>
            <td rowspan="4">{widgetMessage("widget.media.bigDipperSNineStars")}</td>
            <td style={mobile ? undefined : "color: black;"}>{widgetMessage("widget.media.year")}</td>
            <td>{dipper.dipperYearStr}</td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.month")}</td>
            <td> {dipper.dipperMonthStr}</td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.day")}</td>
            <td> {dipper.dipperDayStr}</td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.hour")}</td>
            <td> {dipper.dipperHourStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.monthlyFetalDeity")}</td>
            <td>{fetusMonth.fetusMonthStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.dailyFetalDeity")}</td>
            <td colspan="2">{fetusDay.fetusDayStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.twelveDayOfficers")}</td>
            <td>{duty.dutyStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.numberSeasonalPentads")}</td>
            <td>{phenologyDay.phenologyDayStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.governingHiddenStems")}</td>
            <td>{hideHeavenStemDay.hideHeavenStemDayStr}</td>
        </tr>
        <tr>
            <td rowspan="2">{widgetMessage("widget.media.pengzuTaboos")}</td>
            <td style={mobile ? undefined : "color: black;"}>{widgetMessage("widget.media.dailyTaboos")}</td>
            <td>{pengZu.pengZuDayStr}</td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.hourlyTaboos")}</td>
            <td>{pengZu.pengZuTimeStr}</td>
        </tr>
        <tr>
            <td rowspan="14" colspan="2">{widgetMessage("widget.media.kitchenDeity")}</td>
            <td>{kitchenGodSteed.mouse}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.grass}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.cattle}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.flower}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.dragon}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.horse}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.chicken}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.silkworm}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.pig}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.field}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.cake}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.gold}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.peopleCakes}</td>
        </tr>
        <tr>
            <td>{kitchenGodSteed.peopleHoes}</td>
        </tr>
        <tr>
            <td rowspan="4">{widgetMessage("widget.media.activities")}</td>
            <td style={mobile ? undefined : "color: black;"}>{widgetMessage("widget.media.favoredToday")}</td>
            <td colspan="2">{taboo.taboosDayStr}</td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.avoidToday")}</td>
            <td colspan="2">{taboo.taboosDay2Str}</td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.favoredThisHour")}</td>
            <td colspan="2">{taboo.taboosHourStr}</td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.avoidThisHour")}</td>
            <td colspan="2">{taboo.taboosHour2Str}</td>
        </tr>
        <tr>
            <td rowspan="2">{widgetMessage("widget.media.auspiciousSigns")}</td>
            <td style={mobile ? undefined : "color: black;"}>{widgetMessage("widget.media.auspiciousDeities")}</td>
            <td colspan="2">{god.goodGodsStr}</td>
        </tr>
        <tr>
            <td>{widgetMessage("widget.media.inauspiciousDeities")}</td>
            <td colspan="2">{god.badGodsStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.era")}</td>
            <td>{twenty.twentyStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.cycle")}</td>
            <td>{sixty.sixtyStr}</td>
        </tr>
        <tr>
            <td colspan="2">{widgetMessage("widget.media.tenDayPeriod")}</td>
            <td>{ten.tenStr}</td>
            </tr>
        </tbody>
    </table>
{/snippet}

<div
    class="content-display-classic"
    class:mobile
    {...{ role: mobile || classicDesktop ? "region" : undefined, "aria-label": mobile || classicDesktop ? "经典黄历" : undefined, tabindex: classicDesktop ? 0 : undefined }}
>
    {#if classicDesktop}
        <div class="almanac-overview">
            <header><h3>{widgetMessage("widget.almanac.title")}</h3><span>{weekday}</span></header>
            <div class="almanac-date">{localizedDate(today, { month: "short", day: "numeric" })} <small>{solarDay.yearNum}</small></div>
            <p class="almanac-lunar">{language === "zh-CN" ? lunarDay.lunarDateStr : widgetMessage("widget.media.lunarDateValue", { month: Number(lunarDay.lunarMonth), day: Number(lunarDay.lunarDay) })}</p>
            <p class="almanac-season">{sixtyCycle.sixtyCycleYearStr} · {sixtyCycle.sixtyCycleDayStr}{solarTerm.termStr ? " · " + calendarLabel(solarTerm.termStr, widgetMessage) : ""}</p>
            <div class="almanac-advice">
                <p><strong class="almanac-suitable">{widgetMessage("widget.media.favored")}</strong><span title={taboo.taboosDayStr}>{taboo.taboosDayStr}</span></p>
                <p><strong class="almanac-unsuitable">{widgetMessage("widget.media.avoid")}</strong><span title={taboo.taboosDay2Str}>{taboo.taboosDay2Str}</span></p>
            </div>
            <details><summary>{widgetMessage("widget.media.almanacDetails")}</summary>{@render calendarDetails()}</details>
        </div>
    {:else}
        {@render calendarDetails()}
    {/if}
</div>

<style lang="scss">
    .content-display-classic {
        width: calc(100% - 1rem);
        height: 100%;
        padding: 1rem;
        overflow: auto;

        table {
            width: 100%;
            border-collapse: collapse;
        }

        td {
            font-weight: 600;
            border: 1.5px solid #000;
            padding: 0.5rem;
            text-align: center;
        }

        td:nth-child(2),
        td:nth-child(3) {
            color: var(--b3-theme-primary);
        }
    }
    .content-display-classic.mobile {
        box-sizing: border-box;
        width: 100%;
        min-width: 0;
        min-height: 0;
        padding: 6px;
        overflow: hidden auto;
        overscroll-behavior-y: contain;
        touch-action: pan-y;
        -webkit-overflow-scrolling: touch;

        table {
            table-layout: fixed;
        }

        td {
            padding: 4px;
            border: 1px solid color-mix(in srgb, var(--b3-theme-on-background, CanvasText) 32%, var(--b3-theme-surface, Canvas));
            color: var(--b3-theme-on-background, CanvasText);
            overflow-wrap: anywhere;
        }
    }
</style>
