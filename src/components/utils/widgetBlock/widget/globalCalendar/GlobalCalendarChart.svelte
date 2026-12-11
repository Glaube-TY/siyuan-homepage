<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import { formatWeekdays } from "@/i18n/formatWeekdays";
  import * as echarts from "@/utils/charts/echarts";
  import type { GlobalCalendarEvent } from "@/features/global-calendar/global-calendar-types";
  const { t: workspaceMessage, date: formatDisplayDate } = useI18n();

  interface Props {
    year: number;
    month: number;
    events?: GlobalCalendarEvent[];
    selectedDate?: string;
    weekStartsOn?: 0 | 1;
    showAdjacentDays?: boolean;
    showEventCount?: boolean;
    compact?: boolean;
    showHoverTooltip?: boolean;
    classicDesktop?: boolean;
    onSelectDate?: (date: string) => void;
  }

  let {
    year,
    month,
    events = [],
    selectedDate = "",
    weekStartsOn = 1,
    showAdjacentDays = true,
    showEventCount = true,
    compact = false,
    showHoverTooltip = true,
    classicDesktop = false,
    onSelectDate,
  }: Props = $props();

  let container: HTMLDivElement;
  let chart: echarts.ECharts | null = null;
  let drawFrame: number | null = null;
  let keyboardDate = $state("");
  let calendarGrid = $state<HTMLDivElement>();
  const weekdays = $derived(formatWeekdays(formatDisplayDate, weekStartsOn));
  const calendarDays = $derived(monthGrid());
  const today = formatDate(new Date());
  const tabDate = $derived((!keyboardDate || !calendarDays.some((day) => (day.current || showAdjacentDays) && day.date === keyboardDate))
    ? calendarDays.find((day) => day.current && day.date === selectedDate)?.date ?? calendarDays.find((day) => day.current)?.date
    : keyboardDate);
  const eventsByDate = $derived.by(() => {
    const grouped = new Map<string, GlobalCalendarEvent[]>();
    for (const event of events) {
      const dayEvents = grouped.get(event.date);
      if (dayEvents) dayEvents.push(event);
      else grouped.set(event.date, [event]);
    }
    return grouped;
  });

  $effect(() => {
    month;
    year;
    selectedDate;
    keyboardDate = "";
  });

  function moveDay(event: KeyboardEvent, index: number): void {
    const rowStart = Math.floor(index / 7) * 7;
    const moves: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - 7, ArrowDown: index + 7, Home: rowStart, End: rowStart + 6 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const first = showAdjacentDays ? 0 : calendarDays.findIndex((day) => day.current);
    const last = showAdjacentDays ? calendarDays.length - 1 : first + new Date(year, month + 1, 0).getDate() - 1;
    const next = calendarDays[Math.max(first, Math.min(last, moves[event.key]))];
    keyboardDate = next.date;
    calendarGrid?.querySelector<HTMLButtonElement>(`[data-date="${next.date}"]`)?.focus();
  }

  $effect(() => {
    year;
    month;
    events;
    selectedDate;
    weekStartsOn;
    showAdjacentDays;
    showEventCount;
    compact;
    showHoverTooltip;
    scheduleDraw();
  });

  function formatDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function monthGrid(): Array<{ date: string; current: boolean }> {
    const first = new Date(year, month, 1);
    const offset = (first.getDay() - weekStartsOn + 7) % 7;
    const start = new Date(year, month, 1 - offset);
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return { date: formatDate(date), current: date.getMonth() === month };
    });
  }

  function themeColors() {
    const style = getComputedStyle(container || document.documentElement);
    const root = getComputedStyle(document.documentElement);
    const read = (name: string, fallback: string) => style.getPropertyValue(name).trim()
      || root.getPropertyValue(name).trim()
      || fallback;
    return {
      text: read("--b3-theme-on-background", "#202124"),
      muted: read("--b3-theme-on-surface-light", "#6b7280"),
      surface: read("--b3-theme-surface", "#ffffff"),
      primary: read("--b3-theme-primary", "#4f6bed"),
      border: read("--b3-border-color", "#d9d9d9"),
    };
  }

  function scheduleDraw(): void {
    if (!chart) return;
    if (drawFrame != null) cancelAnimationFrame(drawFrame);
    drawFrame = requestAnimationFrame(draw);
  }

  function draw(): void {
    drawFrame = null;
    if (!chart || !container) return;
    const colors = themeColors();
    const days = monthGrid();
    const counts = new Map<string, number>();
    for (const event of events) counts.set(event.date, (counts.get(event.date) || 0) + 1);
    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 170);
    const left = compact ? 4 : 12;
    const top = compact ? 20 : 28;
    const cellWidth = (width - left * 2) / 7;
    const cellHeight = (height - top - 4) / 6;
    const today = formatDate(new Date());

    chart.resize();
    chart.setOption({
      animation: false,
      tooltip: {
        show: showHoverTooltip,
        trigger: "item",
        confine: true,
        renderMode: "richText",
        borderColor: colors.border,
        backgroundColor: colors.surface,
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params: any) => {
          const date = String(params.value?.[2] || "");
          const dayEvents = events.filter((event) => event.date === date);
          if (!dayEvents.length) return date;
          return `${date}\n${dayEvents.slice(0, 6).map((event) => event.title).join("\n")}`;
        },
      },
      graphic: weekdays.map((label, index) => ({
        type: "text",
        left: left + cellWidth * (index + 0.5),
        top: 2,
        style: {
          text: label,
          fill: colors.muted,
          font: `${compact ? 10 : 11}px sans-serif`,
          textAlign: "center",
        },
      })),
      series: [{
        type: "custom",
        coordinateSystem: "none",
        data: days.map((day, index) => [index, counts.get(day.date) || 0, day.date, day.current ? 1 : 0]),
        renderItem: (_params: any, api: any) => {
          const index = Number(api.value(0));
          const count = Number(api.value(1));
          const date = String(api.value(2));
          const current = Number(api.value(3)) === 1;
          const x = left + (index % 7) * cellWidth;
          const y = top + Math.floor(index / 7) * cellHeight;
          const selected = date === selectedDate;
          const isToday = date === today;
          const visible = current || showAdjacentDays;
          const dayNumber = String(Number(date.slice(-2)));
          const dotSize = Math.max(3, Math.min(6, cellWidth / 10));
          const children: any[] = [{
            type: "rect",
            shape: { x: x + 2, y: y + 2, width: Math.max(1, cellWidth - 4), height: Math.max(1, cellHeight - 4), r: compact ? 6 : 9 },
            style: {
              fill: selected ? echarts.color.modifyAlpha(colors.primary, 0.14) : "transparent",
              stroke: selected ? colors.primary : "transparent",
              lineWidth: selected ? 1.5 : 0,
            },
          }, {
            type: "text",
            style: {
              x: x + cellWidth / 2,
              y: y + (compact ? 8 : 10),
              text: visible ? dayNumber : "",
              fill: !current ? colors.muted : isToday ? colors.primary : colors.text,
              font: `${isToday ? "600 " : ""}${compact ? 11 : 13}px sans-serif`,
              textAlign: "center",
              textVerticalAlign: "top",
              opacity: current ? 1 : 0.5,
            },
          }];
          if (visible && count > 0) {
            children.push({
              type: "circle",
              shape: { cx: x + cellWidth / 2, cy: y + cellHeight - (compact ? 8 : 10), r: dotSize / 2 },
              style: { fill: colors.primary },
            });
            if (showEventCount && !compact) children.push({
              type: "text",
              style: {
                x: x + cellWidth / 2 + dotSize,
                y: y + cellHeight - 10,
                text: String(count),
                fill: colors.muted,
                font: "10px sans-serif",
                textVerticalAlign: "middle",
              },
            });
          }
          return { type: "group", children };
        },
        encode: { tooltip: 2 },
      }],
    }, true);
  }

  function handleClick(params: any): void {
    const date = String(params.value?.[2] || "");
    const current = Number(params.value?.[3]) === 1;
    if (date && (current || showAdjacentDays)) onSelectDate?.(date);
  }

  function mountCanvas(element: HTMLDivElement) {
    container = element;
    chart = echarts.init(element);
    chart.on("click", handleClick);
    const resizeObserver = new ResizeObserver(scheduleDraw);
    resizeObserver.observe(element);
    const themeObserver = new MutationObserver(scheduleDraw);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
    scheduleDraw();
    return { destroy() {
      if (drawFrame != null) cancelAnimationFrame(drawFrame);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      chart?.off("click", handleClick);
      chart?.dispose();
      chart = null;
    } };
  }
</script>

{#if classicDesktop}
  <div class="classic-month-grid" bind:this={calendarGrid} role="group" aria-label={workspaceMessage("workspaces.calendar.calendarFor", { value1: String(year), value2: String(month + 1) })}>
    {#each weekdays as weekday (weekday)}<span class="calendar-weekday" aria-hidden="true">{weekday}</span>{/each}
    {#each calendarDays as day, index (day.date)}
      {#if day.current || showAdjacentDays}
        {@const dayEvents = eventsByDate.get(day.date) ?? []}
        <button type="button" class="calendar-day" class:outside={!day.current}
          class:weekend={[0, 6].includes((weekStartsOn + index) % 7)} class:selected={day.date === selectedDate}
          data-date={day.date} tabindex={day.date === tabDate ? 0 : -1} aria-current={day.date === today ? "date" : undefined}
          aria-label={dayEvents.length ? workspaceMessage("workspaces.calendar.entries", { value1: String(day.date), value2: String(dayEvents.length) }) : day.date}
          title={dayEvents.length ? [day.date, ...dayEvents.slice(0, 6).map((item) => item.title)].join("\n") : day.date}
          onkeydown={(event) => moveDay(event, index)} onclick={() => { keyboardDate = day.date; onSelectDate?.(day.date); }}>
          <span>{Number(day.date.slice(-2))}</span>
          {#if dayEvents.length}<span class="day-event" aria-hidden="true">{showEventCount && !compact ? dayEvents.length : ""}</span>{/if}
        </button>
      {:else}<span aria-hidden="true"></span>{/if}
    {/each}
  </div>
{:else}
  <div class="calendar-chart" use:mountCanvas aria-label={workspaceMessage("workspaces.calendar.calendarFor", { value1: String(year), value2: String(month + 1) })}></div>
{/if}

<style>
  .calendar-chart { width: 100%; height: 100%; min-height: 170px; }
</style>
