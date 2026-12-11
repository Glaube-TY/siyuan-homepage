<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import type { MobilePlanRuntimeStatus, NotificationCenterSettings } from "../types";
  import { getMobileNotificationPermissionStatus, getNotificationDeviceId, getNotificationDevicePlatform, isMobileNotificationRuntime } from "../notification-center-device";
    const { t: uiText, date } = useI18n();

  interface Props {
    value: NotificationCenterSettings["mobile"];
    status: MobilePlanRuntimeStatus;
    error?: string | null;
    reconcileError?: string | null;
    disabled?: boolean;
    planActionsDisabled?: boolean;
    onChange: (value: NotificationCenterSettings["mobile"]) => void;
    onCommit?: (value: NotificationCenterSettings["mobile"]) => void;
    onTest: () => void;
    onReconcile: () => void;
    onClear: () => void;
  }

  let {
    value,
    status,
    error = null,
    reconcileError = null,
    disabled = false,
    planActionsDisabled = false,
    onChange,
    onCommit,
    onTest,
    onReconcile,
    onClear,
  }: Props = $props();

  let planningHorizonDraft = $state("");
  let planningHorizonFocused = $state(false);
  const mobileRuntime = isMobileNotificationRuntime();
  const platform = getNotificationDevicePlatform();
  const permissionStatus = getMobileNotificationPermissionStatus(mobileRuntime);

  $effect(() => {
    const planningHorizonDays = value.planningHorizonDays;
    if (!planningHorizonFocused) planningHorizonDraft = String(planningHorizonDays);
  });

  function patch(next: Partial<NotificationCenterSettings["mobile"]>, commit = false): void {
    const updated = { ...value, ...next };
    onChange(updated);
    if (commit) onCommit?.(updated);
  }

  function platformLabel(value: string): string {
    switch (value) {
      case "android": return "Android";
      case "ios": return "iOS";
      case "harmony": return "Harmony";
      default: return uiText("notifications.center.platform.desktop");
    }
  }

  function commitPlanningHorizonDraft(): void {
    const text = planningHorizonDraft.trim();
    const parsed = Number(text);
    if (text === "" || !Number.isInteger(parsed) || parsed < 1 || parsed > 90) {
      planningHorizonDraft = String(value.planningHorizonDays);
      return;
    }
    planningHorizonDraft = String(parsed);
    if (parsed !== value.planningHorizonDays) patch({ planningHorizonDays: parsed }, true);
  }

  function finishPlanningHorizonEdit(): void {
    commitPlanningHorizonDraft();
    planningHorizonFocused = false;
  }
</script>

<div class="shp-mobile-notify-settings">
  <section class="shp-mobile-notify-card">
    <h2>{uiText("notifications.center.mobileNotifications")}</h2>

    <label class="shp-mobile-notify-row shp-mobile-notify-switch-row">
      <span class="shp-mobile-notify-copy">
        <strong>{uiText("notifications.center.enableMobileNotifications")}</strong>
        <small>{uiText("notifications.center.registerLocalNotificationsOnThisPhone")}</small>
      </span>
      <input type="checkbox" class="b3-switch fn__flex-center" checked={value.enabled} {disabled} onchange={(event) => patch({ enabled: event.currentTarget.checked }, true)} />
    </label>

    <div class="shp-mobile-notify-row">
      <span class="shp-mobile-notify-copy">
        <strong>{uiText("notifications.center.currentPlatform")}</strong>
        <small>{uiText("notifications.center.notificationRuntimeOnThisDevice")}</small>
      </span>
      <span class="shp-mobile-notify-platform">{platformLabel(platform)}</span>
    </div>

    <div class="shp-mobile-notify-permission">
      <div class="shp-mobile-notify-row">
        <span class="shp-mobile-notify-copy"><strong>{uiText("notifications.center.systemNotificationPermission")}</strong></span>
        <span class="shp-mobile-notify-permission-label" data-state={permissionStatus.state}>{permissionStatus.label}</span>
      </div>
      <p class="shp-mobile-notify-hint">{permissionStatus.guidance}</p>
    </div>

    <label class="shp-mobile-notify-field-row">
      <span class="shp-mobile-notify-copy">
        <strong>{uiText("notifications.center.displayDurationDetail")}</strong>
        <small>{uiText("notifications.center.keepSystemNotificationsVisible")}</small>
      </span>
      <select class="shp-mobile-notify-field" value={value.timeoutType} {disabled} onchange={(event) => patch({ timeoutType: event.currentTarget.value as "default" | "never" }, true)}>
        <option value="default">{uiText("settings.default")}</option>
        <option value="never">{uiText("notifications.center.persistent")}</option>
      </select>
    </label>

    <label class="shp-mobile-notify-field-row">
      <span class="shp-mobile-notify-copy">
        <strong>{uiText("notifications.center.daysToPlanAhead")}</strong>
        <small>{uiText("notifications.center.scheduleFixedRemindersWithinThisTimeRange")}</small>
      </span>
      <input
        type="number"
        class="shp-mobile-notify-field"
        min="1"
        max="90"
        step="1"
        value={planningHorizonDraft}
        {disabled}
        onfocus={() => planningHorizonFocused = true}
        oninput={(event) => planningHorizonDraft = event.currentTarget.value}
        onchange={commitPlanningHorizonDraft}
        onblur={finishPlanningHorizonEdit}
      />
    </label>
  </section>

  <section class="shp-mobile-notify-card">
    <h2>{uiText("notifications.center.plansOnThisDeviceDetail")}</h2>

    <dl class="shp-mobile-notify-summary">
      <div><dt>{uiText("notifications.center.registeredDetail")}</dt><dd>{status.planCount}</dd></div>
      <div><dt>{uiText("notifications.center.nextDetail")}</dt><dd>{status.nextScheduledAt ? date(new Date(status.nextScheduledAt), { dateStyle: "medium", timeStyle: "short" }) : uiText("widget.tasks.none")}</dd></div>
      <div><dt>{uiText("notifications.center.lastRefreshedDetail")}</dt><dd>{status.lastReconciledAt ? date(new Date(status.lastReconciledAt), { dateStyle: "medium", timeStyle: "short" }) : uiText("notifications.center.notYet")}</dd></div>
      {#if status.lastClearResult}
        <div><dt>{uiText("notifications.center.lastCleanup")}</dt><dd>{uiText("notifications.center.cleared")} {status.lastClearResult.clearedCount}{uiText("notifications.center.keptAfterFailure")} {status.lastClearResult.retainedFailureCount}</dd></div>
      {/if}
    </dl>

    {#if !mobileRuntime}
      <div class="shp-mobile-notify-warning">{uiText("notifications.center.openSiyuanOnYourPhoneToRegisterPlans")}</div>
    {/if}
    {#if error}
      <div class="shp-mobile-notify-error">{uiText("notifications.center.planFileIsInvalidAndWasKeptBackUpPlugin")}<br />{error}</div>
    {:else if reconcileError || status.lastError}
      <div class="shp-mobile-notify-warning">{reconcileError ?? status.lastError}</div>
    {/if}

    <p class="shp-mobile-notify-hint">{uiText("notifications.center.openSiyuanOnYourPhoneOnceFixedRemindersCanFire")}</p>

    <div class="shp-mobile-notify-actions">
      <button type="button" class="shp-mobile-notify-action shp-mobile-notify-action--test" disabled={disabled || !value.enabled || !mobileRuntime} onclick={onTest}>{uiText("notifications.center.sendTest")}</button>
      <div class="shp-mobile-notify-action-pair">
        <button type="button" class="shp-mobile-notify-action shp-mobile-notify-action--secondary" disabled={disabled || planActionsDisabled || !mobileRuntime} onclick={onReconcile}>{uiText("notifications.center.rebuildPlans")}</button>
        <button type="button" class="shp-mobile-notify-action shp-mobile-notify-action--danger" disabled={disabled || planActionsDisabled || !mobileRuntime} onclick={onClear}>{uiText("notifications.center.clearPlans")}</button>
      </div>
    </div>
  </section>

  <section class="shp-mobile-notify-card">
    <h2>{uiText("notifications.center.currentDevice")}</h2>
    <div class="shp-mobile-notify-device">
      <div><span>{uiText("notifications.center.platform")}</span><strong>{platformLabel(platform)}</strong></div>
      <div><span>{uiText("settings.deviceId")}</span><strong>{getNotificationDeviceId()}</strong></div>
    </div>
  </section>
</div>

<style>
  .shp-mobile-notify-settings {
    width: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .shp-mobile-notify-card {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 13px;
    box-sizing: border-box;
    border: 1px solid var(--b3-border-color);
    border-radius: 8px;
    background: var(--b3-theme-surface);
  }

  .shp-mobile-notify-card h2 {
    margin: 0;
    color: var(--b3-theme-on-surface);
    font-size: 15px;
    line-height: 1.4;
  }

  .shp-mobile-notify-row {
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
  }

  .shp-mobile-notify-switch-row {
    cursor: pointer;
  }

  .shp-mobile-notify-copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .shp-mobile-notify-copy strong {
    color: var(--b3-theme-on-surface);
    font-size: 14px;
    line-height: 1.4;
  }

  .shp-mobile-notify-copy small,
  .shp-mobile-notify-hint {
    color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
    font-size: 12px;
    line-height: 1.45;
  }

  .shp-mobile-notify-platform {
    color: var(--b3-theme-on-surface);
    font-size: 13px;
    white-space: nowrap;
  }

  .shp-mobile-notify-permission {
    display: grid;
    min-width: 0;
    gap: 6px;
  }

  .shp-mobile-notify-permission-label {
    padding: 4px 8px;
    border: 1px solid var(--b3-border-color);
    border-radius: 999px;
    background: var(--b3-theme-background);
    color: var(--b3-theme-on-background);
    font-size: 12px;
  }

  .shp-mobile-notify-field-row {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .shp-mobile-notify-field {
    width: 100%;
    max-width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 0 12px;
    box-sizing: border-box;
    border: 1px solid var(--b3-border-color);
    border-radius: 8px;
    background: var(--b3-theme-background);
    color: var(--b3-theme-on-background);
    font-family: inherit;
    font-size: 16px;
  }

  .shp-mobile-notify-field:focus {
    border-color: var(--b3-theme-primary);
  }

  .shp-mobile-notify-summary {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
  }

  .shp-mobile-notify-summary > div {
    min-width: 0;
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .shp-mobile-notify-summary dt {
    flex: 0 0 68px;
    color: var(--b3-theme-on-surface-light);
    font-size: 12px;
    line-height: 1.5;
  }

  .shp-mobile-notify-summary dd {
    min-width: 0;
    margin: 0;
    color: var(--b3-theme-on-surface);
    font-size: 13px;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .shp-mobile-notify-error,
  .shp-mobile-notify-warning {
    padding: 9px 10px;
    border-radius: 6px;
    font-size: 12px;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .shp-mobile-notify-error {
    color: var(--b3-theme-error);
    background: color-mix(in srgb, var(--b3-theme-error) 8%, transparent);
  }

  .shp-mobile-notify-warning {
    color: var(--b3-theme-on-surface);
    background: var(--b3-theme-background);
  }

  .shp-mobile-notify-hint {
    margin: 0;
  }

  .shp-mobile-notify-actions {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .shp-mobile-notify-action {
    min-width: 0;
    min-height: 44px;
    padding: 0 14px;
    border: 1px solid;
    border-radius: 8px;
    font-family: inherit;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.25;
    cursor: pointer;
    touch-action: manipulation;
  }

  .shp-mobile-notify-action:disabled {
    cursor: default;
    opacity: 0.48;
  }

  .shp-mobile-notify-action--test {
    width: 100%;
    border-color: var(--b3-theme-primary);
    background: var(--b3-theme-primary);
    color: var(--b3-theme-on-primary);
  }

  .shp-mobile-notify-action--secondary {
    border-color: var(--b3-border-color);
    background: var(--b3-theme-background);
    color: var(--b3-theme-on-background);
  }

  .shp-mobile-notify-action--danger {
    border-color: color-mix(in srgb, var(--b3-theme-error) 42%, var(--b3-border-color));
    background: color-mix(in srgb, var(--b3-theme-error) 6%, var(--b3-theme-background));
    color: var(--b3-theme-error);
  }

  .shp-mobile-notify-action-pair {
    min-width: 0;
    display: flex;
    gap: 8px;
  }

  .shp-mobile-notify-action-pair .shp-mobile-notify-action {
    flex: 1 1 0;
  }

  .shp-mobile-notify-device {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .shp-mobile-notify-device > div {
    min-width: 0;
    display: grid;
    grid-template-columns: 68px minmax(0, 1fr);
    align-items: start;
    gap: 12px;
  }

  .shp-mobile-notify-device span {
    color: var(--b3-theme-on-surface-light);
    font-size: 12px;
    line-height: 1.5;
  }

  .shp-mobile-notify-device strong {
    min-width: 0;
    color: var(--b3-theme-on-surface);
    font-size: 13px;
    font-weight: 500;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  @media (max-width: 360px) {
    .shp-mobile-notify-card { padding: 12px; }
    .shp-mobile-notify-action-pair .shp-mobile-notify-action { padding-right: 8px; padding-left: 8px; font-size: 12px; }
  }

  @media (orientation: landscape) and (max-height: 520px) {
    .shp-mobile-notify-card { gap: 10px; }
  }
</style>
