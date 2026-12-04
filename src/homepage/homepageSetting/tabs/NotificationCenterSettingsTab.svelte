<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { showMessage } from "siyuan";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import DesktopNotificationSettings from "@/features/notification-center/components/DesktopNotificationSettings.svelte";
  import MobileNotificationSettings from "@/features/notification-center/components/MobileNotificationSettings.svelte";
  import ExternalNotificationSettings from "@/features/notification-center/components/ExternalNotificationSettings.svelte";
  import NotificationDeliveryHistory from "@/features/notification-center/components/NotificationDeliveryHistory.svelte";
  import {
    DEFAULT_NOTIFICATION_CENTER_SETTINGS,
    NOTIFICATION_CENTER_HISTORY_CHANGED_EVENT,
    NOTIFICATION_CENTER_MOBILE_PLANS_CHANGED_EVENT,
    NOTIFICATION_RULES_CHANGED_EVENT,
    deleteNotificationRule,
    getMobilePlanRuntimeStatus,
    isMobileNotificationRuntime,
    loadNotificationCenterSettings,
    loadCurrentDeviceMobilePlans,
    loadRecentNotificationDeliveries,
    listNotificationRules,
    notificationCenter,
    saveNotificationCenterSettings,
  } from "@/features/notification-center";
  import type { MobilePlanRuntimeStatus, NotificationCenterSettings, NotificationDeliveryHistoryRecord, NotificationRule } from "@/features/notification-center/types";
  import type { NotificationCenterSubTab } from "../notificationCenterTabs";
  interface Props { plugin: any; advancedEnabled: boolean; activeSubTab: NotificationCenterSubTab; }
  let { advancedEnabled, activeSubTab }: Props = $props();
  let settings = $state<NotificationCenterSettings>(structuredClone(DEFAULT_NOTIFICATION_CENTER_SETTINGS));
  let history = $state<NotificationDeliveryHistoryRecord[]>([]);
  let rules = $state<NotificationRule[]>([]);
  let mobileStatus = $state<MobilePlanRuntimeStatus>({ planCount: 0 });
  let loadingSettings = $state(false);
  let saving = $state(false);
  let settingsLoadError = $state<string | null>(null);
  let historyLoadError = $state<string | null>(null);
  let mobilePlanLoadError = $state<string | null>(null);
  let accessGeneration = 0;
  const disabled = $derived(!advancedEnabled || loadingSettings || saving || settingsLoadError !== null);
  function errorMessage(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
  }
  async function refreshHistory(): Promise<void> {
    if (!advancedEnabled) return;
    const generation = accessGeneration;
    try {
      const loaded = await loadRecentNotificationDeliveries(30);
      if (advancedEnabled && generation === accessGeneration) {
        history = loaded;
        historyLoadError = null;
      }
    } catch (error) {
      if (advancedEnabled && generation === accessGeneration) historyLoadError = errorMessage(error, "通知历史加载失败，请检查历史数据文件。");
    }
  }
  async function refreshRules(): Promise<void> {
    if (advancedEnabled) rules = await listNotificationRules();
  }
  async function removeRule(rule: NotificationRule): Promise<void> {
    try { await deleteNotificationRule(rule.ruleId, rule.revision); await refreshRules(); }
    catch (error) { showMessage(errorMessage(error, "通知规则删除失败。"), 5000, "error"); }
  }
  async function loadMobilePlans(): Promise<void> {
    if (!advancedEnabled) return;
    const generation = accessGeneration;
    if (!isMobileNotificationRuntime()) {
      if (generation === accessGeneration) {
        mobileStatus = { planCount: 0 };
        mobilePlanLoadError = null;
      }
      return;
    }
    try {
      const planFile = await loadCurrentDeviceMobilePlans();
      const runtime = getMobilePlanRuntimeStatus();
      const plans = Object.values(planFile.plans).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
      if (advancedEnabled && generation === accessGeneration) {
        mobileStatus = { ...runtime, planCount: plans.length, nextScheduledAt: plans[0]?.scheduledAt ?? runtime.nextScheduledAt };
        mobilePlanLoadError = null;
      }
    } catch (error) {
      if (advancedEnabled && generation === accessGeneration) {
        mobileStatus = { planCount: 0 };
        mobilePlanLoadError = errorMessage(error, "移动计划加载失败，请检查当前设备计划文件。");
      }
    }
  }
  function clearPageDrafts(): void {
    accessGeneration += 1;
    settings = structuredClone(DEFAULT_NOTIFICATION_CENTER_SETTINGS);
    history = [];
    rules = [];
    mobileStatus = { planCount: 0 };
    loadingSettings = false;
    saving = false;
    settingsLoadError = null;
    historyLoadError = null;
    mobilePlanLoadError = null;
  }
  async function reload(): Promise<void> {
    if (!advancedEnabled) return;
    const generation = ++accessGeneration;
    settingsLoadError = null;
    loadingSettings = true;
    try {
      const loaded = await loadNotificationCenterSettings();
      if (advancedEnabled && generation === accessGeneration) settings = loaded;
    } catch (error) {
      if (advancedEnabled && generation === accessGeneration) settingsLoadError = errorMessage(error, "通知中心设置加载失败，请检查设置数据文件。");
    } finally {
      if (generation === accessGeneration) loadingSettings = false;
    }
    if (!advancedEnabled || generation !== accessGeneration) return;
    await refreshHistory();
    await refreshRules();
    if (!advancedEnabled || generation !== accessGeneration) return;
    await loadMobilePlans();
  }
  async function save(): Promise<boolean> { saving = true; try { const saved = await saveNotificationCenterSettings(settings); if (advancedEnabled) settings = saved; showMessage("通知中心设置已保存。"); return true; } catch (error) { showMessage(error instanceof Error ? error.message : "通知中心设置保存失败。", 5000, "error"); return false; } finally { saving = false; } }
  async function test(kind: "desktop" | "mobile" | "external", channelId?: string): Promise<void> { if (!await save()) return; const result = kind === "desktop" ? await notificationCenter.testDesktop() : kind === "mobile" ? await notificationCenter.testMobile() : await notificationCenter.testExternalChannel(channelId ?? ""); showMessage(result.ok ? "测试通知已发送。" : (result.errors[0]?.message ?? "测试通知失败。"), 5000, result.ok ? "info" : "error"); }
  async function reconcile(): Promise<void> { try { mobileStatus = await notificationCenter.reconcileMobilePlans(); mobilePlanLoadError = null; showMessage(mobileStatus.lastError ?? "移动通知计划已完成对账。", 5000, mobileStatus.lastError ? "error" : "info"); } catch (error) { mobileStatus = getMobilePlanRuntimeStatus(); mobilePlanLoadError = errorMessage(error, "计划对账失败。"); showMessage(mobilePlanLoadError, 5000, "error"); } }
  async function clearPlans(): Promise<void> { try { mobileStatus = await notificationCenter.clearCurrentDeviceMobilePlans(); mobilePlanLoadError = null; showMessage(mobileStatus.lastError ?? "当前设备移动通知计划已清理。", 5000, mobileStatus.lastError ? "error" : "info"); } catch (error) { mobilePlanLoadError = errorMessage(error, "计划清理失败。"); showMessage(mobilePlanLoadError, 5000, "error"); } }
  onMount(() => {
    const handleHistoryChanged = () => { if (advancedEnabled) void refreshHistory(); };
    const handleRulesChanged = () => { if (advancedEnabled) void refreshRules(); };
    const refreshMobile = () => { if (advancedEnabled && isMobileNotificationRuntime()) mobileStatus = getMobilePlanRuntimeStatus(); };
    window.addEventListener(NOTIFICATION_CENTER_HISTORY_CHANGED_EVENT, handleHistoryChanged);
    window.addEventListener(NOTIFICATION_CENTER_MOBILE_PLANS_CHANGED_EVENT, refreshMobile);
    window.addEventListener(NOTIFICATION_RULES_CHANGED_EVENT, handleRulesChanged);
    return () => {
      window.removeEventListener(NOTIFICATION_CENTER_HISTORY_CHANGED_EVENT, handleHistoryChanged);
      window.removeEventListener(NOTIFICATION_CENTER_MOBILE_PLANS_CHANGED_EVENT, refreshMobile);
      window.removeEventListener(NOTIFICATION_RULES_CHANGED_EVENT, handleRulesChanged);
    };
  });
  $effect(() => {
    if (advancedEnabled) untrack(() => void reload());
    else untrack(clearPageDrafts);
  });
</script>

<div class="shp-notification-page">
  {#if !advancedEnabled}
    <SettingSection title="通知中心状态">
      <SettingRow title="通知中心" premium description="通知设置、规则、历史和移动计划数据均会原样保留">
        <span class="shp-notification-status">当前不可用，请在「会员服务」中开通后使用。</span>
      </SettingRow>
    </SettingSection>
  {:else}
  <div class="shp-notification-page-header">
    <h2>通知中心</h2>
    <button type="button" class="b3-button shp-notification-action shp-notification-action--primary" {disabled} aria-busy={saving} onclick={save}>
      {saving ? "保存中…" : "保存设置"}
    </button>
  </div>
  {#if settingsLoadError}
    <SettingSection title="通知中心状态">
      {#if settingsLoadError}<SettingRow title="设置加载失败" description="通知中心设置未被覆盖"><span class="shp-notification-error">{settingsLoadError}</span></SettingRow>{/if}
    </SettingSection>
  {/if}
  {#if activeSubTab === "rules"}
    <div class="shp-rule-list">
      {#if rules.length === 0}<div class="shp-rule-empty">暂无通知规则</div>{/if}
      {#each rules as rule (rule.ruleId)}
        <article class="shp-rule-row"><div><strong>{rule.name}</strong><span>{rule.title}</span></div><time>{rule.enabled ? "已启用" : "已停用"}</time><button type="button" class="b3-button b3-button--text" onclick={() => void removeRule(rule)}>删除</button></article>
      {/each}
    </div>
  {:else if activeSubTab === "desktop"}
    <DesktopNotificationSettings value={settings.desktop} {disabled} onChange={(desktop) => settings = { ...settings, desktop }} onTest={() => test("desktop")} />
  {:else if activeSubTab === "mobile"}
    <MobileNotificationSettings value={settings.mobile} status={mobileStatus} error={mobilePlanLoadError} {disabled} onChange={(mobile) => settings = { ...settings, mobile }} onTest={() => void test("mobile")} onReconcile={() => void reconcile()} onClear={() => void clearPlans()} />
  {:else if activeSubTab === "external"}
    <ExternalNotificationSettings value={settings.external} {disabled} onChange={(external) => settings = { ...settings, external }} onTest={(id) => void test("external", id)} />
  {:else if activeSubTab === "history"}
    <NotificationDeliveryHistory records={history} error={historyLoadError} />
  {/if}
  {/if}
</div>

<style>
  .shp-notification-page { display: grid; gap: 16px; padding: 4px; }
  .shp-notification-page-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .shp-notification-page-header h2 { margin: 0; }
  .shp-notification-page :global(.shp-notification-action) {
    min-height: 30px;
    padding: 4px 12px;
    border: 1px solid var(--b3-border-color, ButtonBorder);
    border-radius: 7px;
    background: var(--b3-theme-background, Canvas);
    box-shadow: none;
    color: var(--b3-theme-on-background, CanvasText);
    font-size: 13px;
    transition: background-color 150ms ease, border-color 150ms ease;
  }
  .shp-notification-page :global(.shp-notification-action:not(.shp-notification-action--primary):hover:not(:disabled)) {
    background: color-mix(in srgb, var(--b3-theme-primary, Highlight) 8%, var(--b3-theme-background, Canvas));
    border-color: color-mix(in srgb, var(--b3-theme-primary, Highlight) 36%, var(--b3-border-color, ButtonBorder));
  }
  .shp-notification-page :global(.shp-notification-action:focus-visible) {
    outline: 2px solid var(--b3-theme-primary, Highlight);
    outline-offset: 2px;
  }
  .shp-notification-page :global(.shp-notification-action:disabled) {
    opacity: .55;
    cursor: not-allowed;
  }
  .shp-notification-page .shp-notification-action--primary {
    min-height: 32px;
    border-color: var(--b3-theme-primary, Highlight);
    background: var(--b3-theme-primary, Highlight);
    color: var(--b3-theme-on-primary, HighlightText);
    font-weight: 600;
  }
  .shp-notification-page .shp-notification-action--primary:hover:not(:disabled) {
    background: color-mix(in srgb, var(--b3-theme-primary, Highlight) 88%, var(--b3-theme-on-background, CanvasText));
  }
  .shp-notification-page :global(.shp-notification-value-with-unit) {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--b3-theme-on-surface, CanvasText);
    font-size: 12px;
  }
  .shp-notification-status { color: var(--b3-theme-on-surface); font-size: 12px; line-height: 1.5; }
  .shp-notification-error { color: var(--b3-theme-error); font-size: 12px; line-height: 1.5; }
  .shp-rule-list { display: grid; border: 1px solid var(--b3-border-color); border-radius: 8px; overflow: hidden; }
  .shp-rule-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 12px; align-items: center; padding: 10px 12px; border-bottom: 1px solid var(--b3-border-color); }
  .shp-rule-row:last-child { border-bottom: 0; }
  .shp-rule-row div { display: grid; gap: 3px; min-width: 0; }
  .shp-rule-row span, .shp-rule-row time { color: var(--b3-theme-on-surface-light); font-size: 12px; }
  .shp-rule-empty { padding: 32px; text-align: center; color: var(--b3-theme-on-surface-light); }
  @media (max-width: 700px) { .shp-notification-page-header { align-items: flex-start; flex-direction: column; } }
</style>
