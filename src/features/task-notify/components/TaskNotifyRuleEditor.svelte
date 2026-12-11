<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import NotificationTargetSelector from "@/features/notification-center/components/NotificationTargetSelector.svelte";
  import type { TaskNotifyRule } from "../types";
    const { t: uiText } = useI18n();
  interface Props { rule: TaskNotifyRule; disabled?: boolean; onDelete: () => void; }
  let { rule = $bindable(), disabled = false, onDelete }: Props = $props();
  const patch = (next: Partial<TaskNotifyRule>) => { rule = { ...rule, ...next }; };
  const labels: Record<TaskNotifyRule["type"], string> = { task_reminder: uiText("notifications.business.scheduledTaskReminder"), today_digest: uiText("notifications.business.todaySTaskDigest"), tomorrow_digest: uiText("notifications.business.tomorrowSTaskDigest"), overdue_digest: uiText("notifications.business.overdueTaskDigest"), priority_digest: uiText("notifications.business.highPriorityTaskDigest"), custom_filter_digest: uiText("notifications.business.filteredTaskDigest") };
</script>
<div class="shp-notification-rule-card">
  <div class="shp-notification-rule-header"><strong>{labels[rule.type]}</strong><label><span>{uiText("notifications.center.enable")}</span><input type="checkbox" class="b3-switch fn__flex-center" checked={rule.enabled} {disabled} onchange={(e) => patch({ enabled: e.currentTarget.checked })} /></label></div>
  <SettingRow title={uiText("widget.media.title")} description={uiText("notifications.business.titleShownInTheNotification")}><input class="b3-text-field control-lg" value={rule.title} {disabled} onchange={(e) => patch({ title: e.currentTarget.value })} /></SettingRow>
  {#if rule.type !== "task_reminder"}<SettingRow title={uiText("notifications.business.sendTime")} description={uiText("notifications.business.timeToGenerateTheDigestEachDay")}><input type="time" class="b3-text-field control-sm" value={rule.time ?? "09:00"} {disabled} onchange={(e) => patch({ time: e.currentTarget.value })} /></SettingRow>{/if}
  {#if rule.type === "priority_digest"}<SettingRow title={uiText("notifications.business.minimumPriority")} description={uiText("notifications.business.includeTasksAtOrAboveThisPriority")}><input type="number" class="b3-text-field control-sm" min="1" max="4" value={rule.priorityMin ?? 4} {disabled} onchange={(e) => patch({ priorityMin: Number(e.currentTarget.value) })} /></SettingRow>{/if}
  {#if rule.type === "custom_filter_digest"}<SettingRow title={uiText("notifications.business.filterExpression")} description={uiText("notifications.business.useTaskFilterSyntaxToSelectItemsForTheDigest")}><input class="b3-text-field control-lg" value={rule.customFilter ?? "not done"} {disabled} onchange={(e) => patch({ customFilter: e.currentTarget.value })} /></SettingRow>{/if}
  <NotificationTargetSelector bind:value={rule.deliveryTargets} {disabled} showMobileRuntimeHint={rule.type !== "task_reminder"} />
  <p class="shp-notification-rule-hint">{rule.type === "task_reminder" ? uiText("notifications.business.scheduledRemindersCanFireAfterSiyuanCloses") : uiText("notifications.business.keepSiyuanRunningNearTheScheduledTimeSoTheDigest")}</p>
  <div class="shp-notification-rule-footer"><button type="button" class="b3-button b3-button--cancel shp-notification-danger-button" {disabled} onclick={onDelete}>{uiText("notifications.business.deleteRule")}</button></div>
</div>

<style>
  .shp-notification-rule-card { width: 100%; min-width: 0; box-sizing: border-box; display: grid; gap: 6px; padding: 12px; border: 1px solid var(--b3-border-color); border-radius: 8px; }
  .shp-notification-rule-card .b3-text-field { max-width: 100%; box-sizing: border-box; }
  .shp-notification-rule-header, .shp-notification-rule-header label, .shp-notification-rule-footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .shp-notification-rule-header label { justify-content: flex-end; }
  .shp-notification-rule-hint { margin: 0; color: var(--b3-theme-on-surface); font-size: 12px; line-height: 1.5; }
  .shp-notification-rule-footer { justify-content: flex-end; }
  .shp-notification-danger-button { color: var(--b3-theme-error); }
</style>
