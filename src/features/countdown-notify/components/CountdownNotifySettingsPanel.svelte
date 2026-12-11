<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import { onMount } from "svelte";
  import { showMessage } from "siyuan";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import CountdownIconButton from "@/features/countdown-center/components/CountdownIconButton.svelte";
  import { collectCountdownTags } from "@/components/utils/widgetBlock/widget/countdown/countdownQuery";
  import type {
    CountdownCategoryRecord,
    CountdownEventRecord,
  } from "@/components/utils/widgetBlock/widget/countdown/countdownTypes";
  import CountdownNotifyRuleEditor from "./CountdownNotifyRuleEditor.svelte";
  import {
    COUNTDOWN_NOTIFY_SETTINGS_CHANGED_EVENT,
    DEFAULT_COUNTDOWN_NOTIFY_SETTINGS,
  } from "../constants";
  import {
    loadCountdownNotifySettings,
    saveCountdownNotifySettings,
  } from "../countdown-notify-settings-store";
  import {
    createCountdownNotifyRule,
    type CountdownNotifyRuleType,
    type CountdownNotifySettings,
  } from "../types";
    const { t: uiText } = useI18n();
  interface Props {
    events: CountdownEventRecord[];
    categories: CountdownCategoryRecord[];
    onLoaded?: (settings: CountdownNotifySettings) => void;
  }
  let { events, categories, onLoaded }: Props = $props();
  let settings = $state<CountdownNotifySettings>(
    structuredClone(DEFAULT_COUNTDOWN_NOTIFY_SETTINGS),
  );
  let selectedType = $state<CountdownNotifyRuleType>("today_events");
  let loading = $state(true);
  let saving = $state(false);
  let error = $state<string | null>(null);
  const tags = $derived(collectCountdownTags(events));
  const todayRuleExists = $derived(
    settings.rules.some((rule) => rule.type === "today_events"),
  );
  function addRule(): void {
    if (selectedType === "today_events" && todayRuleExists) {
      showMessage(uiText("notifications.business.ruleForTodaySEventsExistsEditTheExistingRule"), 5000, "error");
      return;
    }
    let rule = createCountdownNotifyRule(selectedType);
    while (settings.rules.some((item) => item.id === rule.id))
      rule = createCountdownNotifyRule(selectedType);
    settings.rules = [...settings.rules, rule];
  }
  async function reload() {
    loading = true;
    error = null;
    try {
      settings = await loadCountdownNotifySettings();
      onLoaded?.(settings);
    } catch (value) {
      error = value instanceof Error ? value.message : uiText("notifications.business.couldNotLoadAnniversaryNotifications");
    } finally {
      loading = false;
    }
  }
  async function save() {
    if (loading || error) return;
    if (
      settings.rules.some(
        (rule) => rule.enabled && !rule.deliveryTargets.length,
      )
    ) {
      showMessage(uiText("notifications.business.selectAtLeastOneChannelForEachEnabledRule"), 5000, "error");
      return;
    }
    saving = true;
    try {
      settings = await saveCountdownNotifySettings(settings);
      onLoaded?.(settings);
      showMessage(uiText("notifications.business.anniversaryNotificationSettingsSaved"));
    } catch (value) {
      showMessage(
        value instanceof Error ? value.message : uiText("notifications.business.couldNotSaveSettings"),
        5000,
        "error",
      );
    } finally {
      saving = false;
    }
  }
  onMount(() => {
    const handleSettingsChanged = () => {
      if (!saving) void reload();
    };
    void reload();
    window.addEventListener(
      COUNTDOWN_NOTIFY_SETTINGS_CHANGED_EVENT,
      handleSettingsChanged,
    );
    return () =>
      window.removeEventListener(
        COUNTDOWN_NOTIFY_SETTINGS_CHANGED_EVENT,
        handleSettingsChanged,
      );
  });
</script>

<div class="shp-countdown-notify-panel">
  {#if error}<div class="shp-countdown-notify-error">
      <span>{uiText("notifications.business.couldNotLoadNotificationsSavedSettingsWereKept")}<br />{error}</span
      ><CountdownIconButton
        name="refresh"
        label={uiText("notifications.business.reloadNotificationSettings")}
        onclick={() => void reload()}
      />
    </div>{:else if loading}<p>{uiText("notifications.business.loadingAnniversaryNotificationSettings")}</p>{:else}<SettingSection
      title={uiText("notifications.business.general")}
      ><SettingRow title={uiText("notifications.business.enableAnniversaryNotifications")} description={uiText("notifications.business.applyToAllAnniversaryRules")}
        ><input
          type="checkbox"
          class="b3-switch fn__flex-center"
          bind:checked={settings.enabled}
        /></SettingRow
      ><SettingRow title={uiText("notifications.business.checkInterval")} description={uiText("notifications.business.inMilliseconds100003600000")}
        ><input
          type="number"
          class="b3-text-field"
          min="10000"
          max="3600000"
          bind:value={settings.scanIntervalMs}
        /></SettingRow
      ><SettingRow title={uiText("notifications.business.retryWindow")} description={uiText("notifications.business.minutesAllowedToSendAMissedNotification")}
        ><input
          type="number"
          class="b3-text-field"
          min="1"
          max="1440"
          bind:value={settings.catchUpWindowMinutes}
        /></SettingRow
      ><SettingRow title={uiText("notifications.business.maximumItemsInDigest")} description={uiText("notifications.business.maximumNumberOfItemsInEachDigest")}
        ><input
          type="number"
          class="b3-text-field"
          min="1"
          max="100"
          bind:value={settings.maxEventsPerMessage}
        /></SettingRow
      ></SettingSection
    ><SettingSection title={uiText("settings.nav.notificationCenter.rules")}
      ><SettingRow title={uiText("notifications.business.newRule")} description={uiText("notifications.business.chooseATypeToAdd")}
        ><div class="shp-countdown-notify-add">
          <select class="b3-text-field" bind:value={selectedType}
            ><option value="today_events" disabled={todayRuleExists}
              >{uiText("notifications.business.todaySEvents")}</option
            ><option
              value="advance_events">{uiText("notifications.business.advanceReminderN")}</option
            ><option value="upcoming_digest">{uiText("notifications.business.upcomingEventsDigest")}</option></select
          ><CountdownIconButton
            name="add"
            label={uiText("notifications.business.addNotificationRule")}
            disabled={saving ||
              (selectedType === "today_events" && todayRuleExists)}
            onclick={addRule}
          />
        </div></SettingRow
      >
      {#if todayRuleExists}<p class="shp-countdown-notify-singleton-hint">
          {uiText("notifications.business.ruleForTodaySEventsExistsEditTheExistingRule")}
        </p>{/if}
      <div class="shp-countdown-notify-rules">
        {#each settings.rules as rule, index (rule.id)}<CountdownNotifyRuleEditor
            bind:rule={settings.rules[index]}
            {categories}
            {tags}
            {events}
            disabled={saving}
            onDelete={() =>
              (settings.rules = settings.rules.filter(
                (item) => item.id !== rule.id,
              ))}
          />{/each}
      </div></SettingSection
    ><SettingSection title={uiText("notifications.business.eventOverrides")}
      ><p class="shp-countdown-notify-overrides">
        {uiText("notifications.business.eventOverridesSummary", {
          muted: settings.eventOverrides.filter((item) => item.mode === "mute").length,
          custom: settings.eventOverrides.filter((item) => item.mode === "custom").length,
        })}
      </p></SettingSection
    >
    <div class="shp-countdown-notify-save">
      <CountdownIconButton
        name="save"
        label={saving ? uiText("settings.save.working") : uiText("notifications.business.saveNotificationSettings")}
        disabled={saving}
        onclick={() => void save()}
      />
    </div>{/if}
</div>

<style>
  .shp-countdown-notify-panel {
    padding: 14px;
    display: grid;
    gap: 12px;
  }
  .shp-countdown-notify-error {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 12px;
    border-radius: 8px;
    background: var(--b3-theme-surface);
    color: var(--b3-theme-error);
  }
  .shp-countdown-notify-singleton-hint {
    margin: 0;
    color: var(--b3-theme-on-surface);
    font-size: 12px;
  }
  .shp-countdown-notify-add {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .shp-countdown-notify-rules {
    display: grid;
    gap: 10px;
  }
  .shp-countdown-notify-overrides {
    margin: 0;
    color: var(--b3-theme-on-surface);
  }
  .shp-countdown-notify-save {
    display: flex;
    justify-content: flex-end;
    position: sticky;
    bottom: 0;
    padding: 10px;
    background: var(--b3-theme-background);
    border-top: 1px solid var(--b3-border-color);
  }
  @media (max-width: 600px) {
    .shp-countdown-notify-panel {
      padding: 10px;
    }
    .shp-countdown-notify-add {
      width: 100%;
    }
    .shp-countdown-notify-add select {
      flex: 1;
      min-width: 0;
    }
  }
</style>
