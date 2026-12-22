<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import { formatWeekdays } from "@/i18n/formatWeekdays";
  import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
  import { getCalendarDateMetadata } from "@/utils/calendar-metadata";
  import {
    buildCalendarRangeSegments,
    calendarEventColor,
    eventOccursOn,
    fitCalendarMonthWeek,
    type CalendarMonthRowMetrics,
    isCalendarDateMarker,
    isCalendarRangeEvent,
  } from "@/features/global-calendar/global-calendar-layout";
  import {
    formatCalendarDate,
    type GlobalCalendarEvent,
    type GlobalCalendarTaskColorMode,
  } from "@/features/global-calendar/global-calendar-types";
  const { t: workspaceMessage, date: formatDisplayDate } = useI18n();

  interface Props {
    year: number;
    month: number;
    events?: GlobalCalendarEvent[];
    selectedDate?: string;
    weekStartsOn?: 0 | 1;
    showAdjacentDays?: boolean;
    taskColorMode?: GlobalCalendarTaskColorMode;
    onSelectDate?: (date: string, trigger?: HTMLButtonElement) => void;
    onOpenEvent?: (event: GlobalCalendarEvent) => void;
  }

  let {
    year,
    month,
    events = [],
    selectedDate = "",
    weekStartsOn = 1,
    showAdjacentDays = true,
    taskColorMode = "gradient",
    onSelectDate,
    onOpenEvent,
  }: Props = $props();

  let weekMetrics = $state<Array<(CalendarMonthRowMetrics & { markerSpace: number }) | undefined>>([]);

  function observeWeek(layer: HTMLElement, weekIndex: number) {
    const laneProbe = layer.querySelector<HTMLElement>(".range-lane-probe");
    const overflowProbe = layer.querySelector<HTMLElement>(".range-overflow-probe");
    const week = layer.parentElement;
    if (!laneProbe || !overflowProbe || !week) return;
    let markers: HTMLElement[] = [];
    const measure = () => {
      const layerStyle = getComputedStyle(layer);
      const next = {
        height: parseFloat(layerStyle.height),
        laneHeight: parseFloat(getComputedStyle(laneProbe).height),
        laneGap: parseFloat(layerStyle.rowGap),
        overflowHeight: parseFloat(getComputedStyle(overflowProbe).height),
        markerSpace: Math.max(0, ...markers.map((marker) => marker.offsetHeight + parseFloat(getComputedStyle(marker).bottom) + 3)),
      };
      const prior = weekMetrics[weekIndex];
      if (!prior || next.height !== prior.height || next.laneHeight !== prior.laneHeight
        || next.laneGap !== prior.laneGap || next.overflowHeight !== prior.overflowHeight
        || next.markerSpace !== prior.markerSpace) {
        weekMetrics[weekIndex] = next;
      }
    };
    const observer = new ResizeObserver(measure);
    observer.observe(layer);
    observer.observe(laneProbe);
    observer.observe(overflowProbe);
    const observeMarkers = () => {
      const next = Array.from(week.querySelectorAll<HTMLElement>(".anniversary-marker, .diary-marker"));
      if (next.length === markers.length && next.every((marker, index) => marker === markers[index])) return;
      for (const marker of markers) observer.unobserve(marker);
      markers = next;
      for (const marker of markers) observer.observe(marker);
      measure();
    };
    const markerObserver = new MutationObserver((changes) => {
      if (changes.some(({ target }) => target === week || (target instanceof HTMLElement && target.classList.contains("day-cell")))) {
        observeMarkers();
      }
    });
    markerObserver.observe(week, { childList: true, subtree: true });
    observeMarkers();
    measure();
    return { destroy: () => { observer.disconnect(); markerObserver.disconnect(); } };
  }

  const weekdays = $derived(formatWeekdays(formatDisplayDate, weekStartsOn));
  const today = formatCalendarDate(new Date());
  const rangeEvents = $derived(events.filter(isCalendarRangeEvent));
  const weeks = $derived.by(() => {
    const first = new Date(year, month, 1);
    const offset = (first.getDay() - weekStartsOn + 7) % 7;
    const start = new Date(year, month, 1 - offset);
    return Array.from({ length: 6 }, (_, weekIndex) => {
      const cells = Array.from({ length: 7 }, (_, dayIndex) => {
        const date = new Date(start);
        date.setDate(start.getDate() + weekIndex * 7 + dayIndex);
        const key = formatCalendarDate(date);
        const metadata = getCalendarDateMetadata(date);
        const markers = events.filter((event) => event.date === key && isCalendarDateMarker(event));
        return {
          key,
          day: date.getDate(),
          current: date.getMonth() === month,
          weekend: date.getDay() === 0 || date.getDay() === 6,
          metadata,
          metaLabel: metadata.solarFestivalName
            || metadata.lunarFestivalName
            || metadata.solarTermName
            || metadata.lunarDayName,
          eventCount: events.filter((event) => eventOccursOn(event, key)).length,
          anniversary: markers.find((event) => event.source === "countdown"),
          diary: markers.find((event) => event.source === "diary"),
        };
      });
      return {
        cells,
        hasMarkers: cells.some((cell) => (cell.current || showAdjacentDays) && (cell.anniversary || cell.diary)),
        segments: buildCalendarRangeSegments(rangeEvents, cells.map((cell) => cell.key)),
      };
    });
  });

  function selectCell(event: KeyboardEvent | MouseEvent, date: string): void {
    if (event instanceof KeyboardEvent && (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " "))) return;
    if (event instanceof KeyboardEvent) event.preventDefault();
    onSelectDate?.(date);
  }

  function activateOverflowKey(event: KeyboardEvent & { currentTarget: HTMLButtonElement }, date: string): void {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type === "keyup") onSelectDate?.(date, event.currentTarget);
  }

  function segmentStyle(segment: ReturnType<typeof buildCalendarRangeSegments>[number]): string {
    const color = calendarEventColor(segment.event, taskColorMode);
    return `grid-column:${segment.startColumn}/span ${segment.span};grid-row:${segment.lane + 1};--event-color:${color}`;
  }
</script>

<div class="month-grid" role="grid" aria-label={workspaceMessage("workspaces.calendar.calendarFor", { value1: String(year), value2: String(month + 1) })}>
  <div class="weekday-row" role="row">
    {#each weekdays as weekday}<div class="weekday" role="columnheader">{weekday}</div>{/each}
  </div>
  {#each weeks as week, weekIndex}
    {@const metrics = weekMetrics[weekIndex]}
    {@const row = metrics ? fitCalendarMonthWeek(week.segments, week.cells.length, metrics) : undefined}
    <div class="week-row" class:with-markers={week.hasMarkers}
      style:--measured-month-lane={metrics ? `${metrics.laneHeight}px` : null}
      style:--measured-month-overflow={metrics ? `${metrics.overflowHeight}px` : null}
      style:--measured-month-markers={metrics ? `${metrics.markerSpace}px` : null}
      role="row">
      {#each week.cells as cell, column (cell.key)}
        <div
          class="day-cell"
          class:outside={!cell.current}
          class:weekend={cell.weekend}
          class:today={cell.key === today}
          class:selected={cell.key === selectedDate}
          class:anniversary={Boolean(cell.anniversary)}
          class:last={column === 6}
          role="gridcell"
          tabindex={cell.current || showAdjacentDays ? 0 : -1}
          aria-label={workspaceMessage("workspaces.calendar.entries2", { value1: String(cell.key), value2: String(cell.eventCount) })}
          onclick={(event) => selectCell(event, cell.key)}
          onkeydown={(event) => selectCell(event, cell.key)}
        >
          {#if cell.current || showAdjacentDays}
            <div class="date-line">
              <span class="day-number" class:anniversary-date={Boolean(cell.anniversary)}>{#if cell.anniversary}<SiyuanIcon name="iconHeart" size={30} />{/if}<span>{cell.day}</span></span>
              <span class="date-meta">{#if cell.metaLabel}<span class:special={Boolean(cell.metadata.solarFestivalName || cell.metadata.lunarFestivalName || cell.metadata.solarTermName)}>{cell.metaLabel}</span>{/if}</span>
            </div>
            {#if cell.anniversary}<button type="button" class="anniversary-marker" title={cell.anniversary.title} onclick={(event) => { event.stopPropagation(); onOpenEvent?.(cell.anniversary!); }}><SiyuanIcon name="iconHeart" size={11} /><span>{cell.anniversary.title}</span></button>{/if}
            {#if cell.diary}<button type="button" class="diary-marker" title={workspaceMessage("workspaces.calendar.open", { value1: String(cell.diary.title) })} aria-label={workspaceMessage("workspaces.calendar.open", { value1: String(cell.diary.title) })} onclick={(event) => { event.stopPropagation(); onOpenEvent?.(cell.diary!); }}><SiyuanIcon name="iconFile" size={12} /></button>{/if}
          {/if}
        </div>
      {/each}
      <div class="range-layer" use:observeWeek={weekIndex} aria-label={workspaceMessage("workspaces.calendar.weekEntries", { value1: String(weekIndex + 1) })}>
        <button class="range-event range-lane-probe" type="button" tabindex="-1" aria-hidden="true"></button>
        <button class="range-more range-overflow-probe" type="button" tabindex="-1" aria-hidden="true"></button>
        {#each row?.visibleSegments ?? [] as segment (`${segment.event.id}:${segment.startColumn}`)}
          <button
            type="button"
            class="range-event source-{segment.event.source}"
            class:continues-before={segment.continuesBefore}
            class:continues-after={segment.continuesAfter}
            style={segmentStyle(segment)}
            title={segment.event.subtitle ? `${segment.event.title} · ${segment.event.subtitle}` : segment.event.title}
            onclick={(event) => { event.stopPropagation(); onOpenEvent?.(segment.event); }}
          >
            <span>{segment.event.title}</span>
            {#if segment.span > 1 && segment.event.subtitle}<small>{segment.event.subtitle}</small>{/if}
          </button>
        {/each}
        {#if row?.hiddenCounts.some((count) => count > 0)}
          <div class="range-overflow-row">
            {#each week.cells as cell, column (cell.key)}
              {@const count = row.hiddenCounts[column]}
              {#if count > 0 && (cell.current || showAdjacentDays)}
                <button
                  type="button"
                  class="range-more"
                  style:grid-column={column + 1}
                  aria-label={workspaceMessage("workspaces.calendar.moreDayEntries", { value1: cell.key, value2: String(count) })}
                  onclick={(event) => { event.stopPropagation(); onSelectDate?.(cell.key, event.currentTarget); }}
                  onkeydown={(event) => activateOverflowKey(event, cell.key)}
                  onkeyup={(event) => activateOverflowKey(event, cell.key)}
                ><span>+{count}</span></button>
              {/if}
            {/each}
          </div>
        {/if}
      </div>
    </div>
  {/each}
</div>

<style>
  .month-grid {
    --month-week-min: 94px;
    --month-range-top: 38px;
    --month-range-bottom: 4px;
    --month-lane-height: max(21px, 1.25rem);
    --month-overflow-height: var(--month-lane-height);
    --month-lane-gap: 3px;
    display: grid; grid-template-rows: 34px repeat(6, minmax(min-content, 1fr)); width: 100%; height: 100%; min-width: 0; min-height: 630px; border: 1px solid var(--b3-border-color); border-radius: 16px; background: var(--b3-theme-surface); box-shadow: 0 10px 28px color-mix(in srgb, var(--b3-theme-on-background) 6%, transparent); overflow: hidden; }
  .weekday-row, .week-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); min-width: 0; }
  .weekday { display: flex; align-items: center; justify-content: center; color: var(--b3-theme-on-surface-light); background: color-mix(in srgb, var(--b3-theme-surface) 88%, var(--b3-theme-background)); border-bottom: 1px solid var(--b3-border-color); font-size: 12px; font-weight: 600; }
  .week-row {
    position: relative;
    min-height: max(var(--month-week-min), calc(var(--month-range-top) + var(--month-range-bottom) + max(var(--measured-month-lane, var(--month-lane-height)), var(--measured-month-overflow, var(--month-overflow-height)))));
  }
  .week-row.with-markers { --month-range-bottom: max(30px, 1.7rem, var(--measured-month-markers, 0px)); }
  .day-cell { position: relative; min-width: 0; min-height: 0; padding: 7px 8px; border-right: 1px solid var(--b3-border-color); border-bottom: 1px solid var(--b3-border-color); background: var(--b3-theme-surface); cursor: pointer; outline: none; overflow: hidden; transition: background-color 160ms ease, box-shadow 160ms ease; }
  .day-cell.last { border-right: 0; }
  .day-cell:hover { background: color-mix(in srgb, var(--b3-theme-primary) 4%, var(--b3-theme-surface)); }
  .day-cell:focus-visible { position: relative; z-index: 3; box-shadow: inset 0 0 0 2px var(--b3-theme-primary); }
  .day-cell.selected { background: color-mix(in srgb, var(--b3-theme-primary) 5%, var(--b3-theme-surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--b3-theme-primary) 46%, transparent); }
  .day-cell.anniversary { background-color: var(--b3-theme-surface); background-image: repeating-linear-gradient(135deg, transparent 0 11px, color-mix(in srgb, var(--b3-theme-warning, #c98518) 13%, transparent) 11px 12px); }
  .day-cell.anniversary .day-number { color: color-mix(in srgb, var(--b3-theme-warning, #c98518) 82%, var(--b3-theme-on-background)); }
  .day-cell.outside { background: color-mix(in srgb, var(--b3-theme-background) 68%, var(--b3-theme-surface)); }
  .day-cell.outside .date-line { opacity: .48; }
  .date-line { display: flex; min-width: 0; align-items: center; justify-content: space-between; gap: 5px; }
  .date-meta { min-width: 0; display: flex; align-items: center; justify-content: flex-end; gap: 4px; overflow: hidden; color: var(--b3-theme-on-surface-light); font-size: 10px; white-space: nowrap; }
  .date-meta > span { overflow: hidden; text-overflow: ellipsis; }
  .date-meta > span.special { color: var(--b3-theme-primary); font-weight: 600; }
  .day-number { position: relative; display: inline-grid; width: 25px; height: 25px; flex: 0 0 25px; place-items: center; border-radius: 999px; font-size: 13px; font-weight: 650; }
  .day-number > span { position: relative; z-index: 1; }
  .anniversary-date :global(svg) { position: absolute; color: color-mix(in srgb, var(--b3-theme-warning, #c98518) 44%, transparent); }
  .weekend .day-number { color: var(--b3-theme-primary); }
  .today .day-number { color: var(--b3-theme-on-primary); background: var(--b3-theme-primary); }
  .anniversary-marker { position: absolute; z-index: 3; bottom: 6px; left: 7px; width: max-content; max-width: calc(100% - 42px); display: flex; min-width: 0; align-items: center; gap: 4px; padding: 2px 4px; border: 0; border-radius: 999px; color: color-mix(in srgb, var(--b3-theme-warning, #c98518) 92%, var(--b3-theme-on-background)); background: transparent; font: inherit; font-size: 9px; font-weight: 650; text-align: left; cursor: pointer; }
  .anniversary-marker span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .diary-marker { position: absolute; z-index: 4; right: 7px; bottom: 6px; display: inline-grid; width: 22px; height: 22px; padding: 0; place-items: center; border: 0; border-radius: 7px; color: color-mix(in srgb, var(--b3-theme-success, #2e9d62) 88%, var(--b3-theme-on-background)); background: color-mix(in srgb, var(--b3-theme-success, #2e9d62) 16%, var(--b3-theme-surface)); box-shadow: 0 2px 7px color-mix(in srgb, var(--b3-theme-success, #2e9d62) 14%, transparent); cursor: pointer; }
  .range-layer {
    position: absolute; z-index: 2; inset: var(--month-range-top) 0 var(--month-range-bottom);
    display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); grid-auto-rows: var(--measured-month-lane, var(--month-lane-height));
    row-gap: var(--month-lane-gap); pointer-events: none;
  }
  .range-lane-probe, .range-overflow-probe { position: absolute; width: 1px; visibility: hidden; }
  .range-event.range-lane-probe { height: var(--month-lane-height); pointer-events: none; }
  .range-more.range-overflow-probe { height: var(--month-overflow-height); pointer-events: none; }
  .range-overflow-row {
    position: absolute; inset: auto 0 0; height: var(--measured-month-overflow, var(--month-overflow-height));
    display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); pointer-events: none;
  }
  .range-more {
    display: grid; box-sizing: border-box; min-width: 0; min-height: 0; place-items: center; padding: 0; border: 0; border-radius: 6px;
    background: transparent; color: var(--b3-theme-on-background); font: inherit; font-size: 10px;
    font-weight: 650; cursor: pointer; pointer-events: auto;
  }
  .range-more span {
    display: block; max-width: 100%; padding: 2px 5px; box-sizing: border-box;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: 6px;
    background: color-mix(in srgb, var(--b3-theme-primary) 12%, var(--b3-theme-surface));
  }
  .range-more:focus-visible {
    outline: none; box-shadow: inset 0 0 0 2px var(--b3-theme-primary);
  }
  @media (pointer: coarse) {
    .month-grid { --month-overflow-height: max(44px, var(--month-lane-height)); }
  }
  .range-event { position: relative; display: flex; align-items: center; gap: 4px; box-sizing: border-box; min-width: 0; height: 100%; margin-inline: 3px; padding: 2px 7px; border: 0; border-radius: 6px; color: color-mix(in srgb, var(--event-color) 88%, var(--b3-theme-on-background)); background: color-mix(in srgb, var(--event-color) 18%, var(--b3-theme-surface)); box-shadow: 0 1px 2px color-mix(in srgb, var(--event-color) 18%, transparent); font: inherit; font-size: 10px; text-align: left; cursor: pointer; pointer-events: auto; overflow: hidden; transition: filter 160ms ease, box-shadow 160ms ease; }
  .range-event:hover { filter: saturate(1.15); box-shadow: 0 3px 8px color-mix(in srgb, var(--event-color) 24%, transparent); }
  .range-event.continues-before { margin-left: 0; border-top-left-radius: 0; border-bottom-left-radius: 0; }
  .range-event.continues-after { margin-right: 0; border-top-right-radius: 0; border-bottom-right-radius: 0; }
  .range-event span { flex: 1 1 auto; min-width: 0; overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
  .range-event small { flex: 0 1 35%; min-width: 0; max-width: 6em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: inherit; opacity: .72; font-size: 9px; }
  @media (max-width: 880px) {
    .month-grid { --month-week-min: 82px; --month-range-top: 33px; --month-lane-height: max(20px, 1.25rem); grid-template-rows: 30px repeat(6, minmax(min-content, 1fr)); min-height: 550px; }
    .day-cell { padding: 5px; }
    .date-meta > span { display: none; }
    .range-event { padding-inline: 5px; }
    .range-event small { display: none; }
  }
  @media (max-width: 560px) {
    .month-grid { --month-week-min: 72px; --month-range-top: 30px; grid-template-rows: 28px repeat(6, minmax(min-content, 1fr)); min-height: 490px; }
    .weekday { font-size: 10px; }
    .day-number { width: 22px; height: 22px; flex-basis: 22px; font-size: 12px; }
    .range-event { font-size: 9px; }
    .anniversary-marker { right: 29px; bottom: 4px; left: 4px; }
    .diary-marker { right: 4px; bottom: 4px; }
  }
</style>
