<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import NotificationTargetSelector from "@/features/notification-center/components/NotificationTargetSelector.svelte";
  import type { EnhancedDiaryNotifyRule } from "../types";
    const { t: uiText } = useI18n();
  interface Props { rule: EnhancedDiaryNotifyRule; disabled?: boolean; onDelete: () => void; }
  let { rule = $bindable(), disabled = false, onDelete }: Props = $props();
  const patch = (next: Partial<EnhancedDiaryNotifyRule>) => { rule = { ...rule, ...next }; };
  const labels: Record<EnhancedDiaryNotifyRule["type"], string> = {
    today_diary_missing: uiText("notifications.business.todaySDiaryIsMissing"), yesterday_review_missing: uiText("notifications.business.yesterdaySReviewIsIncomplete"), weekly_review_reminder: uiText("notifications.business.weeklyReviewReminder"),
    daily_review_due: uiText("notifications.business.dailyReviewDue"), monthly_review_due: uiText("notifications.business.monthlyReviewDue"), yearly_review_due: uiText("notifications.business.yearlyReviewDue"),
    unmigrated_tasks_digest: uiText("notifications.business.tasksToMigrate"), workspace_overdue_tasks_digest: uiText("notifications.business.overdueWorkspaceTasks"),
    stale_workspace_tasks_digest: uiText("notifications.business.inactiveWorkspaceTasks"), project_overdue_digest: uiText("notifications.business.projectsAtRiskOfMissingADeadline"),
    project_stale_digest: uiText("notifications.business.inactiveProjects"), project_completed_digest: uiText("notifications.business.completedProjectsToArchive"), project_weekly_digest: uiText("notifications.business.weeklyProjectProgress"),
  };
  const weekly = $derived(rule.type === "weekly_review_reminder" || rule.type === "project_weekly_digest");
  const staticMobile = $derived(rule.type === "weekly_review_reminder" || rule.type === "monthly_review_due" || rule.type === "yearly_review_due");
</script>
<div class="shp-notification-rule-card">
  <div class="shp-notification-rule-header"><strong>{labels[rule.type]}</strong><label><span>{uiText("notifications.center.enable")}</span><input type="checkbox" class="b3-switch fn__flex-center" checked={rule.enabled} {disabled} onchange={(e) => patch({ enabled: e.currentTarget.checked })} /></label></div>
  <SettingRow title={uiText("widget.media.title")} description={uiText("notifications.business.titleShownInTheNotification")}><input class="b3-text-field control-lg" value={rule.title} {disabled} onchange={(e) => patch({ title: e.currentTarget.value })} /></SettingRow>
  <SettingRow title={uiText("notifications.business.sendTime")} description={uiText("notifications.business.timeToCheckAndSendThisRuleEachDay")}><input type="time" class="b3-text-field control-sm" value={rule.time ?? "09:00"} {disabled} onchange={(e) => patch({ time: e.currentTarget.value })} /></SettingRow>
  {#if weekly}<SettingRow title={uiText("notifications.business.dayOfTheWeek")} description={uiText("notifications.business.dayToSendThisReminderEachWeek")}><select class="b3-text-field control-sm" value={rule.weekday ?? 5} {disabled} onchange={(e) => patch({ weekday: Number(e.currentTarget.value) })}><option value="0">{uiText("notifications.business.sun")}</option><option value="1">{uiText("notifications.business.mon")}</option><option value="2">{uiText("notifications.business.tue")}</option><option value="3">{uiText("notifications.business.wed")}</option><option value="4">{uiText("notifications.business.thu")}</option><option value="5">{uiText("notifications.business.fri")}</option><option value="6">{uiText("notifications.business.sat")}</option></select></SettingRow>{/if}
  {#if rule.type === "project_stale_digest" || rule.type === "stale_workspace_tasks_digest"}<SettingRow title={uiText("notifications.business.daysWithoutActivity")} description={uiText("notifications.business.includeAfterThisManyDays1365")}><input type="number" class="b3-text-field control-sm" min="1" max="365" value={rule.inactiveDaysThreshold ?? (rule.type === "project_stale_digest" ? 14 : 7)} {disabled} onchange={(e) => patch({ inactiveDaysThreshold: Number(e.currentTarget.value) })} /></SettingRow>{/if}
  <NotificationTargetSelector bind:value={rule.deliveryTargets} {disabled} showMobileRuntimeHint={!staticMobile} />
  <p class="shp-notification-rule-hint">{staticMobile ? uiText("notifications.business.fixedTimeReviewsAreScheduledOnThisPhoneInAdvance") : uiText("notifications.business.liveProjectAndTaskDigestsNeedSiyuanRunningNearTheir")}</p>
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
