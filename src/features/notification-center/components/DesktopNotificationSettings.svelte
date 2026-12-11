<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import { onMount } from "svelte";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import type { NotificationCenterSettings } from "../types";
  import { getNotificationDeviceId, getDesktopNotificationPermission, isDesktopNotificationRuntime, type DesktopNotificationPermission } from "../notification-center-device";
    const { t: uiText } = useI18n();
  interface Props { value: NotificationCenterSettings["desktop"]; disabled?: boolean; onChange: (value: NotificationCenterSettings["desktop"]) => void; onTest: () => void | Promise<void>; }
  let { value, disabled = false, onChange, onTest }: Props = $props();
  const patch = (next: Partial<NotificationCenterSettings["desktop"]>) => onChange({ ...value, ...next });
  function permissionLabel(p: DesktopNotificationPermission): string {
    switch (p) {
      case "unsupported": return uiText("notifications.center.unsupported");
      case "default": return uiText("notifications.center.permissionRequired");
      case "granted": return uiText("notifications.center.allowed");
      case "denied": return uiText("notifications.center.denied");
      default: return uiText("widget.media.unknown");
    }
  }
  let permission = $state<DesktopNotificationPermission>("unknown");
  let runtimeAvailable = $state(false);
  const permissionStatus = $derived(permissionLabel(permission));
  function refreshPermission(): void {
    permission = getDesktopNotificationPermission();
    runtimeAvailable = isDesktopNotificationRuntime();
  }
  async function testDesktop(): Promise<void> {
    try {
      await onTest();
    } finally {
      refreshPermission();
    }
  }
  onMount(() => {
    refreshPermission();
    window.addEventListener("focus", refreshPermission);
    return () => window.removeEventListener("focus", refreshPermission);
  });
</script>
<SettingSection title={uiText("notifications.center.desktopNotifications")}>
  <SettingRow title={uiText("notifications.center.enableDesktopNotifications")}>
    <input type="checkbox" class="b3-switch fn__flex-center" checked={value.enabled} {disabled} onchange={(e) => patch({ enabled: e.currentTarget.checked })} />
  </SettingRow>
  <SettingRow title={uiText("notifications.center.notificationPermission")}>
    <div class="shp-notification-inline">
      <span class="shp-notification-status">{runtimeAvailable ? permissionStatus : uiText("notifications.center.unavailableInThisClient")}</span>
      <button type="button" class="b3-button shp-notification-action" disabled={disabled || !value.enabled || !runtimeAvailable} onclick={testDesktop}>{uiText("notifications.center.sendDesktopTest")}</button>
    </div>
  </SettingRow>
  <SettingRow title={uiText("notifications.center.displayDuration")}>
    <div class="shp-notification-value-with-unit">
      <input type="number" class="b3-text-field control-sm" aria-label={uiText("notifications.center.displayDurationMs")} min="1000" max="60000" value={value.timeoutMs} {disabled} onchange={(event) => patch({ timeoutMs: Number(event.currentTarget.value) })} />
      <span aria-hidden="true">{uiText("notifications.center.ms")}</span>
    </div>
  </SettingRow>
  <SettingRow title={uiText("notifications.center.maximumMessageLength")}>
    <input type="number" class="b3-text-field control-sm" min="50" max="5000" value={value.maxContentChars} {disabled} onchange={(e) => patch({ maxContentChars: Number(e.currentTarget.value) })} />
  </SettingRow>
  <SettingRow title={uiText("notifications.center.highlightErrorsAndUrgentMessages")}>
    <input type="checkbox" class="b3-switch fn__flex-center" checked={value.errorStyleForErrorLevel} {disabled} onchange={(e) => patch({ errorStyleForErrorLevel: e.currentTarget.checked })} />
  </SettingRow>
  <SettingRow title={uiText("notifications.center.currentDevice")}>
    <span class="shp-notification-device-id">{getNotificationDeviceId().slice(0, 20)}</span>
  </SettingRow>
</SettingSection>

<style>
  .shp-notification-inline { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
  .shp-notification-status, .shp-notification-device-id { color: var(--b3-theme-on-surface); font-size: 12px; overflow-wrap: anywhere; }
</style>
