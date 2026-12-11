<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import { untrack } from "svelte";
  import { showMessage } from "siyuan";
  import {
    createCountdownCenterSettingsSaveQueue,
    saveCountdownCenterSettings,
    type CountdownCenterSettingsFile,
  } from "@/components/utils/widgetBlock/widget/countdown/countdownCenterSettings";
  import type {
    CountdownCategoryInput,
    CountdownCategoryRecord,
    CountdownEventsFile,
  } from "@/components/utils/widgetBlock/widget/countdown/countdownTypes";
  import CountdownCategoryManager from "./CountdownCategoryManager.svelte";
  import CountdownDataPortPanel from "./CountdownDataPortPanel.svelte";
  import CountdownIcon from "./CountdownIcon.svelte";
  const { t: workspaceMessage } = useI18n();
  interface Props {
    settings: CountdownCenterSettingsFile;
    eventsFile: CountdownEventsFile;
    categories: CountdownCategoryRecord[];
    advancedEnabled: boolean;
    onSettingsSaved: (settings: CountdownCenterSettingsFile) => void;
    onCreateCategory: (input: CountdownCategoryInput) => Promise<void>;
    onUpdateCategory: (
      id: string,
      input: Partial<CountdownCategoryInput>,
    ) => Promise<void>;
    onArchiveCategory: (category: CountdownCategoryRecord) => Promise<void>;
    onDeleteCategory: (category: CountdownCategoryRecord) => Promise<void>;
    onDataChanged: () => Promise<void>;
  }
  let {
    settings: initialSettings,
    eventsFile,
    categories,
    advancedEnabled,
    onSettingsSaved,
    onCreateCategory,
    onUpdateCategory,
    onArchiveCategory,
    onDeleteCategory,
    onDataChanged,
  }: Props = $props();
  function cloneSettings(
    value: CountdownCenterSettingsFile,
  ): CountdownCenterSettingsFile {
    return {
      ...value,
      displayDefaults: { ...value.displayDefaults },
      defaultView: { ...value.defaultView },
    };
  }
  let saving = $state(false);
  const initialSnapshot = cloneSettings(untrack(() => initialSettings));
  let draftSettings = $state(cloneSettings(initialSnapshot));
  const saveQueue = createCountdownCenterSettingsSaveQueue({
    initial: initialSnapshot,
    persist: saveCountdownCenterSettings,
    onBusyChange: (busy) => (saving = busy),
    onSaved: (saved, hasPending) => {
      onSettingsSaved(saved);
      if (!hasPending) draftSettings = cloneSettings(saved);
    },
    onFailed: (lastSaved, error) => {
      draftSettings = cloneSettings(lastSaved);
      showMessage(
        error instanceof Error
          ? error.message
          : workspaceMessage("workspaces.countdown.couldNotSaveSettingsTheLastSaved"),
        5000,
        "error",
      );
    },
  });
  $effect(() => {
    const incoming = initialSettings;
    if (saving) return;
    draftSettings = cloneSettings(incoming);
    saveQueue.syncLastSaved(incoming);
  });
  function save(next: CountdownCenterSettingsFile): void {
    draftSettings = cloneSettings(next);
    saveQueue.enqueue(next);
  }
  function display(
    key: keyof CountdownCenterSettingsFile["displayDefaults"],
    value: boolean | string,
  ) {
    save({
      ...draftSettings,
      displayDefaults: { ...draftSettings.displayDefaults, [key]: value },
    });
  }
  function view(
    key: keyof CountdownCenterSettingsFile["defaultView"],
    value: boolean | string | number,
  ) {
    save({
      ...draftSettings,
      defaultView: { ...draftSettings.defaultView, [key]: value },
    });
  }
</script>

<div class="shp-countdown-settings">
  <section>
    <h3><CountdownIcon name="settings" />{workspaceMessage("workspaces.countdown.globalDisplayPreferences")}</h3>
    <label
      ><span
        ><strong>{workspaceMessage("widget.time.dateFormat")}</strong><small>{workspaceMessage("workspaces.countdown.appliesToWidgetsThatFollowTheCenter")}</small></span
      ><select
        class="b3-text-field"
        value={draftSettings.displayDefaults.dateFormat}
        onchange={(e) => display("dateFormat", e.currentTarget.value)}
        ><option value="localized">{workspaceMessage("workspaces.countdown.localeFormat")}</option><option value="ymd"
          >{workspaceMessage("workspaces.countdown.yearMonthDay")}</option
        ><option value="md">{workspaceMessage("workspaces.countdown.monthDay")}</option></select
      ></label
    >{#each [["showWeekday", workspaceMessage("widget.time.showWeekday")], ["showOriginalDate", workspaceMessage("workspaces.countdown.option.showoriginaldate")], ["showOccurrenceDate", workspaceMessage("workspaces.countdown.option.shownextdate")], ["showLunarDate", workspaceMessage("widget.time.showLunarDate")], ["showCategory", workspaceMessage("workspaces.countdown.option.showcategory")], ["showTags", workspaceMessage("workspaces.countdown.option.showtags")], ["showPriority", workspaceMessage("workspaces.countdown.option.showpriority")], ["showCountLabel", workspaceMessage("workspaces.countdown.option.showanniversaryorage")], ["showNotePreview", workspaceMessage("workspaces.countdown.option.previewnotes")], ["showLinkedNoteAction", workspaceMessage("workspaces.countdown.option.showlinkednoteaction")]] as item}<label
        ><span
          ><strong>{item[1]}</strong><small>{workspaceMessage("workspaces.countdown.widgetsThatFollowGlobalSettingsUpdateAutomatically")}</small
          ></span
        ><input
          type="checkbox"
          class="b3-switch fn__flex-center"
          checked={Boolean(
            draftSettings.displayDefaults[
              item[0] as keyof typeof draftSettings.displayDefaults
            ],
          )}
          onchange={(e) =>
            display(
              item[0] as keyof typeof draftSettings.displayDefaults,
              e.currentTarget.checked,
            )}
        /></label
      >{/each}<label
      ><span><strong>{workspaceMessage("workspaces.review.defaultSort")}</strong><small>{workspaceMessage("workspaces.countdown.theStartingSortOrderForNewWidgets")}</small></span
      ><select
        class="b3-text-field"
        value={draftSettings.defaultView.sortBy}
        onchange={(e) => view("sortBy", e.currentTarget.value)}
        ><option value="nearest">{workspaceMessage("workspaces.countdown.nearest")}</option><option value="priority"
          >{workspaceMessage("widget.tasks.priority")}</option
        ><option value="manual">{workspaceMessage("workspaces.countdown.manual")}</option><option value="name">{workspaceMessage("workspaces.habits.name")}</option
        ></select
      ></label
    ><label
      ><span><strong>{workspaceMessage("workspaces.countdown.defaultItemLimit")}</strong><small>{workspaceMessage("workspaces.countdown.enter1100")}</small></span
      ><input
        type="number"
        min="1"
        max="100"
        class="b3-text-field"
        value={draftSettings.defaultView.maxItems}
        onchange={(e) => view("maxItems", Number(e.currentTarget.value))}
      /></label
    ><label
      ><span
        ><strong>{workspaceMessage("workspaces.countdown.showPastEventsByDefault")}</strong><small>{workspaceMessage("workspaces.countdown.appliesToOneTimeEvents")}</small></span
      ><input
        type="checkbox"
        class="b3-switch fn__flex-center"
        checked={draftSettings.defaultView.includePast}
        onchange={(e) => view("includePast", e.currentTarget.checked)}
      /></label
    >
  </section>
  <section>
    <h3><CountdownIcon name="categories" />{workspaceMessage("workspaces.countdown.manageCategories")}</h3>
    <CountdownCategoryManager
      {categories}
      onCreate={onCreateCategory}
      onUpdate={onUpdateCategory}
      onArchive={onArchiveCategory}
      onDelete={onDeleteCategory}
    />
  </section>
  <section>
    <h3><CountdownIcon name="data" />{workspaceMessage("workspaces.countdown.manageData")}</h3>
    <CountdownDataPortPanel
      {eventsFile}
      {advancedEnabled}
      onChanged={onDataChanged}
    />
  </section>
</div>

<style>
  .shp-countdown-settings {
    display: grid;
    gap: 14px;
    padding: 14px;
  }
  .shp-countdown-settings > section {
    display: grid;
    gap: 9px;
    padding: 14px;
    border: 1px solid var(--b3-border-color);
    border-radius: 10px;
  }
  .shp-countdown-settings h3 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 4px;
  }
  .shp-countdown-settings > section > label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 7px 0;
    border-bottom: 1px solid
      color-mix(in srgb, var(--b3-border-color) 70%, transparent);
  }
  .shp-countdown-settings > section > label:last-of-type {
    border-bottom: 0;
  }
  .shp-countdown-settings label > span {
    display: grid;
    gap: 2px;
  }
  .shp-countdown-settings label small {
    color: var(--b3-theme-on-surface);
    font-size: 11px;
  }
  .shp-countdown-settings .b3-text-field {
    max-width: 180px;
  }
  @media (max-width: 520px) {
    .shp-countdown-settings {
      padding: 10px;
    }
    .shp-countdown-settings > section > label {
      align-items: stretch;
      flex-direction: column;
    }
    .shp-countdown-settings .b3-text-field {
      width: 100%;
      max-width: none;
    }
  }
</style>
