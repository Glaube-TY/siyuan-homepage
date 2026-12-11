<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import { onMount } from "svelte";
  import { showMessage } from "siyuan";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import TaskNotifyRuleEditor from "./TaskNotifyRuleEditor.svelte";
  import { DEFAULT_TASK_NOTIFY_SETTINGS, TASK_NOTIFY_SETTINGS_CHANGED_EVENT } from "../constants";
  import { loadTaskNotifySettings, saveTaskNotifySettings } from "../task-notify-settings-store";
  import { createTaskNotifyRule, type TaskNotifyRuleType, type TaskNotifySettings } from "../types";
    const { t: uiText } = useI18n();

  interface Props { advancedEnabled: boolean; onSaved?: () => void; }
  let { advancedEnabled, onSaved }: Props = $props();
  let settings = $state<TaskNotifySettings>(structuredClone(DEFAULT_TASK_NOTIFY_SETTINGS));
  let selectedType = $state<TaskNotifyRuleType>("task_reminder");
  let loading = $state(true);
  let saving = $state(false);
  let loadError = $state<string | null>(null);
  const singletonTypes = new Set<TaskNotifyRuleType>(["task_reminder", "today_digest", "tomorrow_digest", "overdue_digest", "priority_digest"]);
  const disabled = $derived(!advancedEnabled || loading || saving || loadError !== null);
  const hasRuleType = (type: TaskNotifyRuleType) => settings.rules.some((rule) => rule.type === type);
  const canAddSelectedType = $derived(!singletonTypes.has(selectedType) || !hasRuleType(selectedType));

  function assertUniqueRuleIds(next: TaskNotifySettings): void {
    const ids = new Set<string>();
    for (const rule of next.rules) {
      if (ids.has(rule.id)) throw new Error(uiText("notifications.business.duplicateTaskRuleIdBackUpTheSettingsFileBefore", { value1: String(rule.id) }));
      ids.add(rule.id);
    }
  }

  function addRule(): void {
    if (singletonTypes.has(selectedType) && hasRuleType(selectedType)) {
      showMessage(uiText("notifications.business.thisRuleExistsEditTheExistingRule"), 3000, "info");
      return;
    }
    let nextRule = createTaskNotifyRule(selectedType);
    for (let attempt = 0; settings.rules.some((rule) => rule.id === nextRule.id) && attempt < 5; attempt += 1) {
      nextRule = createTaskNotifyRule(selectedType);
    }
    if (settings.rules.some((rule) => rule.id === nextRule.id)) {
      showMessage(uiText("notifications.business.couldNotCreateAUniqueRuleIdTryAgain"), 5000, "error");
      return;
    }
    settings.rules = [...settings.rules, nextRule];
  }

  async function reload(): Promise<void> {
    loading = true;
    loadError = null;
    try {
      const loaded = await loadTaskNotifySettings();
      assertUniqueRuleIds(loaded);
      settings = loaded;
    }
    catch (error) { loadError = error instanceof Error ? error.message : uiText("notifications.business.couldNotLoadTaskNotificationsCheckTheSettingsFile"); }
    finally { loading = false; }
  }
  async function save(): Promise<void> {
    if (loading || loadError) return;
    if (settings.rules.some((rule) => rule.enabled && rule.deliveryTargets.length === 0)) {
      showMessage(uiText("notifications.business.selectAtLeastOneChannelForEachEnabledTaskRule"), 5000, "error"); return;
    }
    saving = true;
    try { settings = await saveTaskNotifySettings(settings); showMessage(uiText("notifications.business.taskNotificationSettingsSaved")); onSaved?.(); }
    catch (error) { showMessage(error instanceof Error ? error.message : uiText("notifications.business.couldNotSaveSettingsDetail"), 5000, "error"); }
    finally { saving = false; }
  }
  onMount(() => {
    const handleChanged = () => { if (!saving) void reload(); };
    window.addEventListener(TASK_NOTIFY_SETTINGS_CHANGED_EVENT, handleChanged);
    void reload();
    return () => window.removeEventListener(TASK_NOTIFY_SETTINGS_CHANGED_EVENT, handleChanged);
  });
</script>

<div class="task-notify-form">
  {#if loadError}<div class="shp-notification-load-error"><span>{uiText("notifications.business.couldNotLoadTaskNotificationsSavedSettingsWereKept")}<br />{loadError}</span><button type="button" class="b3-button b3-button--text" disabled={loading} onclick={() => void reload()}>{uiText("mobile.reload")}</button></div>{:else if loading}<div class="shp-notification-loading">{uiText("notifications.business.loadingTaskNotificationSettings")}</div>{/if}
  <SettingSection title={uiText("notifications.business.general")}>
    <SettingRow title={uiText("notifications.business.enableTaskNotifications")} description={uiText("notifications.business.applyToAllTaskNotificationRules")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.enabled} {disabled} /></SettingRow>
    <SettingRow title={uiText("notifications.business.checkInterval")} description={uiText("notifications.business.timeBetweenTaskChecksInMilliseconds")}><input type="number" class="b3-text-field control-sm" min="10000" max="3600000" bind:value={settings.scanIntervalMs} {disabled} /></SettingRow>
    <SettingRow title={uiText("notifications.business.retryWindow")} description={uiText("notifications.business.minutesAllowedToSendAMissedNotificationDetail")}><input type="number" class="b3-text-field control-sm" min="1" max="1440" bind:value={settings.catchUpWindowMinutes} {disabled} /></SettingRow>
    <SettingRow title={uiText("notifications.business.maximumTasksInDigest")} description={uiText("notifications.business.maximumNumberOfTasksShownInEachDigest")}><input type="number" class="b3-text-field control-sm" min="1" max="100" bind:value={settings.maxTasksPerMessage} {disabled} /></SettingRow>
    <SettingRow title={uiText("notifications.business.includeSourcePaths")} description={uiText("notifications.business.showTaskSourcePathsInTheMessage")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.includeSourcePath} {disabled} /></SettingRow>
    <SettingRow title={uiText("notifications.business.includeSiyuanLinks")} description={uiText("notifications.business.addALinkToOpenSiyuan")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.includeSiyuanLink} {disabled} /></SettingRow>
  </SettingSection>
  <SettingSection title={uiText("settings.nav.notificationCenter.rules")}>
    <SettingRow title={uiText("notifications.business.newRule")} description={uiText("notifications.business.theseRulesApplyToAllTaskWidgets")}><div class="shp-notification-add-rule"><select class="b3-text-field control-md" bind:value={selectedType} {disabled}><option value="task_reminder" disabled={hasRuleType("task_reminder")}>{uiText("notifications.business.scheduledTaskReminderDetail")}</option><option value="today_digest" disabled={hasRuleType("today_digest")}>{uiText("notifications.business.todaySTaskDigest")}</option><option value="tomorrow_digest" disabled={hasRuleType("tomorrow_digest")}>{uiText("notifications.business.tomorrowSTaskDigest")}</option><option value="overdue_digest" disabled={hasRuleType("overdue_digest")}>{uiText("notifications.business.overdueTaskDigest")}</option><option value="priority_digest" disabled={hasRuleType("priority_digest")}>{uiText("notifications.business.highPriorityTaskDigestDetail")}</option><option value="custom_filter_digest">{uiText("notifications.business.filteredTaskDigest")}</option></select><button type="button" class="b3-button b3-button--text" disabled={disabled || !canAddSelectedType} onclick={addRule}>{uiText("notifications.business.addRule")}</button></div></SettingRow>
    {#if !canAddSelectedType}<p class="shp-notification-rule-exists">{uiText("notifications.business.thisRuleExistsEditTheExistingRule")}</p>{/if}
    <div class="shp-notification-rule-list">{#each settings.rules as rule, index (rule.id)}<TaskNotifyRuleEditor bind:rule={settings.rules[index]} {disabled} onDelete={() => settings.rules = settings.rules.filter((_, i) => i !== index)} />{/each}</div>
  </SettingSection>
  {#if !advancedEnabled}<p class="shp-notification-locked">{uiText("notifications.business.vipMembershipIsRequiredYourSettingsAreKeptDetail")}</p>{/if}
  <div class="form-footer"><button type="button" class="b3-button b3-button--text" {disabled} onclick={save}>{saving ? uiText("settings.save.working") : uiText("notifications.business.saveTaskNotificationSettings")}</button></div>
</div>

<style>
  .task-notify-form, .shp-notification-rule-list { display: grid; gap: 10px; min-width: 0; }
  .shp-notification-add-rule, .form-footer { display: flex; justify-content: flex-end; align-items: center; gap: 8px; flex-wrap: wrap; }
  .shp-notification-load-error { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 8px; color: var(--b3-theme-error); background: var(--b3-theme-surface); font-size: 12px; line-height: 1.5; }
  .shp-notification-loading, .shp-notification-locked { margin: 0; color: var(--b3-theme-on-surface); font-size: 12px; }
  .shp-notification-rule-exists { margin: 0; color: var(--b3-theme-on-surface); font-size: 12px; text-align: right; }
  @media (max-width: 600px) { .shp-notification-add-rule, .shp-notification-load-error { align-items: stretch; flex-direction: column; } .shp-notification-add-rule > :global(*) { width: 100%; } }
</style>
