<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import ImageSourceSetting from "../../shared/ImageSourceSetting.svelte";
  import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import { openCountdownCenterDialog } from "@/features/countdown-center";
  import CountdownIcon from "@/features/countdown-center/components/CountdownIcon.svelte";
  import { collectCountdownTags } from "./countdownQuery";
  import {
    loadCountdownCenterData,
    DEFAULT_COUNTDOWN_DISPLAY_PREFERENCES,
    type CountdownCategoryRecord,
    type CountdownEventKind,
    type CountdownEventRecord,
    type CountdownPriority,
    type CountdownWidgetDisplaySystem,
    type CountdownWidgetViewConfig,
  } from "./countdownData";
  import { normalizeCountdownWidgetView } from "./countdownCenterSettings";
  const { t: workspaceMessage } = useI18n();
  interface Props {
    countdownStyle?: string;
    countdownDisplaySystem?: CountdownWidgetDisplaySystem;
    countdownView?: CountdownWidgetViewConfig;
    countdownCard1BgSelect?: string;
    countdownCard1RemoteBg?: string;
    countdownCard1LocalBg?: string;
    countdownCard2BgColor?: string;
    countdownList2BgColor?: string;
    advancedEnabled?: boolean;
    plugin?: any;
  }
  let {
    countdownStyle = $bindable("list1"),
    countdownDisplaySystem = $bindable("center"),
    countdownView = $bindable(normalizeCountdownWidgetView(undefined)),
    countdownCard1BgSelect = $bindable("remote"),
    countdownCard1RemoteBg = $bindable(
      "https://haowallpaper.com/link/common/file/previewFileImg/16665839129185664",
    ),
    countdownCard1LocalBg = $bindable(""),
    countdownCard2BgColor = $bindable("#000000"),
    countdownList2BgColor = $bindable("#000000"),
    advancedEnabled = false,
    plugin,
  }: Props = $props();
  let categories = $state<CountdownCategoryRecord[]>([]);
  let events = $state<CountdownEventRecord[]>([]);
  let optionsLoaded = $state(false);
  const centerViewOptions: readonly {
    value: CountdownWidgetViewConfig["viewMode"];
    label: string;
  }[] = [
    { value: "list", label: workspaceMessage("widget.docs.list") },
    { value: "compact", label: workspaceMessage("widget.custom.compact") },
    { value: "cards", label: workspaceMessage("theme.card.name") },
    { value: "timeline", label: workspaceMessage("workspaces.countdown.timeline") },
  ];
  const classicStyleOptions = [
    { value: "list1", label: workspaceMessage("workspaces.countdown.list1") },
    { value: "list2", label: workspaceMessage("workspaces.countdown.list2") },
    { value: "card1", label: workspaceMessage("workspaces.countdown.card1") },
    { value: "card2", label: workspaceMessage("workspaces.countdown.card2") },
  ] as const;
  type CountdownStyleChoice =
    | (typeof classicStyleOptions)[number]["value"]
    | "center";
  const selectedStyle: CountdownStyleChoice = $derived(
    countdownDisplaySystem === "center"
      ? "center"
      : classicStyleOptions.some((option) => option.value === countdownStyle)
        ? (countdownStyle as CountdownStyleChoice)
        : "list1",
  );
  const showingCards = $derived(
    countdownDisplaySystem === "classic"
      ? countdownStyle === "card1" || countdownStyle === "card2"
      : countdownView.viewMode === "cards",
  );
  const tags = $derived(collectCountdownTags(events));
  const patch = (next: Partial<CountdownWidgetViewConfig>) =>
    (countdownView = { ...countdownView, ...next });
  const toggle = <T,>(list: T[], value: T) =>
    list.includes(value)
      ? list.filter((item) => item !== value)
      : [...list, value];
  function selectStyle(value: string): void {
    if (value === "center") {
      countdownDisplaySystem = "center";
      return;
    }
    const classicStyle = classicStyleOptions.find(
      (option) => option.value === value,
    )?.value;
    if (!classicStyle) return;
    countdownDisplaySystem = "classic";
    countdownStyle = classicStyle;
  }
  $effect(() => {
    if (!advancedEnabled || optionsLoaded) return;
    optionsLoaded = true;
    void loadCountdownCenterData()
      .then((result) => {
        categories = result.categories;
        events = result.events;
      })
      .catch((error) => console.warn("[countdownSet] 加载筛选选项失败", error));
  });
</script>

{#if advancedEnabled}
<SettingSection title={workspaceMessage("mobile.catalog.anniversaryCenter")}
  ><SettingRow
    title={workspaceMessage("workspaces.countdown.eventLibrary")}
    description={workspaceMessage("workspaces.countdown.manageAnniversariesCategoriesDisplaySettingsAndReminders")}
    ><button
      type="button"
      class="b3-button b3-button--text shp-countdown-open-center-button"
      onclick={() =>
        void openCountdownCenterDialog(plugin, { initialTab: "overview" })}
      ><CountdownIcon name="calendar" size={17} /><span
        >{workspaceMessage("workspaces.countdown.openAnniversaryCenter")}</span
      ></button
    ></SettingRow
  ></SettingSection
>
<SettingSection title={workspaceMessage("shell.widget.styleTitle")}
  ><SettingRow title={workspaceMessage("widget.media.style")}
    ><select
      class="b3-text-field control-md"
      value={selectedStyle}
      onchange={(event) => selectStyle(event.currentTarget.value)}
      >{#each classicStyleOptions as option}<option value={option.value}
          >{option.label}</option
        >{/each}<option value="center">{workspaceMessage("mobile.catalog.anniversaryCenter")}</option></select
    ></SettingRow
  >{#if selectedStyle === "center"}<SettingRow title={workspaceMessage("workspaces.countdown.anniversaryCenterLayout")}
      ><select
        class="b3-text-field control-md"
        value={countdownView.viewMode}
        onchange={(event) =>
          patch({
            viewMode: event.currentTarget
              .value as CountdownWidgetViewConfig["viewMode"],
          })}
        >{#each centerViewOptions as option}<option value={option.value}
            >{option.label}</option
          >{/each}</select
      ></SettingRow
    >{/if}{#if selectedStyle === "center"}<SettingRow title={workspaceMessage("workspaces.countdown.displayPreferences")}
      ><select
        class="b3-text-field control-md"
        value={countdownView.displayMode}
        onchange={(event) =>
          patch(
            event.currentTarget.value === "custom"
              ? {
                  displayMode: "custom",
                  displayOverrides: {
                    ...DEFAULT_COUNTDOWN_DISPLAY_PREFERENCES,
                    ...countdownView.displayOverrides,
                  },
                }
              : { displayMode: "inherit" },
          )}
        ><option value="inherit">{workspaceMessage("workspaces.countdown.followAnniversaryCenter")}</option><option
          value="custom">{workspaceMessage("workspaces.countdown.customizeThisWidget")}</option></select
      ></SettingRow
    >{#if countdownView.displayMode === "custom"}<div
        class="shp-countdown-set-switches"
      >
        {#each [["showWeekday", workspaceMessage("workspaces.countdown.option.weekday")], ["showOriginalDate", workspaceMessage("workspaces.countdown.option.originaldate")], ["showOccurrenceDate", workspaceMessage("workspaces.countdown.option.occurrencedate")], ["showLunarDate", workspaceMessage("workspaces.countdown.lunar")], ["showCategory", workspaceMessage("workspaces.review.category2")], ["showTags", workspaceMessage("widget.tasks.tags")], ["showPriority", workspaceMessage("widget.tasks.priority")], ["showCountLabel", workspaceMessage("workspaces.countdown.option.anniversaryorage")], ["showNotePreview", workspaceMessage("workspaces.calendar.notes")], ["showLinkedNoteAction", workspaceMessage("workspaces.countdown.option.linkednotebutton")]] as item}<label
            ><span>{item[1]}</span><input
              type="checkbox"
              class="b3-switch fn__flex-center"
              checked={countdownView.displayOverrides?.[
                item[0] as keyof NonNullable<
                  CountdownWidgetViewConfig["displayOverrides"]
                >
              ] ?? true}
              onchange={(event) =>
                patch({
                  displayOverrides: {
                    ...countdownView.displayOverrides,
                    [item[0]]: event.currentTarget.checked,
                  },
                })}
            /></label
          >{/each}
        <label
          ><span>{workspaceMessage("widget.time.dateFormat")}</span><select
            class="b3-text-field"
            value={countdownView.displayOverrides?.dateFormat ?? "localized"}
            onchange={(event) =>
              patch({
                displayOverrides: {
                  ...countdownView.displayOverrides,
                  dateFormat: event.currentTarget.value as NonNullable<
                    CountdownWidgetViewConfig["displayOverrides"]
                  >["dateFormat"],
                },
              })}
            ><option value="localized">{workspaceMessage("workspaces.countdown.chineseDate")}</option><option value="ymd"
              >YYYY-MM-DD</option
            ><option value="md">MM-DD</option></select
          ></label
        >
      </div>{/if}{/if}{#if countdownDisplaySystem === "classic" && countdownStyle === "list2"}<SettingRow
      title={workspaceMessage("mobile.backgroundColor")}
      ><input type="color" bind:value={countdownList2BgColor} /></SettingRow
    >{:else if countdownDisplaySystem === "classic" && countdownStyle === "card1"}<ImageSourceSetting
      embedded
      title={workspaceMessage("workspaces.countdown.card1Background")}
      bind:source={countdownCard1BgSelect}
      bind:remoteUrl={countdownCard1RemoteBg}
      bind:localDataUrl={countdownCard1LocalBg}
      remotePlaceholder={workspaceMessage("widget.time.enterARemoteImageUrl")}
      previewAlt={workspaceMessage("workspaces.countdown.anniversaryCardBackgroundPreview")}
    />{:else if countdownDisplaySystem === "classic" && countdownStyle === "card2"}<SettingRow
      title={workspaceMessage("mobile.backgroundColor")}
      ><input type="color" bind:value={countdownCard2BgColor} /></SettingRow
    >{/if}{#if showingCards}<SettingRow title={workspaceMessage("widget.media.autoAdvance")}
      ><input
        type="checkbox"
        class="b3-switch fn__flex-center"
        checked={countdownView.cardAutoPlay}
        onchange={(event) =>
          patch({ cardAutoPlay: event.currentTarget.checked })}
      /></SettingRow
    >{#if countdownView.cardAutoPlay}<SettingRow title={workspaceMessage("workspaces.countdown.slideIntervalS")}
        ><input
          type="number"
          min="2"
          max="60"
          class="b3-text-field control-sm"
          value={countdownView.cardIntervalSeconds}
          onchange={(event) =>
            patch({
              cardIntervalSeconds: Number(event.currentTarget.value),
            })}
        /></SettingRow
      >{/if}{/if}</SettingSection
>
<SettingSection title={workspaceMessage("shell.widget.contentTitle")}
  ><SettingRow title={workspaceMessage("workspaces.countdown.eventsShown")}
    ><select
      class="b3-text-field control-md"
      value={countdownView.scopeMode}
      onchange={(e) =>
        patch({
          scopeMode: e.currentTarget
            .value as CountdownWidgetViewConfig["scopeMode"],
        })}
      ><option value="all">{workspaceMessage("workspaces.countdown.allEvents")}</option><option value="filter"
        >{workspaceMessage("workspaces.countdown.filterEvents")}</option
      ><option value="selected">{workspaceMessage("workspaces.countdown.selectedEvents")}</option></select
    ></SettingRow
  >{#if countdownView.scopeMode === "filter"}<div
      class="shp-countdown-set-chips"
    >
      <strong>{workspaceMessage("workspaces.review.category2")}</strong>
      <div>
        {#each categories as category}<button
            type="button"
            class:active={countdownView.categoryIds.includes(category.id)}
            aria-pressed={countdownView.categoryIds.includes(category.id)}
            onclick={() =>
              patch({
                categoryIds: toggle(countdownView.categoryIds, category.id),
              })}>{category.name}</button
          >{/each}
      </div>
      <strong>{workspaceMessage("widget.docs.tag")}</strong>
      <div>
        {#each tags as tag}<button
            type="button"
            class:active={countdownView.tags.includes(tag)}
            aria-pressed={countdownView.tags.includes(tag)}
            onclick={() => patch({ tags: toggle(countdownView.tags, tag) })}
            >#{tag}</button
          >{/each}
      </div>
      <strong>{workspaceMessage("widget.viz.type")}</strong>
      <div>
        {#each [["birthday", workspaceMessage("workspaces.countdown.countdownKindKeys.birthday")], ["anniversary", workspaceMessage("workspaces.countdown.countdownKindKeys.anniversary")], ["deadline", workspaceMessage("workspaces.countdown.countdownKindKeys.deadline")], ["expiration", workspaceMessage("workspaces.countdown.countdownKindKeys.expiration")], ["milestone", workspaceMessage("workspaces.countdown.countdownKindKeys.milestone")], ["subscription", workspaceMessage("workspaces.countdown.countdownKindKeys.subscription")], ["custom", workspaceMessage("mobile.custom")]] as item}<button
            type="button"
            class:active={countdownView.kinds.includes(
              item[0] as CountdownEventKind,
            )}
            aria-pressed={countdownView.kinds.includes(
              item[0] as CountdownEventKind,
            )}
            onclick={() =>
              patch({
                kinds: toggle(
                  countdownView.kinds,
                  item[0] as CountdownEventKind,
                ),
              })}>{item[1]}</button
          >{/each}
      </div>
      <strong>{workspaceMessage("widget.tasks.priority")}</strong>
      <div>
        {#each [["high", workspaceMessage("settings.high")], ["normal", workspaceMessage("workspaces.countdown.countdownPriorityKeys.normal")], ["low", workspaceMessage("settings.low")]] as item}<button
            type="button"
            class:active={countdownView.priorities.includes(
              item[0] as CountdownPriority,
            )}
            aria-pressed={countdownView.priorities.includes(
              item[0] as CountdownPriority,
            )}
            onclick={() =>
              patch({
                priorities: toggle(
                  countdownView.priorities,
                  item[0] as CountdownPriority,
                ),
              })}>{item[1]}</button
          >{/each}
      </div>
    </div>{:else if countdownView.scopeMode === "selected"}<div
      class="shp-countdown-set-chips"
    >
      <strong>{workspaceMessage("workspaces.countdown.selectedEvents")}</strong>
      <div>
        {#each events as event}<button
            type="button"
            class:active={countdownView.eventIds.includes(event.id)}
            aria-pressed={countdownView.eventIds.includes(event.id)}
            onclick={() =>
              patch({ eventIds: toggle(countdownView.eventIds, event.id) })}
            >{event.name}</button
          >{/each}
      </div>
    </div>{/if}<SettingRow title={workspaceMessage("workspaces.countdown.dateRange")}
    ><select
      class="b3-text-field control-md"
      value={countdownView.dateRange}
      onchange={(e) =>
        patch({
          dateRange: e.currentTarget
            .value as CountdownWidgetViewConfig["dateRange"],
        })}
      ><option value="all">{workspaceMessage("mobile.all")}</option><option value="today">{workspaceMessage("workspaces.calendar.today")}</option
      ><option value="next7">{workspaceMessage("workspaces.countdown.next7Days")}</option><option value="next30"
        >{workspaceMessage("workspaces.countdown.next30Days")}</option
      ><option value="next90">{workspaceMessage("workspaces.countdown.next90Days")}</option><option value="thisMonth"
        >{workspaceMessage("workspaces.countdown.thisMonth")}</option
      ><option value="thisYear">{workspaceMessage("workspaces.countdown.thisYear")}</option></select
    ></SettingRow
  ><SettingRow title={workspaceMessage("workspaces.countdown.showPastEvents")}
    ><input
      type="checkbox"
      class="b3-switch fn__flex-center"
      checked={countdownView.includePast}
      onchange={(e) => patch({ includePast: e.currentTarget.checked })}
    /></SettingRow
  >{#if countdownView.includePast}<SettingRow title={workspaceMessage("workspaces.countdown.daysInThePast")}
      ><input
        type="number"
        min="0"
        max="3650"
        class="b3-text-field control-sm"
        value={countdownView.pastDays}
        onchange={(e) => patch({ pastDays: Number(e.currentTarget.value) })}
      /></SettingRow
    >{/if}<SettingRow title={workspaceMessage("workspaces.review.sort")}
    ><select
      class="b3-text-field control-md"
      value={countdownView.sortBy}
      onchange={(e) =>
        patch({
          sortBy: e.currentTarget.value as CountdownWidgetViewConfig["sortBy"],
        })}
      ><option value="nearest">{workspaceMessage("workspaces.countdown.nearest")}</option><option value="priority"
        >{workspaceMessage("widget.tasks.priority")}</option
      ><option value="manual">{workspaceMessage("workspaces.countdown.manual")}</option><option value="name">{workspaceMessage("workspaces.habits.name")}</option
      ></select
    ></SettingRow
  ><SettingRow title={workspaceMessage("workspaces.countdown.maximumItems")}
    ><input
      type="number"
      min="1"
      max="100"
      class="b3-text-field control-sm"
      value={countdownView.maxItems}
      onchange={(e) =>
        patch({
          maxItems: Math.max(1, Math.min(100, Number(e.currentTarget.value))),
        })}
    /></SettingRow
  >
  </SettingSection
>
{:else}
  <AdvancedFeatureLock
    title={workspaceMessage("workspaces.countdown.anniversaryWidget")}
    subtitle={workspaceMessage("workspaces.countdown.manageImportantDatesAndChooseAHomepage")}
    icon="calendar"
    features={[
      workspaceMessage("workspaces.countdown.sharedAnniversariesCategoriesAndDisplaySettings"),
      workspaceMessage("workspaces.countdown.fiveLayoutsAndAutomaticRotation"),
      workspaceMessage("workspaces.countdown.desktopMobileAndExternalReminders"),
    ]}
    highlights={[workspaceMessage("mobile.catalog.anniversaryCenter"), workspaceMessage("widget.time.multipleStyles"), workspaceMessage("workspaces.habits.reminders")]}
    note="会员到期后已有纪念日、分类和提醒文件会完整保留，续费后可继续使用。"
  />
{/if}

<style>
  .shp-countdown-open-center-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .shp-countdown-set-chips,
  .shp-countdown-set-switches {
    display: grid;
    gap: 7px;
    padding: 8px 0;
  }
  .shp-countdown-set-chips > div {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .shp-countdown-set-chips button {
    min-height: 34px;
    padding: 0 10px;
    border: 1px solid var(--b3-border-color);
    border-radius: 17px;
    background: transparent;
    color: inherit;
  }
  .shp-countdown-set-chips button.active {
    border-color: var(--b3-theme-primary);
    color: var(--b3-theme-primary);
    background: color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
  }
  .shp-countdown-set-switches {
    grid-template-columns: 1fr 1fr;
  }
  .shp-countdown-set-switches label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 5px;
  }
</style>
