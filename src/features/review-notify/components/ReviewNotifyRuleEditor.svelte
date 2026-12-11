<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import NotificationTargetSelector from "@/features/notification-center/components/NotificationTargetSelector.svelte";
  import type { ReviewNotifyRule } from "../types";
    const { t: uiText } = useI18n();

  interface Props { rule: ReviewNotifyRule; disabled?: boolean; onDelete: () => void; }
  let { rule = $bindable(), disabled = false, onDelete }: Props = $props();
  const patch = (next: Partial<ReviewNotifyRule>) => { rule = { ...rule, ...next }; };
  const labels: Record<ReviewNotifyRule["type"], string> = {
    today_digest: uiText("notifications.business.todaySReviewDigest"),
    overdue_digest: uiText("notifications.business.overdueReviewDigest"),
    tomorrow_digest: uiText("notifications.business.tomorrowSReviewDigest"),
    item_due_reminder: uiText("notifications.business.individualReviewReminder"),
  };
  const hints: Record<ReviewNotifyRule["type"], string> = {
    today_digest: uiText("notifications.business.todaySDigestCanBeScheduledOnThisPhoneIn"),
    tomorrow_digest: uiText("notifications.business.tomorrowSDigestCanBeScheduledOnThisPhoneIn"),
    overdue_digest: uiText("notifications.business.overdueDigestNeedsCurrentReviewDataKeepSiyuanRunningNear"),
    item_due_reminder: uiText("notifications.business.eachDueItemSendsASeparateReminder"),
  };
</script>

<div class="shp-notification-rule-card">
  <div class="shp-notification-rule-header"><strong>{labels[rule.type]}</strong><label><span>{uiText("notifications.center.enable")}</span><input type="checkbox" class="b3-switch fn__flex-center" checked={rule.enabled} {disabled} onchange={(event) => patch({ enabled: event.currentTarget.checked })} /></label></div>
  <SettingRow title={uiText("widget.media.title")} description={uiText("notifications.business.titleShownInTheNotification")}><input class="b3-text-field control-lg" value={rule.title} {disabled} onchange={(event) => patch({ title: event.currentTarget.value })} /></SettingRow>
  <SettingRow title={uiText("notifications.business.sendTime")} description={uiText("notifications.business.localTimeToCheckAndSendThisRuleEachDay")}><input type="time" class="b3-text-field control-sm" value={rule.time} {disabled} onchange={(event) => patch({ time: event.currentTarget.value })} /></SettingRow>
  <NotificationTargetSelector bind:value={rule.deliveryTargets} {disabled} showMobileRuntimeHint={rule.type === "overdue_digest"} />
  <p class="shp-notification-rule-hint">{hints[rule.type]}</p>
  {#if rule.type !== "overdue_digest" && rule.deliveryTargets.some((target) => target.kind === "mobile")}<p class="shp-notification-rule-hint">{uiText("notifications.business.ifYouFinishAReviewOnAnotherDeviceOpenSiyuan")}</p>{/if}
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
