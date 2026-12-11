<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import { onMount } from "svelte";
  import { showMessage } from "siyuan";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import ReviewNotifyRuleEditor from "./ReviewNotifyRuleEditor.svelte";
  import { DEFAULT_REVIEW_NOTIFY_SETTINGS } from "../constants";
  import { loadReviewNotifySettings, saveReviewNotifySettings } from "../review-notify-settings-store";
  import { createReviewNotifyRule, type ReviewNotifyRuleType, type ReviewNotifySettings } from "../types";
    const { t: uiText } = useI18n();

  interface Props { advancedEnabled: boolean; onClose?: () => void; }
  let { advancedEnabled, onClose }: Props = $props();
  let settings = $state<ReviewNotifySettings>(structuredClone(DEFAULT_REVIEW_NOTIFY_SETTINGS));
  let selectedType = $state<ReviewNotifyRuleType>("today_digest");
  let loading = $state(true);
  let saving = $state(false);
  let loadError = $state<string | null>(null);
  const disabled = $derived(!advancedEnabled || loading || saving || loadError !== null);

  async function reload(): Promise<void> {
    loading = true;
    loadError = null;
    try {
      settings = await loadReviewNotifySettings();
    } catch (error) {
      loadError = error instanceof Error ? error.message : uiText("notifications.business.couldNotLoadReviewNotificationsCheckTheSettingsFile");
    } finally {
      loading = false;
    }
  }

  function addRule(): void {
    if (selectedType !== "item_due_reminder" && settings.rules.some((rule) => rule.type === selectedType)) {
      showMessage(uiText("notifications.business.thisReviewNotificationRuleAlreadyExists"), 3000, "error");
      return;
    }
    settings.rules = [...settings.rules, createReviewNotifyRule(selectedType)];
  }

  async function save(): Promise<void> {
    if (loading || loadError) return;
    if (settings.rules.some((rule) => rule.enabled && rule.deliveryTargets.length === 0)) {
      showMessage(uiText("notifications.business.selectAtLeastOneChannelForEachEnabledReviewRule"), 5000, "error");
      return;
    }
    saving = true;
    try {
      settings = await saveReviewNotifySettings(settings);
      showMessage(uiText("notifications.business.reviewNotificationSettingsSaved"));
      onClose?.();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : uiText("notifications.business.couldNotSaveReviewNotificationSettings"), 5000, "error");
    } finally {
      saving = false;
    }
  }

  onMount(() => { void reload(); });
</script>

<div class="shp-notification-settings-dialog">
  <div class="shp-notification-dialog-header"><h3>{uiText("notifications.business.documentReviewNotifications")}</h3><p>{uiText("notifications.business.sharedRulesReadTheExistingReviewIndexReviewPlansAnd")}</p></div>
  <div class="shp-notification-dialog-body">
    {#if loadError}<div class="shp-notification-load-error"><span>{uiText("notifications.business.couldNotLoadReviewNotificationsSavedSettingsWereKept")}<br />{loadError}</span><button type="button" class="b3-button b3-button--text" disabled={loading} onclick={() => void reload()}>{uiText("mobile.reload")}</button></div>{:else if loading}<div class="shp-notification-loading">{uiText("notifications.business.loadingReviewNotificationSettings")}</div>{/if}
    <SettingSection title={uiText("notifications.business.general")}>
      <SettingRow title={uiText("notifications.business.enableReviewNotifications")} description={uiText("notifications.business.applyToAllDocumentReviewNotificationRules")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.enabled} {disabled} /></SettingRow>
      <SettingRow title={uiText("notifications.business.checkInterval")} description={uiText("notifications.business.timeBetweenReviewChecksInMilliseconds")}><input type="number" class="b3-text-field control-sm" min="10000" max="3600000" bind:value={settings.scanIntervalMs} {disabled} /></SettingRow>
      <SettingRow title={uiText("notifications.business.retryWindow")} description={uiText("notifications.business.minutesAllowedToSendAMissedNotificationDetail")}><input type="number" class="b3-text-field control-sm" min="1" max="1440" bind:value={settings.catchUpWindowMinutes} {disabled} /></SettingRow>
      <SettingRow title={uiText("notifications.business.maximumItemsInDigestDetail")} description={uiText("notifications.business.maximumNumberOfReviewItemsShownInEachDigest")}><input type="number" class="b3-text-field control-sm" min="1" max="100" bind:value={settings.maxItemsPerMessage} {disabled} /></SettingRow>
      <SettingRow title={uiText("notifications.business.includePaths")} description={uiText("notifications.business.showReviewItemPathsInTheMessage")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.includePath} {disabled} /></SettingRow>
      <SettingRow title={uiText("notifications.business.includeNotes")} description={uiText("notifications.business.showReviewNotesInTheMessage")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.includeNote} {disabled} /></SettingRow>
      <SettingRow title={uiText("notifications.business.includeSiyuanLinks")} description={uiText("notifications.business.openTheOriginalBlockFromTheReminder")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.includeSiyuanLink} {disabled} /></SettingRow>
    </SettingSection>
    <SettingSection title={uiText("settings.nav.notificationCenter.rules")}>
      <SettingRow title={uiText("notifications.business.newRule")} description={uiText("notifications.business.onlyOneRulePerDigestTypeYouCanCreateMultiple")}><div class="shp-notification-add-rule"><select class="b3-text-field control-md shp-notification-rule-type" bind:value={selectedType} {disabled}><option value="today_digest">{uiText("notifications.business.todaySReviewDigest")}</option><option value="overdue_digest">{uiText("notifications.business.overdueReviewDigest")}</option><option value="tomorrow_digest">{uiText("notifications.business.tomorrowSReviewDigest")}</option><option value="item_due_reminder">{uiText("notifications.business.individualReviewReminder")}</option></select><button type="button" class="b3-button b3-button--text shp-notification-add-button" {disabled} onclick={addRule}>{uiText("notifications.business.addRule")}</button></div></SettingRow>
      <div class="shp-notification-rule-list">{#each settings.rules as rule, index (rule.id)}<ReviewNotifyRuleEditor bind:rule={settings.rules[index]} {disabled} onDelete={() => settings.rules = settings.rules.filter((_, itemIndex) => itemIndex !== index)} />{/each}</div>
    </SettingSection>
    {#if !advancedEnabled}<p class="shp-notification-locked">{uiText("notifications.business.vipMembershipIsRequiredYourSettingsAreKeptDetail")}</p>{/if}
  </div>
  <div class="shp-notification-dialog-footer"><button type="button" class="b3-button b3-button--cancel" onclick={onClose}>{uiText("common.cancel")}</button><button type="button" class="b3-button b3-button--text" {disabled} onclick={save}>{saving ? uiText("settings.save.working") : uiText("notifications.business.saveReviewNotificationSettings")}</button></div>
</div>

<style>
  .shp-notification-settings-dialog { flex: 1 1 auto; width: 100%; min-width: 0; height: 100%; min-height: 0; box-sizing: border-box; overflow: hidden; display: flex; flex-direction: column; }
  .shp-notification-dialog-header { flex: 0 0 auto; padding: 16px 16px 12px; }
  .shp-notification-dialog-body { flex: 1 1 auto; min-width: 0; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 0 16px 16px; box-sizing: border-box; }
  .shp-notification-dialog-header h3, .shp-notification-dialog-header p, .shp-notification-locked { margin: 0; }
  .shp-notification-dialog-header p, .shp-notification-locked { color: var(--b3-theme-on-surface); font-size: 12px; line-height: 1.5; }
  .shp-notification-add-rule, .shp-notification-dialog-footer { display: flex; justify-content: flex-end; align-items: center; gap: 8px; flex-wrap: wrap; }
  .shp-notification-add-rule { min-width: 0; max-width: 100%; }
  .shp-notification-rule-type { max-width: 100%; box-sizing: border-box; }
  .shp-notification-rule-list { display: grid; gap: 10px; min-width: 0; }
  .shp-notification-dialog-footer { flex: 0 0 auto; padding: 12px 16px; border-top: 1px solid var(--b3-border-color); background: var(--b3-theme-background); }
  .shp-notification-load-error { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; padding: 10px 12px; border-radius: 8px; color: var(--b3-theme-error); background: var(--b3-theme-surface); font-size: 12px; line-height: 1.5; }
  .shp-notification-loading { margin-bottom: 12px; color: var(--b3-theme-on-surface); font-size: 12px; }
  @media (max-width: 600px) { .shp-notification-dialog-header { padding: 12px 12px 10px; } .shp-notification-dialog-body { padding: 0 12px 12px; } .shp-notification-dialog-footer { padding: 10px 12px; } .shp-notification-add-rule, .shp-notification-load-error { align-items: stretch; flex-direction: column; } .shp-notification-rule-type, .shp-notification-add-button { width: 100%; min-width: 0; } }
</style>
