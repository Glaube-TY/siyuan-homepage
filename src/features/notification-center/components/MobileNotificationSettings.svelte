<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import type { MobilePlanRuntimeStatus, NotificationCenterSettings } from "../types";
  import { getNotificationDeviceId, getNotificationDevicePlatform, isMobileNotificationRuntime } from "../notification-center-device";
    const { t: uiText, date } = useI18n();
  interface Props { value: NotificationCenterSettings["mobile"]; status: MobilePlanRuntimeStatus; error?: string | null; reconcileError?: string | null; disabled?: boolean; planActionsDisabled?: boolean; onChange: (value: NotificationCenterSettings["mobile"]) => void; onCommit?: (value: NotificationCenterSettings["mobile"]) => void; onTest: () => void; onReconcile: () => void; onClear: () => void; }
  let { value, status, error = null, reconcileError = null, disabled = false, planActionsDisabled = false, onChange, onCommit, onTest, onReconcile, onClear }: Props = $props();
  const patch = (next: Partial<NotificationCenterSettings["mobile"]>, commit = false) => {
    const updated = { ...value, ...next };
    onChange(updated);
    if (commit) onCommit?.(updated);
  };
  const mobileRuntime = isMobileNotificationRuntime();
  const platform = getNotificationDevicePlatform();
</script>
<SettingSection title={uiText("notifications.center.mobileNotifications")}>
  <SettingRow title={uiText("notifications.center.enableMobileNotifications")}>
    <input type="checkbox" class="b3-switch fn__flex-center" checked={value.enabled} {disabled} onchange={(e) => patch({ enabled: e.currentTarget.checked }, true)} />
  </SettingRow>
  <SettingRow title={uiText("notifications.center.currentPlatform")}>
    <span class="shp-notification-status">{platform === "desktop" ? uiText("notifications.center.platform.desktop") : platform}</span>
  </SettingRow>
  <SettingRow title={uiText("notifications.center.displayDurationDetail")}>
    <select class="b3-text-field control-md" value={value.timeoutType} {disabled} onchange={(e) => patch({ timeoutType: e.currentTarget.value as "default" | "never" }, true)}><option value="default">{uiText("settings.default")}</option><option value="never">{uiText("notifications.center.persistent")}</option></select>
  </SettingRow>
  <SettingRow title={uiText("notifications.center.daysToPlanAhead")}>
    <input type="number" class="b3-text-field control-sm" min="1" max="90" value={value.planningHorizonDays} {disabled} oninput={(e) => patch({ planningHorizonDays: Number(e.currentTarget.value) })} onchange={(e) => patch({ planningHorizonDays: Number(e.currentTarget.value) }, true)} />
  </SettingRow>
  <SettingRow title={uiText("notifications.center.planStatus")}>
    <div class="shp-notification-plan-summary">
      <span>{uiText("notifications.center.registered")}{status.planCount}</span>
      <span>{uiText("notifications.center.next")}{status.nextScheduledAt ? date(new Date(status.nextScheduledAt), { dateStyle: "medium", timeStyle: "short" }) : uiText("widget.tasks.none")}</span>
      <span>{uiText("notifications.center.lastRefreshed")}{status.lastReconciledAt ? date(new Date(status.lastReconciledAt), { dateStyle: "medium", timeStyle: "short" }) : uiText("notifications.center.notYet")}</span>
      {#if status.lastClearResult}<span>{uiText("notifications.center.lastCleanupCleared")} {status.lastClearResult.clearedCount}{uiText("notifications.center.keptAfterFailure")} {status.lastClearResult.retainedFailureCount}</span>{/if}
    </div>
  </SettingRow>
  {#if !mobileRuntime}<p class="shp-notification-hint">{uiText("notifications.center.openSiyuanOnYourPhoneToRegisterPlans")}</p>{/if}
  {#if error}<p class="shp-notification-error">{uiText("notifications.center.planFileIsInvalidAndWasKeptBackUpPlugin")}<br />{error}</p>{:else if reconcileError}<p class="shp-notification-error">{reconcileError}</p>{:else if status.lastError}<p class="shp-notification-error">{status.lastError}</p>{/if}
  <p class="shp-notification-hint">{uiText("notifications.center.openSiyuanOnYourPhoneOnceToRegisterPlansScheduled")}</p>
  <SettingRow title={uiText("notifications.center.plansOnThisDevice")} description={uiText("notifications.center.rebuildRegistersPlansOnThePhoneClearingAffectsThisDevice")}>
    <div class="shp-notification-plan-actions">
      <button type="button" class="b3-button shp-notification-action" disabled={disabled || !value.enabled || !mobileRuntime} onclick={onTest}>{uiText("notifications.center.test")}</button>
      <button type="button" class="b3-button shp-notification-action" disabled={disabled || planActionsDisabled || !mobileRuntime} onclick={onReconcile}>{uiText("notifications.center.rebuildPlans")}</button>
      <button type="button" class="b3-button b3-button--cancel shp-notification-danger-button" disabled={disabled || planActionsDisabled || !mobileRuntime} onclick={onClear}>{uiText("notifications.center.clearPlans")}</button>
    </div>
  </SettingRow>
  <SettingRow title={uiText("notifications.center.currentDevice")}>
    <span class="shp-notification-device-id">{getNotificationDeviceId().slice(0, 20)}</span>
  </SettingRow>
</SettingSection>

<style>
  .shp-notification-plan-summary { display: grid; justify-items: end; gap: 4px; color: var(--b3-theme-on-surface); font-size: 12px; line-height: 1.5; }
  .shp-notification-plan-actions { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
  .shp-notification-status, .shp-notification-device-id, .shp-notification-hint { color: var(--b3-theme-on-surface); font-size: 12px; }
  .shp-notification-device-id { overflow-wrap: anywhere; }
  .shp-notification-hint, .shp-notification-error { margin: 0; line-height: 1.5; }
  .shp-notification-error { color: var(--b3-theme-error); font-size: 12px; }
  .shp-notification-danger-button { color: var(--b3-theme-error); }
  @media (max-width: 480px) { .shp-notification-plan-summary { justify-items: start; } .shp-notification-plan-actions { justify-content: flex-start; } }
</style>
