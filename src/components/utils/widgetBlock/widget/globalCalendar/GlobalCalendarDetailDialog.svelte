<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import { registerMobileDialogNavigation } from "@/libs/mobileDialogNavigation";
  import { onMount, tick, untrack } from "svelte";
  import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
  import { openDocs } from "@/components/tools/openDocs";
  import { openCountdownCenterDialog } from "@/features/countdown-center";
  import { getCalendarDateMetadata } from "@/utils/calendar-metadata";
  import { loadGlobalCalendarEvents } from "@/features/global-calendar/global-calendar-events";
  import { calendarEventColor, eventDateRange, eventOccursOn } from "@/features/global-calendar/global-calendar-layout";
  import {
    deleteGlobalCalendarSchedule,
    loadGlobalCalendarSchedules,
    saveGlobalCalendarSchedule,
  } from "@/features/global-calendar/global-calendar-schedule-store";
  import {
    GLOBAL_CALENDAR_SOURCES,
    formatCalendarDate,
    getCalendarMonthRange,
    type GlobalCalendarConfig,
    type GlobalCalendarEvent,
    type GlobalCalendarSource,
    type GlobalCalendarSchedule,
  } from "@/features/global-calendar/global-calendar-types";
  import GlobalCalendarMonthGrid from "./GlobalCalendarMonthGrid.svelte";
  import GlobalCalendarTimeGrid from "./GlobalCalendarTimeGrid.svelte";
  import GlobalCalendarYearView from "./GlobalCalendarYearView.svelte";
  import GlobalCalendarEventEditor from "./GlobalCalendarEventEditor.svelte";
  const { t: workspaceMessage, date: formatDisplayDate } = useI18n();

  interface Props {
    plugin: any;
    config: GlobalCalendarConfig;
    initialDate?: string;
    closeLabel?: string;
    onClose: () => void;
  }

  let { plugin, config, closeLabel, initialDate = formatCalendarDate(new Date()), onClose }: Props = $props();
  const initial = new Date(`${untrack(() => initialDate)}T00:00:00`);
  let year = $state(Number.isNaN(initial.getTime()) ? new Date().getFullYear() : initial.getFullYear());
  let month = $state(Number.isNaN(initial.getTime()) ? new Date().getMonth() : initial.getMonth());
  let selectedDate = $state(untrack(() => initialDate));
  let dayPanelOpen = $state(false);
  let dayPanelTrigger: HTMLButtonElement | undefined;
  let dayPanelCloseButton: HTMLButtonElement | undefined;
  let view = $state(untrack(() => config.defaultDetailView));
  let enabledSources = $state(untrack(() => ({ ...config.sources })));
  let events = $state<GlobalCalendarEvent[]>([]);
  let failedSources = $state<GlobalCalendarSource[]>([]);
  let loading = $state(true);
  let editorOpen = $state(false);
  let editorDate = $state(untrack(() => selectedDate));
  let editorTime = $state("09:00");
  let editorEndTime = $state("10:00");
  let editingSchedule = $state<GlobalCalendarSchedule | null>(null);
  let loadToken = 0;

  const sourceMeta: Record<string, { label: string }> = {
    tasks: { label: workspaceMessage("widget.time.task") },
    diary: { label: workspaceMessage("workspaces.calendar.dailyNotes") },
    countdown: { label: workspaceMessage("widget.countdown.title") },
    schedule: { label: workspaceMessage("workspaces.calendar.events") },
  };
  const monthLabel = $derived(formatDisplayDate(new Date(year, month, 1), view === "year" ? { year: "numeric" } : { year: "numeric", month: "long" }));
  const selectedEvents = $derived(events.filter((event) => eventOccursOn(event, selectedDate)));
  const selectedMetadata = $derived.by(() => {
    const date = new Date(`${selectedDate}T00:00:00`);
    return Number.isNaN(date.getTime()) ? null : getCalendarDateMetadata(date);
  });
  const agendaGroups = $derived.by(() => {
    const groups = new Map<string, GlobalCalendarEvent[]>();
    for (const event of events) groups.set(event.date, [...(groups.get(event.date) || []), event]);
    return [...groups.entries()].sort(([left], [right]) => left.localeCompare(right));
  });

  $effect(() => {
    year;
    month;
    view;
    selectedDate;
    enabledSources;
    void reload();
  });

  async function reload(): Promise<void> {
    const token = ++loadToken;
    loading = true;
    const range = view === "year"
      ? { start: new Date(year, 0, 1), end: new Date(year, 11, 31, 23, 59, 59, 999) }
      : view === "week"
        ? (() => { const anchor = new Date(`${selectedDate}T00:00:00`); const offset = (anchor.getDay() + 6) % 7; return { start: new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - offset), end: new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - offset + 6, 23, 59, 59, 999) }; })()
        : view === "day"
          ? { start: new Date(`${selectedDate}T00:00:00`), end: new Date(`${selectedDate}T23:59:59.999`) }
          : getCalendarMonthRange(year, month);
    const result = await loadGlobalCalendarEvents(plugin, range.start, range.end, enabledSources);
    if (token !== loadToken) return;
    events = result.events;
    failedSources = result.failedSources;
    loading = false;
  }

  function changeMonth(delta: number): void {
    const anchor = new Date(`${selectedDate}T00:00:00`);
    const next = view === "year"
      ? new Date(year + delta, month, 1)
      : view === "week"
        ? new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + delta * 7)
        : view === "day"
          ? new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + delta)
          : new Date(year, month + delta, 1);
    year = next.getFullYear();
    month = next.getMonth();
    selectedDate = formatCalendarDate(next);
    dayPanelTrigger = undefined;
    dayPanelOpen = false;
  }

  function goToday(): void {
    const today = new Date();
    year = today.getFullYear();
    month = today.getMonth();
    selectedDate = formatCalendarDate(today);
    dayPanelTrigger = undefined;
    dayPanelOpen = true;
  }

  function selectDate(date: string, trigger?: HTMLButtonElement): void {
    dayPanelTrigger = trigger;
    selectedDate = date;
    dayPanelOpen = true;
    if (trigger) {
      void tick().then(() => {
        if (dayPanelOpen && dayPanelTrigger === trigger) dayPanelCloseButton?.focus({ preventScroll: true });
      });
    }
  }

  function closeDayPanel(): void {
    const trigger = dayPanelTrigger;
    dayPanelTrigger = undefined;
    dayPanelOpen = false;
    if (trigger) {
      void tick().then(() => {
        if (!dayPanelOpen && trigger.isConnected) trigger.focus({ preventScroll: true });
      });
    }
  }

  function selectMonth(value: number): void { month = value; selectedDate = formatCalendarDate(new Date(year, value, 1)); view = "month"; }
  function createEvent(date = selectedDate, time = "09:00", endTime = addMinutes(time, 60)): void { editorDate = date; editorTime = time; editorEndTime = endTime; editingSchedule = null; editorOpen = true; }
  async function editSchedule(id: string): Promise<void> { editingSchedule = (await loadGlobalCalendarSchedules()).find((item) => item.id === id) || null; if (editingSchedule) { editorDate = editingSchedule.date; editorTime = editingSchedule.startTime || "09:00"; editorEndTime = editingSchedule.endTime || addMinutes(editorTime, 60); editorOpen = true; } }
  async function saveSchedule(value: Partial<GlobalCalendarSchedule> & Pick<GlobalCalendarSchedule, "title" | "date">): Promise<void> { await saveGlobalCalendarSchedule(value); editorOpen = false; await reload(); }
  async function removeSchedule(): Promise<void> { if (!editingSchedule) return; await deleteGlobalCalendarSchedule(editingSchedule.id); editorOpen = false; await reload(); }
  async function moveSchedule(event: GlobalCalendarEvent, date: string, time: string): Promise<void> {
    if (event.source === "tasks") {
      if (!eventOccursOn(event, date)) return;
      const taskRange = eventDateRange(event);
      await saveGlobalCalendarSchedule({ title: event.title, date, startTime: time, endTime: addMinutes(time, 60), allDay: false, color: calendarEventColor(event, config.taskColorMode), projectTitle: event.projectTitle, linkedTaskId: event.entityId, linkedTaskStartDate: taskRange.startDate, linkedTaskEndDate: taskRange.endDate, recurrence: { kind: "none" } });
      await reload();
      return;
    }
    if (event.source === "countdown") {
      if (event.date !== date) return;
      await saveGlobalCalendarSchedule({ title: event.title, date, startTime: time, endTime: addMinutes(time, 60), allDay: false, color: "#d68a18", note: "纪念日安排", recurrence: { kind: "none" } });
      await reload();
      return;
    }
    if (event.target?.kind !== "schedule") return; const schedule = (await loadGlobalCalendarSchedules()).find((item) => item.id === event.target!.eventId); if (!schedule) return;
    if (schedule.linkedTaskId && (date < (schedule.linkedTaskStartDate || schedule.date) || date > (schedule.linkedTaskEndDate || schedule.date))) return;
    const duration = schedule.startTime && schedule.endTime ? (Number(schedule.endTime.slice(0,2)) * 60 + Number(schedule.endTime.slice(3))) - (Number(schedule.startTime.slice(0,2)) * 60 + Number(schedule.startTime.slice(3))) : 60;
    const startMinutes = Number(time.slice(0,2)) * 60 + Number(time.slice(3)); const endMinutes = Math.min(1439, startMinutes + Math.max(30, duration));
    const recurrence = schedule.recurrence.kind === "weekly"
      ? { ...schedule.recurrence, weekdays: [new Date(`${date}T00:00:00`).getDay()] }
      : schedule.recurrence;
    await saveGlobalCalendarSchedule({ ...schedule, date, startTime: time, endTime: `${String(Math.floor(endMinutes / 60)).padStart(2,"0")}:${String(endMinutes % 60).padStart(2,"0")}`, recurrence }); await reload();
  }
  async function resizeSchedule(event: GlobalCalendarEvent, startTime: string, endTime: string): Promise<void> { if (event.target?.kind !== "schedule") return; const schedule = (await loadGlobalCalendarSchedules()).find((item) => item.id === event.target!.eventId); if (!schedule) return; await saveGlobalCalendarSchedule({ ...schedule, startTime, endTime }); await reload(); }
  function addMinutes(time: string, amount: number): string { const [hour, minute] = time.split(":").map(Number); const total = Math.min(1439, hour * 60 + minute + amount); return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`; }

  function toggleSource(source: GlobalCalendarSource): void {
    enabledSources = { ...enabledSources, [source]: !enabledSources[source] };
  }

  function sourceLabel(source: GlobalCalendarSource): string {
    return sourceMeta[source]?.label || source;
  }

  function eventStyle(event: GlobalCalendarEvent): string | undefined {
    const color = calendarEventColor(event, config.taskColorMode);
    return `--source-color:${color}`;
  }

  function openEvent(event: GlobalCalendarEvent): void {
    if (event.target?.kind === "block") {
      openDocs(plugin, event.target.id, 0);
      onClose();
    } else if (event.target?.kind === "countdown") {
      void openCountdownCenterDialog(plugin, { initialTab: "events", eventId: event.target.eventId });
    } else if (event.target?.kind === "schedule") {
      void editSchedule(event.target.eventId);
    }
  }

  let calendarRoot: HTMLDivElement | undefined = $state();

  $effect(() => {
    if (dayPanelOpen && calendarRoot?.closest(".siyuan-homepage-mobile-overlay-layer")) {
      return registerMobileDialogNavigation(closeDayPanel, undefined, calendarRoot).unregister;
    }
  });

  $effect(() => {
    if (editorOpen && calendarRoot?.closest(".siyuan-homepage-mobile-overlay-layer")) {
      return registerMobileDialogNavigation(() => (editorOpen = false), undefined, calendarRoot).unregister;
    }
  });

  onMount(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) selectedDate = formatCalendarDate(new Date());
  });
</script>

<div class="calendar-detail" bind:this={calendarRoot}>
  <header class="detail-header">
    <div class="title-block">
      <span class="eyebrow">{workspaceMessage("widget.globalCalendar.title")}</span>
      <h2>{monthLabel}</h2>
    </div>
    <div class="primary-controls">
      <div class="month-nav" aria-label={workspaceMessage("workspaces.calendar.monthNavigation")}>
        <button type="button" class="icon-button" title={workspaceMessage("workspaces.calendar.previousMonth")} aria-label={workspaceMessage("workspaces.calendar.previousMonth")} onclick={() => changeMonth(-1)}><SiyuanIcon name="previous" size={16} /></button>
        <button type="button" class="today-button" onclick={goToday}>{workspaceMessage("workspaces.calendar.today")}</button>
        <button type="button" class="icon-button" title={workspaceMessage("workspaces.calendar.nextMonth")} aria-label={workspaceMessage("workspaces.calendar.nextMonth")} onclick={() => changeMonth(1)}><SiyuanIcon name="next" size={16} /></button>
      </div>
      <div class="view-switch" aria-label={workspaceMessage("workspaces.calendar.calendarView")}>
        <button type="button" class:active={view === "month"} onclick={() => (view = "month")}>{workspaceMessage("workspaces.calendar.month")}</button>
        <button type="button" class:active={view === "week"} onclick={() => (view = "week")}>{workspaceMessage("workspaces.habits.week")}</button>
        <button type="button" class:active={view === "day"} onclick={() => (view = "day")}>{workspaceMessage("widget.media.day")}</button>
        <button type="button" class:active={view === "year"} onclick={() => (view = "year")}>{workspaceMessage("widget.media.year")}</button>
        <button type="button" class:active={view === "agenda"} onclick={() => (view = "agenda")}>{workspaceMessage("workspaces.calendar.events")}</button>
      </div>
      <button type="button" class="create-button" onclick={() => createEvent()}>{workspaceMessage("workspaces.calendar.new")}</button>
      <button type="button" class="icon-button close-button" title={closeLabel ?? workspaceMessage("common.close")} aria-label={closeLabel ?? workspaceMessage("workspaces.calendar.closeCalendar")} onclick={onClose}>
        <SiyuanIcon name="close" size={18} />
      </button>
    </div>
  </header>

  <div class="filter-bar">
    <span class="filter-label">{workspaceMessage("workspaces.calendar.show")}</span>
    <div class="source-filters" aria-label={workspaceMessage("settings.source")}>
      {#each GLOBAL_CALENDAR_SOURCES as source}
        <button
          type="button"
          class="source-filter source-{source}"
          class:active={enabledSources[source as GlobalCalendarSource]}
          aria-pressed={enabledSources[source as GlobalCalendarSource]}
          onclick={() => toggleSource(source as GlobalCalendarSource)}
        >
          <span class="source-dot"></span>{sourceLabel(source)}
        </button>
      {/each}
    </div>
    {#if loading}<span class="loading-label">{workspaceMessage("workspaces.calendar.updating")}</span>{/if}
  </div>

  {#if failedSources.length}
    <button type="button" class="source-warning" onclick={reload}>{failedSources.map(sourceLabel).join("、")}{workspaceMessage("workspaces.calendar.couldNotLoadSelectToRetry")}</button>
  {/if}

  <main class:agenda-view={view === "agenda"} class:scroll-view={["week", "day", "year"].includes(view)}>
    {#if view === "month"}
      <section class="calendar-panel" aria-busy={loading}>
        <GlobalCalendarMonthGrid
          {year}
          {month}
          {events}
          {selectedDate}
          weekStartsOn={config.weekStartsOn}
          showAdjacentDays={config.showAdjacentDays}
          taskColorMode={config.taskColorMode}
          onSelectDate={selectDate}
          onOpenEvent={openEvent}
        />
      </section>
      {#if dayPanelOpen}
        <button class="panel-backdrop" type="button" aria-label={workspaceMessage("workspaces.calendar.closeDayDetails")} onclick={closeDayPanel}></button>
        <aside class="day-panel" aria-label={workspaceMessage("workspaces.calendar.entriesFor", { value1: String(selectedDate) })}>
          <div class="day-panel-header">
            <div>
              <strong>{formatDisplayDate(new Date(selectedDate + "T00:00:00"), { month: "long", day: "numeric", weekday: "short" })}</strong>
              {#if selectedMetadata}<span>{selectedMetadata.solarFestivalName || selectedMetadata.lunarFestivalName || selectedMetadata.solarTermName || selectedMetadata.lunarDayName}</span>{/if}
            </div>
            <button type="button" class="icon-button" bind:this={dayPanelCloseButton} title={workspaceMessage("workspaces.calendar.closeDayDetails")} aria-label={workspaceMessage("workspaces.calendar.closeDayDetails")} onclick={closeDayPanel}><SiyuanIcon name="close" size={15} /></button>
          </div>
          <div class="event-list">
            {#each selectedEvents as event (event.id)}
              <button type="button" class="event-card source-{event.source}" style={eventStyle(event)} onclick={() => openEvent(event)}>
                <span class="source-dot"></span>
                <span class="event-copy"><strong>{event.title}</strong>{#if event.subtitle}<small>{event.subtitle}</small>{/if}</span>
                {#if event.target}<SiyuanIcon name="open" size={14} />{/if}
              </button>
            {:else}
              <div class="empty-state"><SiyuanIcon name="calendar" size={28} /><span>{workspaceMessage("workspaces.calendar.noEntriesOnThisDay")}</span></div>
            {/each}
          </div>
        </aside>
      {/if}
    {:else if view === "week" || view === "day"}
      <GlobalCalendarTimeGrid
        mode={view}
        anchorDate={selectedDate}
        {events}
        workdayStart={config.workdayStart}
        workdayEnd={config.workdayEnd}
        taskColorMode={config.taskColorMode}
        hideFullyScheduledTasks={enabledSources.schedule !== false}
        onOpenEvent={openEvent}
        onCreate={createEvent}
        onCreateRange={createEvent}
        onMove={moveSchedule}
        onResize={resizeSchedule}
      />
    {:else if view === "year"}
      <GlobalCalendarYearView {year} {events} weekStartsOn={config.weekStartsOn} onSelectMonth={selectMonth} />
    {:else}
      <section class="agenda-panel">
        {#each agendaGroups as [date, group]}
          <article class="agenda-day">
            <div class="agenda-date"><strong>{Number(date.slice(-2))}</strong><span>{date.slice(0, 7)}</span></div>
            <div class="agenda-events">
              {#each group as event (event.id)}
                <button type="button" class="event-card source-{event.source}" style={eventStyle(event)} onclick={() => openEvent(event)}>
                  <span class="source-dot"></span>
                  <span class="event-copy"><strong>{event.title}</strong>{#if event.subtitle}<small>{event.subtitle}</small>{/if}</span>
                  <span class="source-name">{sourceLabel(event.source)}</span>
                  {#if event.target}<SiyuanIcon name="open" size={14} />{/if}
                </button>
              {/each}
            </div>
          </article>
        {:else}
          <div class="empty-state large"><SiyuanIcon name="calendar" size={34} /><span>{workspaceMessage("workspaces.calendar.noEntriesThisMonth")}</span></div>
        {/each}
      </section>
    {/if}
  </main>
  {#if editorOpen}
    <GlobalCalendarEventEditor
      initialDate={editorDate}
      initialTime={editorTime}
      initialEndTime={editorEndTime}
      schedule={editingSchedule}
      onSave={saveSchedule}
      onDelete={editingSchedule ? removeSchedule : undefined}
      onClose={() => (editorOpen = false)}
    />
  {/if}
</div>

<style>
  .calendar-detail { position: relative; width: 100%; height: 100%; min-width: 0; display: flex; flex-direction: column; color: var(--b3-theme-on-background); background: var(--b3-theme-background); overflow: hidden; }
  .detail-header { display: flex; min-width: 0; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 18px; padding: 14px 18px 12px; border-bottom: 1px solid var(--b3-border-color); }
  .title-block { min-width: 150px; }
  .title-block h2 { margin: 2px 0 0; font-size: clamp(18px, 2vw, 24px); line-height: 1.2; }
  .eyebrow { color: var(--b3-theme-on-surface-light); font-size: 11px; letter-spacing: .08em; }
  .primary-controls, .month-nav, .view-switch, .source-filters { display: flex; min-width: 0; align-items: center; gap: 6px; }
  .primary-controls { justify-content: flex-end; flex-wrap: wrap; }
  button { color: inherit; font: inherit; }
  .icon-button, .today-button, .view-switch button, .source-filter { min-height: 36px; border: 1px solid var(--b3-border-color); border-radius: 9px; background: var(--b3-theme-surface); cursor: pointer; }
  .create-button { min-height: 36px; padding: 6px 12px; border: 1px solid var(--b3-theme-primary); border-radius: 9px; color: var(--b3-theme-on-primary); background: var(--b3-theme-primary); white-space: nowrap; cursor: pointer; }
  .icon-button { width: 36px; flex: 0 0 36px; display: inline-grid; place-items: center; }
  .today-button, .view-switch button, .source-filter { padding: 6px 12px; white-space: nowrap; }
  .icon-button:hover, .today-button:hover, .view-switch button:hover, .source-filter:hover { border-color: color-mix(in srgb, var(--b3-theme-primary) 45%, var(--b3-border-color)); background: color-mix(in srgb, var(--b3-theme-primary) 6%, var(--b3-theme-surface)); }
  .view-switch { padding: 3px; border-radius: 11px; background: color-mix(in srgb, var(--b3-theme-on-background) 5%, transparent); }
  .view-switch button { min-height: 32px; border: 0; background: transparent; }
  .view-switch button.active, .source-filter.active { color: var(--b3-theme-primary); border-color: color-mix(in srgb, var(--b3-theme-primary) 44%, var(--b3-border-color)); background: color-mix(in srgb, var(--b3-theme-primary) 10%, var(--b3-theme-surface)); }
  .filter-bar { display: flex; min-width: 0; flex: 0 0 auto; align-items: center; gap: 10px; padding: 8px 18px; border-bottom: 1px solid var(--b3-border-color); background: color-mix(in srgb, var(--b3-theme-surface) 78%, var(--b3-theme-background)); }
  .filter-label, .loading-label { color: var(--b3-theme-on-surface-light); font-size: 11px; }
  .source-filters { overflow-x: auto; scrollbar-width: none; }
  .source-filter { display: inline-flex; min-height: 30px; align-items: center; gap: 6px; padding: 4px 10px; }
  .source-dot { width: 8px; height: 8px; flex: 0 0 8px; border-radius: 999px; background: var(--source-color, var(--b3-theme-primary)); }
  .source-tasks { --source-color: var(--b3-theme-primary); }
  .source-diary { --source-color: var(--b3-theme-success, #2e9d62); }
  .source-countdown { --source-color: var(--b3-theme-warning, #c98518); }
  .source-schedule { --source-color: #9b6be3; }
  .loading-label { margin-left: auto; white-space: nowrap; }
  .source-warning { flex: 0 0 auto; margin: 8px 18px 0; padding: 7px 10px; border: 0; border-radius: 7px; color: var(--b3-theme-error); background: color-mix(in srgb, var(--b3-theme-error) 8%, transparent); text-align: left; cursor: pointer; }
  main { flex: 1; min-height: 0; padding: 12px 18px 18px; overflow: auto; }
  main.agenda-view { padding-top: 14px; }
  main.scroll-view { overflow: auto; }
  .calendar-panel { width: 100%; height: 100%; min-width: 0; min-height: 600px; }
  .panel-backdrop { position: absolute; z-index: 10; inset: 0; border: 0; background: color-mix(in srgb, var(--b3-theme-on-background) 16%, transparent); cursor: default; }
  .day-panel { position: absolute; z-index: 11; top: 86px; right: 18px; bottom: 18px; width: min(360px, calc(100% - 36px)); display: flex; flex-direction: column; border: 1px solid var(--b3-border-color); border-radius: 14px; background: var(--b3-theme-surface); box-shadow: 0 18px 48px color-mix(in srgb, var(--b3-theme-on-background) 18%, transparent); overflow: hidden; }
  .day-panel-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px; border-bottom: 1px solid var(--b3-border-color); }
  .day-panel-header > div { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
  .day-panel-header span { overflow: hidden; color: var(--b3-theme-on-surface-light); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
  .event-list, .agenda-events { display: flex; min-height: 0; flex-direction: column; gap: 8px; padding: 12px; overflow: auto; }
  .event-card { width: 100%; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 10px 11px; border: 1px solid color-mix(in srgb, var(--source-color) 24%, var(--b3-border-color)); border-radius: 10px; background: color-mix(in srgb, var(--source-color) 8%, var(--b3-theme-background)); text-align: left; cursor: pointer; transition: background-color 160ms ease, box-shadow 160ms ease; }
  .event-card:hover { background: color-mix(in srgb, var(--source-color) 13%, var(--b3-theme-background)); box-shadow: 0 4px 12px color-mix(in srgb, var(--source-color) 12%, transparent); }
  .event-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .event-copy strong, .event-copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .event-copy small, .source-name { color: var(--b3-theme-on-surface-light); font-size: 11px; }
  .empty-state { flex: 1; min-height: 180px; display: grid; place-content: center; justify-items: center; gap: 10px; color: var(--b3-theme-on-surface-light); }
  .empty-state.large { min-height: 360px; }
  .agenda-panel { min-height: 100%; border: 1px solid var(--b3-border-color); border-radius: 14px; background: var(--b3-theme-surface); overflow: hidden; }
  .agenda-day { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: 14px; padding: 13px 16px; }
  .agenda-day + .agenda-day { border-top: 1px solid var(--b3-border-color); }
  .agenda-date { display: flex; flex-direction: column; align-items: center; padding-top: 5px; }
  .agenda-date strong { font-size: 24px; }
  .agenda-date span { color: var(--b3-theme-on-surface-light); font-size: 11px; }
  .agenda-events { padding: 0; overflow: visible; }
  :global(.global-calendar-dialog-host--mobile) .calendar-detail {
    --hp-mobile-calendar-accent: color-mix(in srgb, var(--b3-theme-primary) 58%, var(--b3-theme-on-background));
  }
  :global(.global-calendar-dialog-host--mobile) .source-filters { max-width: 100%; gap: 4px; }
  :global(.global-calendar-dialog-host--mobile) .source-filter { padding-inline: 9px; }
  :global(.global-calendar-dialog-host--mobile) .source-filter.active,
  :global(.global-calendar-dialog-host--mobile) .view-switch button.active { color: var(--hp-mobile-calendar-accent); }
  :global(.global-calendar-dialog-host--mobile) .calendar-panel > :global(.month-grid) { box-sizing: border-box; }
  @media (max-width: 700px) {
    .icon-button { width: 44px; min-height: 44px; flex-basis: 44px; }
    .detail-header {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas: "title close" "navigation create" "views views";
      column-gap: 8px;
      row-gap: 6px;
      padding: max(10px, var(--siyuan-homepage-mobile-safe-area-top, env(safe-area-inset-top))) 12px 8px;
    }
    .title-block { grid-area: title; min-width: 0; display: flex; align-items: baseline; gap: 8px; }
    .title-block h2 { margin: 0; font-size: 18px; white-space: nowrap; }
    .eyebrow { flex-shrink: 0; }
    .primary-controls { display: contents; }
    .month-nav { grid-area: navigation; flex-wrap: nowrap; }
    .today-button, .create-button, .view-switch button { min-height: 44px; }
    .create-button { grid-area: create; justify-self: end; }
    .close-button { grid-area: close; justify-self: end; }
    .view-switch { grid-area: views; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); }
    .view-switch button { padding: 0 4px; }
    .filter-bar { padding-inline: 14px; }
    .filter-label { flex: 0 0 auto; white-space: nowrap; }
    .source-filter { flex: 0 0 auto; min-height: 44px; }
    main { padding: 10px 10px 14px; }
    .calendar-panel { min-height: 500px; }
    .day-panel { top: auto; right: 8px; bottom: max(8px, env(safe-area-inset-bottom)); left: 8px; width: auto; max-height: min(68vh, 520px); }
    .day-panel .event-card { min-height: 48px; }
    .agenda-day { grid-template-columns: 58px minmax(0, 1fr); padding-inline: 10px; }
    .source-name { display: none; }
  }
</style>
