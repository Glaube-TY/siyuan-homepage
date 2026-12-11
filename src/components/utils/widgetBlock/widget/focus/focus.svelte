<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import { mount, onDestroy, onMount } from "svelte";
  import { showMessage } from "siyuan";
  import { svelteDialog } from "@/libs/dialog";
  import Play from "@lucide/svelte/icons/play";
  import Pause from "@lucide/svelte/icons/pause";
  import Square from "@lucide/svelte/icons/square";
  import Settings from "@lucide/svelte/icons/settings";
  import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
  import { getImage } from "@/components/tools/getImage";
  import { createRuntimeUuid } from "@/libs/runtime-id";
  import { loadWidgetInstanceConfig, saveWidgetInstanceConfig } from "@/homepage/deviceView/widgetInstanceRepository";
  import { registerSharedWidgetFlusher } from "../sharedLocalStorage/sharedLocalStorage";
  import { subscribeSharedWidgetDataUpdated } from "../sharedLocalStorage/sharedWidgetDataEvents";
  import { sendBreakCompletedNotification, sendFocusCompletedNotification } from "@/features/focus-notify";
  import type { WidgetRuntimeContext } from "../../widgetMountRegistry";
  import { resolveWidgetRuntimeInstanceId } from "../../utils/widgetRuntimeIdentity";
  import FocusCenterDialog, { type FocusTimerConfig } from "./FocusCenterDialog.svelte";
  import { resolveFocusBreakDurations } from "./focusConfig";
  import {
    acquireFocusDataRuntime, flushPendingFocusSessions, getLocalFocusDate, loadFocusStatistics, queueFocusSession, toFocusSecondTimestamp,
    type FocusBindingSnapshot, type FocusSegmentType, type FocusSessionRecord,
  } from "./focusData";
  import { normalizeFocusBinding } from "./focusBinding";
  import { isCompactDesktopWidgetTheme } from "@/homepage/theme/widgetPresentation/runtime";
  import { subscribeWidgetPresentation } from "@/homepage/theme/widgetPresentation/runtime";
  const { t: widgetMessage } = useI18n();

  interface Props { plugin: any; contentTypeJson?: string; runtimeContext?: WidgetRuntimeContext; placement?: string }
  let { plugin, contentTypeJson = "{}", runtimeContext = {}, placement }: Props = $props();

  const defaultConfig: FocusTimerConfig = { focusDuration: 25, shortBreakDuration: 5, longBreakDuration: 15, longBreakEvery: 4, autoStartBreak: true, autoStartFocus: false, timerStyle: "classic", timerFontSize: 3, showFocusInfo: false };
  let config = $state<FocusTimerConfig>({ ...defaultConfig });
  let content = $state<Record<string, any>>({});
  let savedWidgetData: Record<string, unknown> = {};
  let binding = $state<FocusBindingSnapshot | undefined>();
  let segmentBinding: FocusBindingSnapshot | undefined;
  let advancedEnabled = $state(false);
  let segmentType = $state<FocusSegmentType>("focus");
  let isRunning = $state(false);
  let timeLeft = $state(defaultConfig.focusDuration * 60);
  let remainingMs = defaultConfig.focusDuration * 60 * 1000;
  let recordStartedAt = $state<number | null>(null);
  let segmentStartedAt = 0;
  let segmentEndsAt = 0;
  let accumulatedMs = 0;
  let plannedSeconds = 0;
  let completedFocusInCycle = 0;
  let interval: ReturnType<typeof setInterval> | null = null;
  let endTimeout: ReturnType<typeof setTimeout> | null = null;
  let totalFocusTime = $state(0);
  let totalFocusTimes = $state(0);
  let focusBgImage = $state("https://haowallpaper.com/link/common/file/previewFileImg/15063728140422464");
  let breakBgImage = $state("https://haowallpaper.com/link/common/file/previewFileImg/019ba092d7bb53bcacfdb5a626cbff0d019ba092d7bb53bcacfdb5a626cbff0d");
  let focusLocalImage = $state("");
  let breakLocalImage = $state("");
  let focusImageType = $state("remote");
  let breakImageType = $state("remote");
  let destroyed = false;
  let unsubscribe: (() => void) | null = null;
  let unregisterFlusher: (() => void) | null = null;
  let releaseFocusDataRuntime: (() => void) | null = null;
  let timerRoot = $state<HTMLDivElement>();
  let classicDesktop = $state(false);

  const isBreak = $derived(segmentType !== "focus");
  const isMobilePlacement = $derived(placement === "mobile" || runtimeContext.placement === "mobile");
  const totalSeconds = $derived(durationMinutes(segmentType) * 60);
  const progress = $derived(totalSeconds ? Math.max(0, Math.min(1, 1 - timeLeft / totalSeconds)) : 0);
  const radius = $derived(config.timerFontSize * 18);
  const circumference = $derived(2 * Math.PI * radius);
  const timerBackdrop = $derived(isBreak
    ? (breakImageType === "remote" ? breakBgImage : breakLocalImage)
    : (focusImageType === "remote" ? focusBgImage : focusLocalImage));
  const focusLabel = $derived(isBreak ? widgetMessage("widget.time.break") : widgetMessage("widget.time.focus"));
  const primaryLabel = $derived(isRunning ? widgetMessage("widget.time.pauseFocusTimer") : recordStartedAt !== null ? widgetMessage("widget.time.resumeFocusTimer") : widgetMessage("widget.time.startFocusTimer"));

  $effect(() => {
    if (!timerRoot || isMobilePlacement) return;
    return subscribeWidgetPresentation(timerRoot, (context) => {
      classicDesktop = context.surface === "desktop-homepage" && isCompactDesktopWidgetTheme(context.themeId);
    });
  });

  function durationMinutes(type: FocusSegmentType): number {
    return type === "focus" ? config.focusDuration : type === "long_break" ? config.longBreakDuration : config.shortBreakDuration;
  }
  function clearHandles(): void {
    if (interval) clearInterval(interval);
    if (endTimeout) clearTimeout(endTimeout);
    interval = null;
    endTimeout = null;
  }
  function reset(type: FocusSegmentType): void {
    segmentType = type;
    remainingMs = durationMinutes(type) * 60 * 1000;
    timeLeft = Math.ceil(remainingMs / 1000);
    recordStartedAt = null;
    segmentStartedAt = 0;
    segmentEndsAt = 0;
    accumulatedMs = 0;
    plannedSeconds = 0;
    segmentBinding = undefined;
  }
  function tick(now = Date.now()): void {
    if (!isRunning) return;
    remainingMs = Math.max(0, segmentEndsAt - now);
    timeLeft = Math.ceil(remainingMs / 1000);
  }
  function capture(now = Date.now()): void {
    if (recordStartedAt === null || segmentStartedAt <= 0) return;
    accumulatedMs += Math.max(0, Math.min(now, segmentEndsAt) - segmentStartedAt);
    segmentStartedAt = 0;
  }
  function createRecord(status: "completed" | "cancelled", endedAt = Date.now()): FocusSessionRecord | null {
    if (recordStartedAt === null) return null;
    const actualSeconds = status === "completed" ? plannedSeconds : Math.min(plannedSeconds, Math.max(0, Math.floor(accumulatedMs / 1000)));
    return { id: `focus-${recordStartedAt}-${createRuntimeUuid()}`, startedAt: toFocusSecondTimestamp(recordStartedAt), endedAt: toFocusSecondTimestamp(endedAt), localDate: getLocalFocusDate(recordStartedAt), segmentType, plannedSeconds, actualSeconds, status, binding: segmentType === "focus" ? segmentBinding : undefined };
  }
  async function persist(record: FocusSessionRecord): Promise<void> {
    queueFocusSession(record);
    const stats = await flushPendingFocusSessions();
    if (stats) { totalFocusTime = stats.totalFocusTime; totalFocusTimes = stats.totalFocusTimes; }
  }
  function startTimer(): void {
    if (!advancedEnabled || isRunning || remainingMs <= 0) return;
    const now = Date.now();
    if (recordStartedAt === null) {
      recordStartedAt = now;
      plannedSeconds = Math.round(durationMinutes(segmentType) * 60);
      segmentBinding = segmentType === "focus" && binding ? { ...binding } : undefined;
    }
    clearHandles();
    isRunning = true;
    segmentStartedAt = now;
    segmentEndsAt = now + remainingMs;
    const scheduledEnd = segmentEndsAt;
    interval = setInterval(() => tick(), 1000);
    endTimeout = setTimeout(() => {
      if (destroyed || !isRunning || scheduledEnd !== segmentEndsAt) return;
      tick(scheduledEnd); capture(scheduledEnd); clearHandles(); isRunning = false; remainingMs = 0; timeLeft = 0;
      void completeSegment(scheduledEnd);
    }, Math.max(0, scheduledEnd - now));
  }
  function pauseTimer(): void {
    if (!isRunning) return;
    const now = Date.now(); tick(now); capture(now); clearHandles(); isRunning = false;
  }
  async function stopTimer(): Promise<void> {
    const now = Date.now();
    if (isRunning) { tick(now); capture(now); }
    clearHandles(); isRunning = false;
    const record = createRecord("cancelled", now);
    reset("focus");
    if (record) await persist(record);
  }
  async function completeSegment(endedAt: number): Promise<void> {
    const record = createRecord("completed", endedAt);
    if (!record) return;
    try { await persist(record); } catch (error) { console.warn("[focus] 会话保存失败，已保留待重试", error); showMessage(widgetMessage("widget.time.theFocusSessionIsWaitingToBeSaved"), 4000); }
    if (record.segmentType === "focus") {
      completedFocusInCycle += 1;
      showMessage(widgetMessage("widget.time.focusSessionCompleteTakeABreak"));
      void sendFocusCompletedNotification({ sessionId: record.id, plannedSeconds: record.plannedSeconds, actualFocusSeconds: record.actualSeconds }).catch((error) => console.warn("[focus] 专注通知失败", error));
      const next: FocusSegmentType = completedFocusInCycle % config.longBreakEvery === 0 ? "long_break" : "short_break";
      reset(next);
      if (config.autoStartBreak) startTimer();
    } else {
      showMessage(widgetMessage("widget.time.breakCompleteGetReadyToFocusAgain"));
      void sendBreakCompletedNotification({ cycleId: record.id, breakSeconds: record.actualSeconds }).catch((error) => console.warn("[focus] 休息通知失败", error));
      reset("focus");
      if (config.autoStartFocus) startTimer();
    }
  }
  function formatTime(seconds: number): string { return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`; }
  function formatDuration(seconds: number): string { const hours = Math.floor(seconds / 3600); const minutes = Math.floor((seconds % 3600) / 60); return hours ? widgetMessage("widget.time.hMin", { value1: String(hours), value2: String(minutes) }) : widgetMessage("widget.time.min2", { value1: String(minutes) }); }
  async function saveConfig(next: FocusTimerConfig): Promise<void> {
    await stopTimer();
    config = { focusDuration: Math.max(5, Math.min(180, Number(next.focusDuration) || 25)), shortBreakDuration: Math.max(1, Math.min(60, Number(next.shortBreakDuration) || 5)), longBreakDuration: Math.max(5, Math.min(90, Number(next.longBreakDuration) || 15)), longBreakEvery: Math.max(2, Math.min(12, Math.round(Number(next.longBreakEvery) || 4))), autoStartBreak: next.autoStartBreak, autoStartFocus: next.autoStartFocus, timerStyle: next.timerStyle, timerFontSize: Math.max(1, Math.min(10, Number(next.timerFontSize) || 3)), showFocusInfo: next.showFocusInfo };
    await saveRuntimeConfig(); reset("focus");
  }
  async function applySetup(next: FocusTimerConfig, nextBinding?: FocusBindingSnapshot): Promise<void> {
    const previousBinding = binding ? { ...binding } : undefined;
    binding = normalizeFocusBinding(nextBinding);
    try {
      await saveConfig(next);
    } catch (error) {
      binding = previousBinding;
      throw error;
    }
  }
  async function saveRuntimeConfig(): Promise<void> {
    const instanceId = resolveWidgetRuntimeInstanceId(runtimeContext.instanceId, content);
    if (!runtimeContext.deviceViewContext) throw new Error(widgetMessage("widget.time.theFocusTimerHasNoDeviceViewContext"));
    if (!instanceId) throw new Error(widgetMessage("widget.time.theFocusTimerHasNoInstanceId"));
    content.data = { ...savedWidgetData, ...$state.snapshot(content.data), ...config };
    if (binding) content.data.focusBinding = { ...binding };
    else delete content.data.focusBinding;
    savedWidgetData = structuredClone($state.snapshot(content.data));
    await saveWidgetInstanceConfig(runtimeContext.deviceViewContext, instanceId, $state.snapshot(content));
  }
  function openCenter(): void {
    if (!advancedEnabled) return;
    let ref: ReturnType<typeof svelteDialog>;
    ref = svelteDialog({ title: "", mobileCloseControl: "content", width: "min(1120px, calc(100vw - 48px))", height: "min(820px, calc(100vh - 56px))", constructor: (container) => mount(FocusCenterDialog, { target: container, props: { plugin, config: { ...config }, binding: binding ? { ...binding } : undefined, mobile: isMobilePlacement, onApply: applySetup, onStart: startTimer, onClose: () => ref.close() } }) });
    ref.dialog.element.classList.add("focus-center-dialog-host");
  }
  async function refreshStats(): Promise<void> { const stats = await loadFocusStatistics(); totalFocusTime = stats.totalFocusTime; totalFocusTimes = stats.totalFocusTimes; }

  async function initialize(): Promise<void> {
    try { content = JSON.parse(contentTypeJson); } catch { content = {}; }
    const data = content.data || {};
    focusImageType = data.focusImageType || focusImageType; breakImageType = data.breakImageType || breakImageType;
    focusBgImage = data.focusBgImage || focusBgImage; breakBgImage = data.breakBgImage || breakBgImage;
    focusLocalImage = data.focusLocalImage || focusLocalImage; breakLocalImage = data.breakLocalImage || breakLocalImage;
    let saved = null;
    if (runtimeContext.deviceViewContext) {
      const instanceId = resolveWidgetRuntimeInstanceId(runtimeContext.instanceId, content);
      if (!instanceId) throw new Error(widgetMessage("widget.time.theFocusTimerHasNoInstanceId"));
      saved = await loadWidgetInstanceConfig(runtimeContext.deviceViewContext, instanceId);
    }
    if (destroyed) return;
    savedWidgetData = saved?.data && typeof saved.data === "object" ? structuredClone(saved.data) : {};
    const source = { ...data, ...(saved?.data || {}) };
    const breakDurations = resolveFocusBreakDurations(source, defaultConfig);
    config = { focusDuration: Number(source.focusDuration) || defaultConfig.focusDuration, ...breakDurations, longBreakEvery: Number(source.longBreakEvery) || defaultConfig.longBreakEvery, autoStartBreak: source.autoStartBreak !== false, autoStartFocus: source.autoStartFocus === true, timerStyle: String(source.timerStyle || defaultConfig.timerStyle), timerFontSize: Number(source.timerFontSize) || defaultConfig.timerFontSize, showFocusInfo: source.showFocusInfo === true };
    binding = normalizeFocusBinding(source.focusBinding);
    reset("focus");
    if (advancedEnabled) await refreshStats().catch((error) => console.warn("[focus] 统计读取失败", error));
    unsubscribe = subscribeSharedWidgetDataUpdated("focus", () => void refreshStats().catch(() => undefined));
    unregisterFlusher = registerSharedWidgetFlusher(async () => { if (recordStartedAt !== null) await stopTimer(); await flushPendingFocusSessions(); });
    if (focusImageType === "remote") focusBgImage = await getImage(focusBgImage);
    if (breakImageType === "remote") breakBgImage = await getImage(breakBgImage);
  }

  onMount(() => {
    releaseFocusDataRuntime = acquireFocusDataRuntime();
    advancedEnabled = Boolean(plugin?.ADVANCED);
    const enabled = () => { advancedEnabled = true; void refreshStats(); };
    const disabled = () => { advancedEnabled = false; void stopTimer(); };
    window.addEventListener("homepage-advanced-ready", enabled);
    window.addEventListener("homepage-advanced-unavailable", disabled);
    void initialize().catch((error) => console.error("[focus] 初始化失败", error));
    return () => { window.removeEventListener("homepage-advanced-ready", enabled); window.removeEventListener("homepage-advanced-unavailable", disabled); };
  });
  onDestroy(() => {
    destroyed = true;
    if (isRunning) { const now = Date.now(); tick(now); capture(now); }
    clearHandles(); unsubscribe?.(); unregisterFlusher?.();
    if (recordStartedAt !== null) { const record = createRecord("cancelled"); if (record) queueFocusSession(record); }
    void flushPendingFocusSessions().catch((error) => console.warn("[focus] 销毁写入失败，保留待重试", error));
    releaseFocusDataRuntime?.();
    releaseFocusDataRuntime = null;
  });
</script>

{#if !advancedEnabled}
  <AdvancedFeatureLock compact title={widgetMessage("widget.time.focusTimer")} subtitle={widgetMessage("widget.time.trackTimeSpentOnTasksProjectsAndHabits")} icon="vip" />
{:else}
  <div class="timer" class:mobile={isMobilePlacement} bind:this={timerRoot} data-clock-backdrop={timerBackdrop ? "true" : undefined} style:background-image={`url(${timerBackdrop})`}>
    <div class="veil"></div>
    <div class="content">
      {#if binding && segmentType === "focus"}<button class="binding" type="button" onclick={openCenter}>{binding.title}</button>{/if}
      {#if classicDesktop && !isMobilePlacement}<small class="focus-status" role="status">{focusLabel}{isRunning ? widgetMessage("widget.time.runningSuffix") : recordStartedAt !== null ? widgetMessage("widget.time.paused") : ""}</small>{/if}
      <div class="display {config.timerStyle}" style:font-size={`${config.timerFontSize}rem`}>
        {#if config.timerStyle === "circular-progress"}
          <svg width={radius * 2 + 18} height={radius * 2 + 18} viewBox={`0 0 ${radius * 2 + 18} ${radius * 2 + 18}`}><circle class="track" cx={radius + 9} cy={radius + 9} r={radius}></circle><circle class="progress" cx={radius + 9} cy={radius + 9} r={radius} style:stroke-dasharray={circumference} style:stroke-dashoffset={circumference * (1 - progress)}></circle>{#if !isMobilePlacement}<text x={radius + 9} y={radius + 12}>{formatTime(timeLeft)}</text>{/if}</svg>
          {#if isMobilePlacement}<span class="ring-time">{formatTime(timeLeft)}</span>{/if}
        {:else}{formatTime(timeLeft)}{/if}
      </div>
      <div class="controls">
        {#if isMobilePlacement}
          {#if isRunning}
            <button type="button" title={widgetMessage("widget.time.pause")} aria-label={widgetMessage("widget.time.pauseFocusTimer")} onclick={pauseTimer}><Pause size={19} /></button>
          {:else}
            <button type="button" title={widgetMessage("widget.time.startOrResume")} aria-label={widgetMessage("widget.time.startOrResumeFocusTimer")} onclick={startTimer}><Play size={19} /></button>
          {/if}
        {:else if classicDesktop}
          <button class="focus-primary" type="button" title={primaryLabel} aria-label={primaryLabel} onclick={() => isRunning ? pauseTimer() : startTimer()}>
            {#if isRunning}<Pause size={17} />{:else}<Play size={17} />{/if}
          </button>
        {:else}
          <button type="button" title={widgetMessage("widget.time.start")} aria-label={widgetMessage("widget.time.startFocusTimer")} disabled={isRunning} onclick={startTimer}><Play size={17} /></button>
          <button type="button" title={widgetMessage("widget.time.pause")} aria-label={widgetMessage("widget.time.pauseFocusTimer")} disabled={!isRunning} onclick={pauseTimer}><Pause size={17} /></button>
        {/if}
        <button type="button" title={widgetMessage("widget.time.stop")} aria-label={widgetMessage("widget.time.stopFocusTimer")} onclick={stopTimer}><Square size={isMobilePlacement ? 18 : 16} /></button>
        <button type="button" title={widgetMessage("widget.time.focusCenter")} aria-label={widgetMessage("widget.time.openFocusTimerSettings")} onclick={openCenter}><Settings size={isMobilePlacement ? 19 : 17} /></button>
      </div>
      {#if config.showFocusInfo}<small class="stats">{totalFocusTimes} {widgetMessage("widget.time.sessions")} {formatDuration(totalFocusTime)}</small>{/if}
    </div>
  </div>
{/if}

<style>
  .timer{position:relative;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;border-radius:12px;background-size:cover;background-position:center;color:var(--b3-theme-on-background)}.veil{position:absolute;inset:0;background:color-mix(in srgb,var(--b3-theme-background) 26%,transparent);backdrop-filter:blur(2px)}.content{position:relative;z-index:1;width:100%;height:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;padding:18px}.binding{max-width:78%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:0;border-radius:999px;padding:4px 10px;background:color-mix(in srgb,var(--b3-theme-primary) 14%,var(--b3-theme-surface));color:var(--b3-theme-primary);cursor:pointer}.display{font-weight:750;line-height:1;text-align:center}.display.classic{padding:9px 16px;border-radius:14px;background:color-mix(in srgb,var(--b3-theme-surface) 84%,transparent);color:var(--b3-theme-primary)}.display.modern{padding:9px 16px;border-radius:11px;background:color-mix(in srgb,#18202a 90%,transparent);color:#f4f7fb}.display.rounded{padding:10px 20px;border-radius:999px;background:color-mix(in srgb,var(--b3-theme-surface) 88%,transparent);color:var(--b3-theme-primary)}.display.digital-clock{padding:9px 15px;border-radius:10px;background:#101923;color:#55d8df;font-family:ui-monospace,monospace;letter-spacing:.05em}.display.circular-progress{background:transparent}.display svg{display:block;overflow:visible}.display circle{fill:none;stroke-width:7}.display .track{stroke:color-mix(in srgb,var(--b3-theme-surface) 72%,transparent)}.display .progress{stroke:var(--b3-theme-primary);stroke-linecap:round;transform:rotate(-90deg);transform-origin:center;transition:stroke-dashoffset .25s linear}.display text{fill:currentColor;text-anchor:middle;dominant-baseline:middle;font-size:16px}.controls{display:flex;gap:7px;opacity:0;transform:translateY(3px);transition:.18s}.timer:hover .controls,.timer:focus-within .controls,.timer.mobile .controls{opacity:1;transform:none}.controls button{display:grid;place-items:center;width:34px;height:34px;border:0;border-radius:50%;background:color-mix(in srgb,var(--b3-theme-surface) 82%,transparent);color:var(--b3-theme-primary);cursor:pointer}.timer.mobile .content{gap:6px;padding:12px}.timer.mobile .controls{gap:8px}.timer.mobile .controls button{width:48px;height:48px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.timer.mobile .controls button:active{background:color-mix(in srgb,var(--b3-theme-primary) 22%,var(--b3-theme-surface))}.controls button:disabled{opacity:.38;cursor:not-allowed}.stats{position:absolute;bottom:8px;border-radius:999px;padding:4px 9px;background:color-mix(in srgb,var(--b3-theme-surface) 76%,transparent);color:var(--b3-theme-on-surface)}@container(max-height:210px){.stats{display:none}.content{gap:4px}.controls{opacity:1}}@media(prefers-reduced-motion:reduce){.controls,.display .progress{transition:none}}
  .timer.mobile .display {
    position: relative;
    background: var(--b3-theme-background, Canvas);
    color: color-mix(in srgb, var(--b3-theme-on-background, CanvasText) 78%, var(--b3-theme-primary, LinkText));
  }

  .timer.mobile .ring-time {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }

  .timer.mobile .controls button {
    background: var(--b3-theme-background, Canvas);
    color: var(--b3-theme-on-background, CanvasText);
  }

  @container (max-width: 210px) {
    .timer.mobile .content {
      gap: 4px;
      padding: 5px 4px;
    }

    .timer.mobile .binding {
      padding-block: 1px;
      font-size: 11px;
    }

    .timer.mobile .display {
      padding: 4px 8px;
      font-size: clamp(20px, 16cqw, 30px) !important;
    }

    .timer.mobile .display.circular-progress {
      padding: 0;
    }

    .timer.mobile .display svg {
      width: 46px;
      height: 46px;
    }

    .timer.mobile .controls {
      gap: 6px;
    }

    .timer.mobile .controls button {
      width: 44px;
      height: 44px;
      flex: 0 0 44px;
    }

    .timer.mobile .stats {
      display: none;
    }
  }
</style>
