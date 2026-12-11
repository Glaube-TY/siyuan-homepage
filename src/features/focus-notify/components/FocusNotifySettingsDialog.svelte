<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import { onMount } from "svelte";
  import { showMessage } from "siyuan";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import NotificationTargetSelector from "@/features/notification-center/components/NotificationTargetSelector.svelte";
  import { createDefaultFocusNotifySettings } from "../constants";
  import { loadFocusNotifySettings, saveFocusNotifySettings } from "../focus-notify-settings-store";
  import type { FocusNotifySettings } from "../types";
    const { t: uiText } = useI18n();

  interface Props { advancedEnabled: boolean; onClose?: () => void; }
  let { advancedEnabled, onClose }: Props = $props();
  let settings = $state<FocusNotifySettings>(createDefaultFocusNotifySettings());
  let loading = $state(true);
  let saving = $state(false);
  let loadError = $state<string | null>(null);
  const disabled = $derived(!advancedEnabled || loading || saving || loadError !== null);

  async function reload(): Promise<void> {
    loading = true;
    loadError = null;
    try {
      settings = await loadFocusNotifySettings();
    } catch (error) {
      loadError = error instanceof Error ? error.message : uiText("notifications.business.couldNotLoadFocusTimerNotificationsCheckTheSettingsFile");
    } finally {
      loading = false;
    }
  }

  async function save(): Promise<void> {
    if (loading || loadError) return;
    if (settings.rules.some((rule) => rule.enabled && rule.deliveryTargets.length === 0)) {
      showMessage(uiText("notifications.business.selectAtLeastOneChannelForEachEnabledFocusRule"), 5000, "error");
      return;
    }
    saving = true;
    try {
      settings = await saveFocusNotifySettings(settings);
      showMessage(uiText("notifications.business.focusTimerNotificationSettingsSaved"));
      onClose?.();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : uiText("notifications.business.couldNotSaveFocusTimerNotifications"), 5000, "error");
    } finally {
      saving = false;
    }
  }

  onMount(() => { void reload(); });
</script>

<div class="shp-focus-notification-settings-dialog">
  <div class="shp-focus-notification-dialog-header"><h3>{uiText("notifications.business.focusTimerNotifications")}</h3><p>{uiText("notifications.business.focusTimerWidgetsShareCompletionNotificationsSessionsAndStatisticsUse")}</p></div>
  <div class="shp-focus-notification-dialog-body">
    {#if loadError}<div class="shp-focus-notification-load-error"><span>{uiText("notifications.business.couldNotLoadFocusTimerNotificationsSavedSettingsWereKept")}<br />{loadError}</span><button type="button" class="b3-button b3-button--text" disabled={loading} onclick={() => void reload()}>{uiText("mobile.reload")}</button></div>{:else if loading}<div class="shp-focus-notification-loading">{uiText("notifications.business.loadingFocusTimerNotificationSettings")}</div>{/if}
    <SettingSection title={uiText("notifications.business.general")}>
      <SettingRow title={uiText("notifications.business.enableFocusTimerNotifications")} description={uiText("notifications.business.sendNotificationsWhenFocusSessionsOrBreaksEnd")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.enabled} {disabled} /></SettingRow>
    </SettingSection>
    <SettingSection title={uiText("notifications.business.focusSessions")}>
      <SettingRow title={uiText("notifications.center.enable")} description={uiText("notifications.business.sendAfterSavingACompletedFocusSession")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.rules[0].enabled} {disabled} /></SettingRow>
      <SettingRow title={uiText("notifications.business.notificationTitle")} description={uiText("notifications.business.titleShownWhenAFocusSessionEnds")}><input class="b3-text-field control-lg" bind:value={settings.rules[0].title} {disabled} /></SettingRow>
      <NotificationTargetSelector bind:value={settings.rules[0].deliveryTargets} {disabled} />
    </SettingSection>
    <SettingSection title={uiText("notifications.business.breaks")}>
      <SettingRow title={uiText("notifications.center.enable")} description={uiText("notifications.business.sendWhenAnAutomaticBreakEnds")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.rules[1].enabled} {disabled} /></SettingRow>
      <SettingRow title={uiText("notifications.business.notificationTitle")} description={uiText("notifications.business.titleShownWhenABreakEnds")}><input class="b3-text-field control-lg" bind:value={settings.rules[1].title} {disabled} /></SettingRow>
      <NotificationTargetSelector bind:value={settings.rules[1].deliveryTargets} {disabled} />
    </SettingSection>
    {#if !advancedEnabled}<p class="shp-focus-notification-locked">{uiText("notifications.business.vipMembershipIsRequiredYourSettingsAreKeptDetail")}</p>{/if}
  </div>
  <div class="shp-focus-notification-dialog-footer"><button type="button" class="b3-button b3-button--cancel" onclick={onClose}>{uiText("common.cancel")}</button><button type="button" class="b3-button b3-button--text" {disabled} onclick={save}>{saving ? uiText("settings.save.working") : uiText("notifications.business.saveFocusTimerNotifications")}</button></div>
</div>

<style>
  .shp-focus-notification-settings-dialog { flex: 1 1 auto; width: 100%; min-width: 0; height: 100%; min-height: 0; box-sizing: border-box; overflow: hidden; display: flex; flex-direction: column; }
  .shp-focus-notification-dialog-header { flex: 0 0 auto; padding: 16px 16px 12px; }
  .shp-focus-notification-dialog-body { flex: 1 1 auto; min-width: 0; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 0 16px 16px; box-sizing: border-box; }
  .shp-focus-notification-dialog-header h3, .shp-focus-notification-dialog-header p, .shp-focus-notification-locked { margin: 0; }
  .shp-focus-notification-dialog-header p, .shp-focus-notification-locked { color: var(--b3-theme-on-surface); font-size: 12px; line-height: 1.5; }
  .shp-focus-notification-dialog-footer { flex: 0 0 auto; display: flex; justify-content: flex-end; align-items: center; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--b3-border-color); background: var(--b3-theme-background); }
  .shp-focus-notification-load-error { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; padding: 10px 12px; border-radius: 8px; color: var(--b3-theme-error); background: var(--b3-theme-surface); font-size: 12px; line-height: 1.5; }
  .shp-focus-notification-loading { margin-bottom: 12px; color: var(--b3-theme-on-surface); font-size: 12px; }
  @media (max-width: 600px) { .shp-focus-notification-dialog-header { padding: 12px 12px 10px; } .shp-focus-notification-dialog-body { padding: 0 12px 12px; } .shp-focus-notification-dialog-footer { padding: 10px 12px; } .shp-focus-notification-load-error { align-items: stretch; flex-direction: column; } }
</style>
