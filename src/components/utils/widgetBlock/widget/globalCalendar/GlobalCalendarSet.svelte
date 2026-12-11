<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import type { GlobalCalendarConfig } from "@/features/global-calendar/global-calendar-types";
  import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
  const { t: workspaceMessage } = useI18n();

  interface Props { config?: GlobalCalendarConfig; advancedEnabled?: boolean }
  let { config = $bindable(), advancedEnabled = false }: Props = $props();
</script>

{#if !advancedEnabled}
  <AdvancedFeatureLock title={workspaceMessage("widget.globalCalendar.title")} subtitle={workspaceMessage("mobile.catalog.globalCalendar")} icon="calendar" compact />
{:else}
<SettingSection title={workspaceMessage("workspaces.calendar.calendarDisplay")}>
  <SettingRow title={workspaceMessage("widget.latestDocs.settings.title")}>
    <input class="control-lg" type="text" bind:value={config.title} />
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.calendar.weekStartsOn")}>
    <select class="control-md" bind:value={config.weekStartsOn}>
      <option value={1}>{workspaceMessage("workspaces.calendar.monday")}</option>
      <option value={0}>{workspaceMessage("workspaces.calendar.sunday")}</option>
    </select>
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.calendar.showDaysFromAdjacentMonths")}>
    <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={config.showAdjacentDays} />
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.calendar.showDailyEntryCount")}>
    <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={config.showEventCount} />
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.calendar.dailyPreviewLimit")}>
    <input class="control-sm" type="number" min="1" max="8" bind:value={config.maxPreviewEvents} />
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.calendar.defaultDetailedView")}>
    <select class="control-md" bind:value={config.defaultDetailView}>
      <option value="month">{workspaceMessage("workspaces.calendar.month")}</option>
      <option value="week">{workspaceMessage("workspaces.calendar.weekView")}</option>
      <option value="day">{workspaceMessage("workspaces.calendar.dayView")}</option>
      <option value="year">{workspaceMessage("workspaces.calendar.yearView")}</option>
      <option value="agenda">{workspaceMessage("workspaces.calendar.events")}</option>
    </select>
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.calendar.taskCardColors")}>
    <select class="control-md" bind:value={config.taskColorMode}>
      <option value="theme">{workspaceMessage("mobile.followTheme")}</option>
      <option value="gradient">{workspaceMessage("workspaces.calendar.colorGradient")}</option>
      <option value="priority">{workspaceMessage("workspaces.calendar.byPriority")}</option>
      <option value="urgency">{workspaceMessage("workspaces.calendar.byDueDate")}</option>
    </select>
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.calendar.firstHourShown")}>
    <input class="control-sm" type="number" min="0" max="22" bind:value={config.workdayStart} />
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.calendar.lastHourShown")}>
    <input class="control-sm" type="number" min="1" max="23" bind:value={config.workdayEnd} />
  </SettingRow>
</SettingSection>

<SettingSection title={workspaceMessage("settings.source")}>
  <SettingRow title={workspaceMessage("widget.time.task")}>
    <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={config.sources.tasks} />
  </SettingRow>
  <SettingRow title={workspaceMessage("widget.enhancedDiary.title")}>
    <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={config.sources.diary} />
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.calendar.anniversariesAndCountdowns")}>
    <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={config.sources.countdown} />
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.calendar.customEventsAndClasses")}>
    <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={config.sources.schedule} />
  </SettingRow>
</SettingSection>
{/if}
