<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import { onMount } from "svelte";
  import { showMessage } from "siyuan";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import {
    getHomepageEntitlementSnapshot,
    subscribeHomepageEntitlement,
  } from "@/features/entitlement/homepage-entitlement";
  import TaskNotifySettingsForm from "@/features/task-notify/components/TaskNotifySettingsForm.svelte";
  import EnhancedDiaryNotifyRuleEditor from "./EnhancedDiaryNotifyRuleEditor.svelte";
  import { DEFAULT_ENHANCED_DIARY_NOTIFY_SETTINGS } from "../constants";
  import { loadEnhancedDiaryNotifySettings, saveEnhancedDiaryNotifySettings } from "../enhanced-diary-notify-settings-store";
  import { createEnhancedDiaryNotifyRule, type EnhancedDiaryNotifyRuleType, type EnhancedDiaryNotifySettings } from "../types";
    const { t: uiText } = useI18n();

  type Category = "review" | "tasks" | "projects";
  let settings = $state<EnhancedDiaryNotifySettings>(structuredClone(DEFAULT_ENHANCED_DIARY_NOTIFY_SETTINGS));
  let reviewType = $state<EnhancedDiaryNotifyRuleType>("today_diary_missing");
  let taskType = $state<EnhancedDiaryNotifyRuleType>("unmigrated_tasks_digest");
  let projectType = $state<EnhancedDiaryNotifyRuleType>("project_overdue_digest");
  let loading = $state(true);
  let saving = $state(false);
  let loadError = $state<string | null>(null);
  let advancedEnabled = $state(getHomepageEntitlementSnapshot().advanced);
  const disabled = $derived(!advancedEnabled || loading || saving || loadError !== null);
  const categories: Record<EnhancedDiaryNotifyRuleType, Category> = {
    today_diary_missing: "review", yesterday_review_missing: "review", weekly_review_reminder: "review",
    daily_review_due: "review", monthly_review_due: "review", yearly_review_due: "review",
    unmigrated_tasks_digest: "tasks", workspace_overdue_tasks_digest: "tasks", stale_workspace_tasks_digest: "tasks",
    project_overdue_digest: "projects", project_stale_digest: "projects", project_completed_digest: "projects", project_weekly_digest: "projects",
  };
  async function reload(): Promise<void> {
    loading = true; loadError = null;
    try { settings = await loadEnhancedDiaryNotifySettings(); }
    catch (error) { loadError = error instanceof Error ? error.message : uiText("notifications.business.couldNotLoadEnhancedDiaryNotificationsCheckTheSettingsFile"); }
    finally { loading = false; }
  }
  function addRule(type: EnhancedDiaryNotifyRuleType): void {
    if ((type === "today_diary_missing" || type === "yesterday_review_missing") && settings.rules.some((rule) => rule.type === type)) {
      showMessage(uiText("notifications.business.thisDiaryReminderExistsEditTheExistingRule"), 3000, "info"); return;
    }
    settings.rules = [...settings.rules, createEnhancedDiaryNotifyRule(type)];
  }
  async function save(): Promise<void> {
    if (loading || loadError) return;
    if (settings.rules.some((rule) => rule.enabled && rule.deliveryTargets.length === 0)) {
      showMessage(uiText("notifications.business.selectAtLeastOneChannelForEachEnabledDiaryRule"), 5000, "error"); return;
    }
    saving = true;
    try { settings = await saveEnhancedDiaryNotifySettings(settings); showMessage(uiText("notifications.business.enhancedDiaryNotificationSettingsSaved")); }
    catch (error) { showMessage(error instanceof Error ? error.message : uiText("notifications.business.couldNotSaveSettingsDetail"), 5000, "error"); }
    finally { saving = false; }
  }
  onMount(() => {
    void reload();
    return subscribeHomepageEntitlement((snapshot) => {
      advancedEnabled = snapshot.advanced;
    });
  });
</script>

<div class="shp-notification-settings-panel">
  <div class="panel-header"><h3>{uiText("notifications.business.enhancedDiaryNotifications")}</h3><p>{uiText("notifications.business.taskAndDiaryNotificationSettingsAreStoredSeparately")}</p></div>

  <SettingSection title={uiText("notifications.business.item1TaskNotifications")}>
    <p class="section-note">{uiText("notifications.business.theseAreTheSharedSettingsForAllTaskNotifications")}</p>
    <TaskNotifySettingsForm {advancedEnabled} />
  </SettingSection>

  {#if loadError}<div class="load-error"><span>{uiText("notifications.business.couldNotLoadDiaryNotificationsSavedSettingsWereKept")}<br />{loadError}</span><button type="button" class="b3-button b3-button--text" disabled={loading} onclick={() => void reload()}>{uiText("mobile.reload")}</button></div>{:else if loading}<div class="loading">{uiText("notifications.business.loadingEnhancedDiaryNotifications")}</div>{/if}

  <SettingSection title={uiText("notifications.business.enhancedDiarySettings")}>
    <SettingRow title={uiText("notifications.business.enableEnhancedDiaryNotifications")} description={uiText("notifications.business.applyToDiaryReviewTaskCleanupAndProjectRules")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.enabled} {disabled} /></SettingRow>
    <SettingRow title={uiText("notifications.business.checkInterval")} description={uiText("notifications.business.timeBetweenDiaryChecksInMilliseconds")}><input type="number" class="b3-text-field control-sm" min="10000" max="3600000" bind:value={settings.scanIntervalMs} {disabled} /></SettingRow>
    <SettingRow title={uiText("notifications.business.retryWindow")} description={uiText("notifications.business.minutesAllowedToSendAMissedNotificationDetail")}><input type="number" class="b3-text-field control-sm" min="1" max="1440" bind:value={settings.catchUpWindowMinutes} {disabled} /></SettingRow>
    <SettingRow title={uiText("notifications.business.maximumItemsInDigestDetail")} description={uiText("notifications.business.maximumNumberOfItemsInEachDigestDetail")}><input type="number" class="b3-text-field control-sm" min="1" max="100" bind:value={settings.maxItemsPerMessage} {disabled} /></SettingRow>
    <SettingRow title={uiText("notifications.business.showProjectPath")} description={uiText("notifications.business.includeTheRootProjectPathInProjectDigests")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.includeProjectPath} {disabled} /></SettingRow>
    <SettingRow title={uiText("notifications.business.includeSiyuanLinks")} description={uiText("notifications.business.linkToTheDiaryEntryOrRootProject")}><input type="checkbox" class="b3-switch fn__flex-center" bind:checked={settings.includeSiyuanLink} {disabled} /></SettingRow>
  </SettingSection>

  <SettingSection title={uiText("notifications.business.item2DiaryAndReviews")}>
    <div class="add-row"><select class="b3-text-field control-md" bind:value={reviewType} {disabled}><option value="today_diary_missing">{uiText("notifications.business.todaySDiaryIsMissing")}</option><option value="yesterday_review_missing">{uiText("notifications.business.yesterdaySReviewIsIncomplete")}</option><option value="daily_review_due">{uiText("notifications.business.dailyReviewDue")}</option><option value="weekly_review_reminder">{uiText("notifications.business.weeklyReviewReminder")}</option><option value="monthly_review_due">{uiText("notifications.business.monthlyReviewDue")}</option><option value="yearly_review_due">{uiText("notifications.business.yearlyReviewDue")}</option></select><button type="button" class="b3-button b3-button--text" {disabled} onclick={() => addRule(reviewType)}>{uiText("notifications.business.addRule")}</button></div>
    <div class="rule-list">{#each settings.rules as rule, index (rule.id)}{#if categories[rule.type] === "review"}<EnhancedDiaryNotifyRuleEditor bind:rule={settings.rules[index]} {disabled} onDelete={() => settings.rules = settings.rules.filter((_, i) => i !== index)} />{/if}{/each}</div>
  </SettingSection>

  <SettingSection title={uiText("notifications.business.item3TaskCleanup")}>
    <p class="section-note">{uiText("notifications.business.coversDiaryTaskMigrationAndLeftoverWorkspaceTasksUseTask")}</p>
    <div class="add-row"><select class="b3-text-field control-md" bind:value={taskType} {disabled}><option value="unmigrated_tasks_digest">{uiText("notifications.business.tasksToMigrate")}</option><option value="workspace_overdue_tasks_digest">{uiText("notifications.business.overdueWorkspaceTasks")}</option><option value="stale_workspace_tasks_digest">{uiText("notifications.business.inactiveWorkspaceTasks")}</option></select><button type="button" class="b3-button b3-button--text" {disabled} onclick={() => addRule(taskType)}>{uiText("notifications.business.addRule")}</button></div>
    <div class="rule-list">{#each settings.rules as rule, index (rule.id)}{#if categories[rule.type] === "tasks"}<EnhancedDiaryNotifyRuleEditor bind:rule={settings.rules[index]} {disabled} onDelete={() => settings.rules = settings.rules.filter((_, i) => i !== index)} />{/if}{/each}</div>
  </SettingSection>

  <SettingSection title={uiText("notifications.business.item4ProjectProgress")}>
    <p class="section-note">{uiText("notifications.business.groupsRisksByActiveRootProjectLiveDigestsNeedSiyuan")}</p>
    <div class="add-row"><select class="b3-text-field control-md" bind:value={projectType} {disabled}><option value="project_overdue_digest">{uiText("notifications.business.projectsAtRiskOfMissingADeadline")}</option><option value="project_stale_digest">{uiText("notifications.business.inactiveProjects")}</option><option value="project_completed_digest">{uiText("notifications.business.completedProjectsToArchive")}</option><option value="project_weekly_digest">{uiText("notifications.business.weeklyProjectProgress")}</option></select><button type="button" class="b3-button b3-button--text" {disabled} onclick={() => addRule(projectType)}>{uiText("notifications.business.addRule")}</button></div>
    <div class="rule-list">{#each settings.rules as rule, index (rule.id)}{#if categories[rule.type] === "projects"}<EnhancedDiaryNotifyRuleEditor bind:rule={settings.rules[index]} {disabled} onDelete={() => settings.rules = settings.rules.filter((_, i) => i !== index)} />{/if}{/each}</div>
  </SettingSection>

  <SettingSection title={uiText("notifications.business.item5Maintenance")}><p class="section-note">{uiText("notifications.business.findTemplateProjectLinkAndIndexIssuesInTheEnhanced")}</p></SettingSection>
  {#if !advancedEnabled}<p class="locked">{uiText("notifications.business.vipMembershipIsRequiredYourSettingsAreKept")}</p>{/if}
  <div class="panel-footer"><button type="button" class="b3-button b3-button--text" {disabled} onclick={save}>{saving ? uiText("settings.save.working") : uiText("notifications.business.saveEnhancedDiaryNotifications")}</button></div>
</div>

<style>
  .shp-notification-settings-panel, .rule-list { display: grid; gap: 12px; min-width: 0; }
  .panel-header h3, .panel-header p, .section-note, .locked { margin: 0; }
  .panel-header p, .section-note, .locked, .loading { color: var(--b3-theme-on-surface); font-size: 12px; line-height: 1.5; }
  .add-row, .panel-footer { display: flex; justify-content: flex-end; align-items: center; gap: 8px; flex-wrap: wrap; }
  .load-error { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 8px; color: var(--b3-theme-error); background: var(--b3-theme-surface); font-size: 12px; line-height: 1.5; }
  @media (max-width: 600px) { .add-row, .load-error { align-items: stretch; flex-direction: column; } .add-row > :global(*) { width: 100%; } }
</style>
