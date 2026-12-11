<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import { mount, onMount } from "svelte";
  import { showMessage } from "siyuan";
  import { svelteDialog } from "@/libs/dialog";
  import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
  import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
  import { isCompactDesktopWidgetTheme } from "@/homepage/theme/widgetPresentation/runtime";
  import { subscribeWidgetPresentation } from "@/homepage/theme/widgetPresentation/runtime";
  import { subscribeSharedWidgetDataUpdated } from "../sharedLocalStorage/sharedWidgetDataEvents";
  import {
    currentHabitStreak, formatHabitDate, getHabitValue, habitProgress, isHabitDue, loadHabitTracker, setHabitValue,
    type HabitDefinition, type HabitLog,
  } from "@/features/habit-tracker/habit-tracker-store";
  import HabitTrackerDialog from "./HabitTrackerDialog.svelte";
  const { t: workspaceMessage } = useI18n();

  interface Props { plugin: any; contentTypeJson?: string; placement?: string }
  let { plugin, contentTypeJson = "{}", placement = "homepage" }: Props = $props();
  const mobile = $derived(placement === "mobile");
  const config = $derived((() => { try { const value = JSON.parse(contentTypeJson)?.data || {}; return { title: String(value.title || workspaceMessage("widget.habitTracker.title")), maxVisible: Math.max(2, Math.min(10, Number(value.maxVisible) || 5)) }; } catch { return { title: workspaceMessage("widget.habitTracker.title"), maxVisible: 5 }; } })());
  let habits = $state<HabitDefinition[]>([]);
  let logs = $state<HabitLog[]>([]);
  let loading = $state(true);
  let loadError = $state("");
  let advancedEnabled = $state(false);
  let root: HTMLDivElement;
  let classicDesktop = $state(false);
  const today = formatHabitDate();
  const due = $derived(habits.filter((habit) => isHabitDue(habit, new Date(`${today}T00:00:00`))).slice(0, config.maxVisible));
  const completed = $derived(due.filter((habit) => habitProgress(habit, getHabitValue(logs, habit.id, today)) >= 1).length);

  async function reload(): Promise<void> {
    if (!advancedEnabled) { loading = false; return; }
    loading = true;
    try { const data = await loadHabitTracker(); habits = data.habits.filter((habit) => !habit.archived); logs = data.logs; loadError = ""; }
    catch (error) { loadError = error instanceof Error ? error.message : workspaceMessage("workspaces.habits.couldNotReadHabitDataTheOriginal"); console.warn("[habit-tracker] load failed", error); }
    finally { loading = false; }
  }
  async function toggle(habit: HabitDefinition): Promise<void> {
    try {
      const current = getHabitValue(logs, habit.id, today);
      await setHabitValue(habit.id, today, habit.goalType === "check" ? (current >= 1 ? 0 : 1) : Math.min(habit.target, current + habit.step));
    } catch (error) { showMessage(error instanceof Error ? error.message : workspaceMessage("workspaces.habits.couldNotSaveCheckIn"), 4000, "error"); }
    await reload();
  }
  function openDetail(): void {
    if (!advancedEnabled) return;
    let ref: ReturnType<typeof svelteDialog>;
    ref = svelteDialog({ title: "", mobileCloseControl: "content", width: "calc(100vw - 32px)", height: "calc(100vh - 48px)", constructor: (container) => mount(HabitTrackerDialog, { target: container, props: { mobile, onClose: () => ref.close() } }) });
    ref.dialog.element.classList.add("habit-tracker-dialog-host");
  }
  onMount(() => {
    const enabled = () => { advancedEnabled = true; void reload(); };
    const disabled = () => { advancedEnabled = false; habits = []; logs = []; };
    window.addEventListener("homepage-advanced-ready", enabled);
    window.addEventListener("homepage-advanced-unavailable", disabled);
    const unsubscribe = subscribeSharedWidgetDataUpdated("habit-tracker", () => void reload());
    const unsubscribePresentation = !mobile ? subscribeWidgetPresentation(root, (context) => {
      classicDesktop = context.surface === "desktop-homepage" && isCompactDesktopWidgetTheme(context.themeId);
    }) : null;
    advancedEnabled = Boolean(plugin?.ADVANCED);
    void reload();
    return () => { window.removeEventListener("homepage-advanced-ready", enabled); window.removeEventListener("homepage-advanced-unavailable", disabled); unsubscribe(); unsubscribePresentation?.(); };
  });
</script>

<div class="habit-widget" class:mobile={mobile && advancedEnabled} bind:this={root} data-widget-part="root">
  {#if !advancedEnabled}
    <AdvancedFeatureLock compact title={workspaceMessage("widget.habitTracker.title")} subtitle={workspaceMessage("mobile.catalog.habitTracker")} icon="check" />
  {:else}
    <div class="widget-header">
      <WidgetSemanticTitle widgetType="habitTracker" configuredTitle={config.title} semanticLabel={workspaceMessage("widget.habitTracker.title")} fallbackIcon="confirm" />
    </div>
    {#if loadError}
      <div class="data-error" role="alert"><p>{loadError}</p><button class="manage" type="button" disabled={loading} onclick={reload}>{workspaceMessage("workspaces.habits.reload")}</button></div>
    {:else}
    <div class="habit-summary"><strong>{completed}<small> / {due.length}</small></strong><span>{workspaceMessage("workspaces.habits.completedToday")}</span></div>
    <div class="list">
      {#each due as habit (habit.id)}
        {@const value = getHabitValue(logs, habit.id, today)}
        {@const done = habitProgress(habit, value) >= 1}
        {@const streak = classicDesktop && done ? currentHabitStreak(habit, logs) : 0}
        <button class:done data-color={habit.color} type="button" aria-pressed={classicDesktop && habit.goalType === "check" ? done : undefined} onclick={() => toggle(habit)}>
          <i aria-hidden={classicDesktop ? "true" : undefined}>{done ? "✓" : ""}</i>
          <span>
            <strong>{habit.name}</strong>
            <em>{habit.goalType === "check" ? (done ? workspaceMessage("workspaces.habits.completed") : workspaceMessage("workspaces.habits.remaining")) : value + " / " + (habit.goalType === "duration" && habit.unit === "分钟" ? workspaceMessage("workspaces.habits.durationMinutes", { value1: habit.target }) : habit.target + " " + habit.unit)}</em>
          </span>
          {#if streak > 1}<small class="habit-streak">{workspaceMessage("workspaces.habits.streak")} {streak} {workspaceMessage("workspaces.habits.days")}</small>{/if}
          <b style:width={`${habitProgress(habit, value) * 100}%`}></b>
        </button>
      {:else}
        {#if !loading}<button class="empty" type="button" onclick={openDetail}>{habits.length ? workspaceMessage("workspaces.habits.noHabitsDueToday") : workspaceMessage("workspaces.habits.createFirstHabit")}</button>{/if}
      {/each}
    </div>
    {#if habits.length}<button class="manage" type="button" onclick={openDetail}>{workspaceMessage("workspaces.habits.manageHabits")}</button>{/if}
    {/if}
  {/if}
</div>

<style>
  .data-error{min-height:0;overflow:auto;font-size:12px;color:var(--b3-theme-on-surface);line-height:1.5}.data-error p{margin:0 0 8px}.manage:disabled{opacity:.5;cursor:default}
  .habit-widget{container-type:size;width:100%;height:100%;min-width:0;min-height:0;display:flex;flex-direction:column;gap:8px;padding:10px;box-sizing:border-box;overflow:hidden;color:var(--b3-theme-on-background)}.widget-header{min-width:0;min-height:22px;padding-right:34px;display:flex;align-items:center}.widget-header :global(.widget-title){min-width:0;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.habit-summary{position:static;display:flex;align-items:baseline;gap:7px;color:var(--b3-theme-on-surface);font-size:11px}.habit-summary strong{font-size:22px;line-height:1;color:var(--b3-theme-on-background)}.habit-summary small{font-size:12px;color:var(--b3-theme-on-surface)}.list{display:flex;min-height:0;overflow:auto;flex:1 1 auto;flex-direction:column;gap:6px}.list>button{position:relative;overflow:hidden;flex:0 0 auto;display:flex;align-items:center;gap:9px;text-align:left;border:0;border-radius:10px;padding:8px 10px;background:var(--b3-theme-surface);color:inherit;cursor:pointer}.list i{z-index:1;display:grid;place-items:center;flex:0 0 23px;width:23px;height:23px;border-radius:50%;border:1px solid color-mix(in srgb,var(--habit-color) 65%,var(--b3-border-color));font-style:normal}.list .done i{background:var(--habit-color);color:white}.list span{z-index:1;min-width:0;display:flex;flex:1;justify-content:space-between;gap:8px}.list strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.list em{font-size:11px;color:var(--b3-theme-on-surface);font-style:normal;white-space:nowrap}.list b{position:absolute;inset:auto auto 0 0;height:2px;background:var(--habit-color)}.empty{width:100%;min-height:72px;justify-content:center;text-align:center;color:var(--b3-theme-on-surface);cursor:pointer}.manage{flex:0 0 auto;align-self:flex-start;border:0;background:transparent;padding:3px 2px;color:var(--b3-theme-primary);font:inherit;font-size:12px;cursor:pointer}.manage:hover{text-decoration:underline}[data-color="blue"]{--habit-color:#4f86e8}[data-color="green"]{--habit-color:#34a66f}[data-color="amber"]{--habit-color:#d69a31}[data-color="violet"]{--habit-color:#8b6de0}[data-color="rose"]{--habit-color:#d9667d}[data-color="cyan"]{--habit-color:#2ba3ad}@container (max-width:260px){.list em{display:none}.list>button{padding-inline:8px}}@container (max-height:210px){.habit-widget{gap:5px;padding-block:8px}.habit-summary strong{font-size:18px}.list>button{padding-block:6px}.manage{font-size:11px}}
  .habit-widget.mobile {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: auto minmax(0, 1fr) auto;
    gap: 4px;
    padding: 6px 8px;
  }

  .mobile .widget-header {
    grid-area: 1 / 1;
    padding-right: 0;
  }

  .mobile .habit-summary {
    grid-area: 1 / 2;
    gap: 4px;
    white-space: nowrap;
  }

  .mobile .list,
  .mobile .data-error {
    grid-area: 2 / 1 / 3 / -1;
    gap: 4px;
  }

  .mobile .list > button {
    min-height: 44px;
    padding-block: 4px;
  }

  .mobile .list span {
    align-items: center;
  }

  .mobile .list strong {
    min-width: 0;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .mobile .manage {
    min-height: 44px;
    min-width: 44px;
    padding: 4px 6px;
    color: color-mix(in srgb, var(--b3-theme-on-background, CanvasText) 76%, var(--b3-theme-primary, LinkText));
    touch-action: manipulation;
  }

  .mobile > .manage {
    grid-area: 3 / 1 / 4 / -1;
    justify-self: start;
  }

  @container (max-width: 220px) {
    .mobile .habit-summary span {
      display: none;
    }
  }
</style>
