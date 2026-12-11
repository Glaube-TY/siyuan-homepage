<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import { LATEST_DOCS_DEFAULT_TITLE } from "@/components/utils/widgetBlock/widget/latestDocs/latestDocs";
  import { onMount, onDestroy } from "svelte";
  import { showMessage } from "siyuan";
  import { lsNotebooks } from "@/api";
  import {
    getMobileWidgetActiveTab,
    getMobileWidgetLabel,
  } from "./mobile-widget-categories";
  import { normalizeCountdownWidgetView } from "../../components/utils/widgetBlock/widget/countdown/countdownCenterSettings";
  import {
    CONSTELLATION_OPTIONS,
    CONSTELLATION_STYLE_OPTIONS,
    normalizeConstellationStyle,
    normalizeConstellationValue,
  } from "../../components/utils/widgetBlock/widget/constellation/constellationShared";
  import {
    DEFAULT_COUNTDOWN_DISPLAY_PREFERENCES,
    loadCountdownCenterData,
    type CountdownCategoryRecord,
    type CountdownEventRecord,
  } from "../../components/utils/widgetBlock/widget/countdown/countdownData";
  import { collectCountdownTags } from "../../components/utils/widgetBlock/widget/countdown/countdownQuery";
  import {
    FAVORITES_SORT_OPTIONS,
    normalizeFavoritesSortOrder,
    loadGroupListForSettings,
  } from "../../components/utils/widgetBlock/widget/favorites/favorites";
  import { VIRTUAL_UNGROUPED_ID } from "@/features/favorites-manager/types";
  import {
    clampRecentDocsLimit,
    normalizeRecentDocsSortBy,
    RECENT_DOCS_SORT_OPTIONS,
  } from "@/components/tools/siyuanComponentDataApi";
  import { onFavoritesUpdated } from "@/features/favorites-manager/favorites-events";
  import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
  import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
  import PremiumSelect, { type PremiumSelectOption } from "@/components/utils/shared/PremiumSelect.svelte";
  import {
    isNotificationCenterFeatureAvailable,
    getNotificationCenterPremiumRequiredMessage,
  } from "@/features/notification-center/notification-center-plugin";
  import {
    getHomepageEntitlementSnapshot,
    subscribeHomepageEntitlement,
  } from "@/features/entitlement/homepage-entitlement";
  import type { DeviceViewContext } from "@/homepage/deviceView/deviceViewTypes";
  import { loadWidgetInstanceConfig } from "@/homepage/deviceView/widgetInstanceRepository";
  import { MusicCloudSettingsStore } from "@/components/utils/widgetBlock/widget/musicPlayer/musicCloudSettingsStore";
  import {
    getProtyleDisplayPreset,
    normalizeProtyleDisplayConfig,
    PROTYLE_CONTENT_PADDING_OPTIONS,
    PROTYLE_OUTER_PADDING_OPTIONS,
    type ProtyleDisplayPreset,
  } from "@/components/utils/widgetBlock/widget/protyle/protyleDisplayConfig";
  import {
    DEFAULT_GLOBAL_CALENDAR_CONFIG,
    normalizeGlobalCalendarConfig,
  } from "@/features/global-calendar/global-calendar-types";
  import {
    createDefaultVisualChartConfig,
    visualChartConfigFromWidgetContent,
  } from "@/features/visual-chart/visual-chart-config";
  import { STIKYNOT_STYLE_PRESETS } from "@/components/utils/widgetBlock/widget/stikynot/stikynotPresets";
  import {
    DAILY_QUOTE_AI_PROMPT_MAX_LENGTH,
    DEFAULT_DAILY_QUOTE_AI_PROMPT,
    normalizeDailyQuoteAiPrompt,
    normalizeDailyQuoteAiUseMemory,
  } from "../../components/utils/widgetBlock/widget/dailyQuote/dailyQuoteAiConfig";
  import {
    isPremiumDailyQuoteMode,
    isPremiumHeatmapCountType,
    isPremiumTimedateMode,
    isPremiumWeatherStyle,
  } from "@/features/entitlement/homepage-premium-features";

  interface Props {
    plugin: any;
    currentBlockId: string;
    widgetType: string;
    onClose: () => void;
    onConfirm: (contentTypeJson: string) => void | Promise<void>;
    onOpenSubpage: (subpage: MobileWidgetContentSubpage) => void;
    subpageRevision?: number;
    deviceViewContext: DeviceViewContext;
  }

  type MobileWidgetContentSubpage =
    | "music-cloud"
    | "favorites-manager"
    | "countdown-center"
    | "review-notify"
    | "focus-notify";

  interface Notebook {
    id: string;
    name: string;
  }

  interface WidgetConfig {
    activeTab?: string;
    type?: string;
    blockId?: string;
    instanceId?: string;
    data?: any;
  }

  type FieldType =
    | "text"
    | "textarea"
    | "number"
    | "select"
    | "switch"
    | "color"
    | "notebooks"
    | "info";

  interface FieldOption {
    value: string | number;
    label: string;
    disabled?: boolean;
    requiresAdvanced?: boolean;
  }

  interface MobileField {
    key: string;
    type: FieldType;
    label: string;
    description?: string;
    placeholder?: string;
    options?: FieldOption[];
    min?: number;
    max?: number;
    maxLength?: number;
    step?: number;
    rows?: number;
    vipOnly?: boolean;
  }

  type FormState = Record<string, any>;
  let { plugin, currentBlockId, widgetType, onClose, onConfirm, onOpenSubpage, subpageRevision = 0, deviceViewContext }: Props =
    $props();
  const { t } = useI18n(() => plugin);
  const isLatestDocs = $derived(widgetType === "latest-docs");

  let form = $state<FormState>({});
  let notebooks = $state<Notebook[]>([]);
  let existingConfig = $state<WidgetConfig | null>(null);
  let isReady = $state(false);
  let isSaving = $state(false);
  let musicCloudConfigured = $state(false);
  let countdownCategories = $state<CountdownCategoryRecord[]>([]);
  let countdownCenterEvents = $state<CountdownEventRecord[]>([]);
  const countdownTags = $derived(collectCountdownTags(countdownCenterEvents));
  const countdownStyleChoice = $derived(
    form.countdownDisplaySystem === "center"
      ? "center"
      : ["list1", "list2", "card1", "card2"].includes(form.countdownStyle)
        ? form.countdownStyle
        : "list1",
  );

  const title = $derived(getMobileWidgetLabel(widgetType, t));
  const fields = $derived(getFields(widgetType, form));

  const defaultBackgrounds = {
    countdownCard1:
      "https://haowallpaper.com/link/common/file/previewFileImg/16665839129185664",
    dailyQuote:
      "https://haowallpaper.com/link/common/file/previewFileImg/17169460970507648",
    timedateMorning:
      "https://haowallpaper.com/link/common/file/previewFileImg/16637944029171072",
    timedateAfternoon:
      "https://haowallpaper.com/link/common/file/previewFileImg/16989237330693504",
    timedateNight:
      "https://haowallpaper.com/link/common/file/previewFileImg/15477811848581440",
    simple2:
      "https://haowallpaper.com/link/common/file/previewFileImg/17882739641666944",
    focus:
      "https://haowallpaper.com/link/common/file/previewFileImg/15063728140422464",
    focusBreak:
      "https://haowallpaper.com/link/common/file/previewFileImg/019ba092d7bb53bcacfdb5a626cbff0d019ba092d7bb53bcacfdb5a626cbff0d",
  };

  function parseWidgetConfig(raw: any): WidgetConfig | null {
    if (!raw) return null;
    if (typeof raw !== "string") return raw;
    try {
      return JSON.parse(raw);
    } catch (error) {
      console.warn("[mobile content form] 无法解析组件配置", error);
      return null;
    }
  }

  function getMatchingData(config: WidgetConfig | null = existingConfig): any {
    if (!config || config.type !== widgetType) return {};
    const data = config.data;
    if (Array.isArray(data)) return data[0] || {};
    if (data && typeof data === "object") return data;
    return {};
  }

  function normalizeString(value: unknown, fallback = ""): string {
    return typeof value === "string" ? value : fallback;
  }

  function normalizeNumber(value: unknown, fallback: number): number {
    const next = Number(value);
    return Number.isFinite(next) ? next : fallback;
  }

  function normalizeBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === "boolean" ? value : fallback;
  }

  const protyleDisplayFieldKeys = new Set([
    "showBreadcrumb",
    "showDocumentTitle",
    "contentWidthMode",
    "outerPadding",
    "contentPadding",
    "innerCard",
  ]);

  function handleFieldChange(key: string, currentValue?: unknown): void {
    if (widgetType !== "custom-protyle") return;
    if (key === "displayPreset") {
      const preset = currentValue as ProtyleDisplayPreset;
      if (preset === "standard" || preset === "compact" || preset === "immersive") {
        Object.assign(form, getProtyleDisplayPreset(preset));
      } else if (preset === "custom") {
        form.displayPreset = "custom";
      }
      return;
    }
    if (protyleDisplayFieldKeys.has(key)) form.displayPreset = "custom";
  }

  function createDefaultForm(type: string): FormState {
    const defaults: Record<string, FormState> = {
      "latest-docs": {
        latestDocsTitle: LATEST_DOCS_DEFAULT_TITLE,
        latestDocsPrefix: "📄",
        limit: 5,
        docNotebookId: "",
        latestDocsSortBy: "updated",
        ensureOpenDocs: false,
        useBuiltinDocIcon: false,
        showLatestDocDetails: true,
      },
      favorites: {
        favoritiesTitle: "💖收藏文档",
        favoritiesDocPrefix: "❤",
        favoritiesSortOrder: "favoritedDesc",
        favoritesNotebookId: "",
        showNoteMeta: true,
        useBuiltinDocIcon: false,
        favoritesGroupingEnabled: false,
        favoritesGroupIds: "",
      },
      "recent-journals": {
        limit: 5,
        recentJournalsShowType: "list",
        recentJournalsCalendarIcon: "📝",
        recentJournalsCalendarIconSize: 16,
        useBuiltinDocIcon: false,
      },
      childDocs: {
        childDocsTitle: "📄子文档",
        childDocsPrefix: "📄",
        childDocsParentId: "",
        childDocsSortOrder: "updated",
        showChildDocsDetails: true,
        useBuiltinDocIcon: false,
      },
      conditionDocs: {
        conditionDocsTitle: "📄条件文档",
        conditionDocsCondition: "keyword",
        conditionDocsKeyPosition: "anywhere",
        conditionDocsKeyWord: "",
        conditionDocsTag: "",
        conditionDocsSortOrder: "updated",
        useBuiltinDocIcon: false,
      },
      reviewDocs: {
        reviewDocsTitle: "📚复习文档",
        reviewDocsLimit: 20,
        reviewDocsDefaultView: "due",
        reviewDocsShowFuture: true,
        reviewDocsFutureDays: 7,
        reviewDocsShowDocs: true,
        reviewDocsShowBlocks: true,
        reviewDocsShowNote: true,
        reviewDocsShowPath: true,
        reviewDocsShowStats: true,
        reviewDocsSortBy: "dueAsc",
        reviewDocsDefaultIntervals: "0,1,2,4,7,15,30,60",
      },
      TaskMan: {
        TaskManTitle: "📋任务管理",
        tasksNotebookId: "",
        showCompletedTasks: true,
        showTasksDetails: true,
      },
      TaskManPlus: {
        TaskManPlusTitle: "📋任务管理Plus",
        isCustomFilter: false,
        internalFilter: "all",
        customFilter: "",
        tasksSort: "startdate",
      },
      "quick-notes": {
        quickNotesTitle: "快速笔记",
        quickNotesSort: "DOC_ASC",
      },
      countdown: {
        countdownStyle: "list1",
        countdownDisplaySystem: "center",
        countdownView: normalizeCountdownWidgetView(undefined),
        countdownCard1BgSelect: "remote",
        countdownCard1RemoteBg: defaultBackgrounds.countdownCard1,
        countdownCard1LocalBg: "",
        countdownCard2BgColor: "#000000",
        countdownList2BgColor: "#000000",
      },
      countdownTimer: {
        advancedEnabled: false,
        countdownTimerStyle: "default",
      },
      heatmap: {
        timeRangeType: "past",
        heatmapTitle: "创作热力图",
        pastMonthCount: 6,
        showLabel: true,
        selectedColorPreset: "github",
        customColor: "#1ea769",
        heatmapCountType: "block",
      },
      visualChart: {
        visualChartType: "bar",
        visualChart: createDefaultVisualChartConfig(),
      },
      globalCalendar: {
        ...structuredClone(DEFAULT_GLOBAL_CALENDAR_CONFIG),
        calendarSourceTasks: true,
        calendarSourceDiary: true,
        calendarSourceCountdown: true,
      },
      sql: {
        sqlTitle: "SQL 查询结果",
        sqlInput: "",
        columnOrder: "",
        hiddenFields: "",
      },
      statisticalCard: {
        statisticalCardTitle: "统计卡片",
        statisticalCardTitleSize: 1,
        statisticalCardTitleColor: "#000000",
        statisticalCardContent: "notebooksCount",
        statisticalCardCountSize: 2,
        statisticalCardCountColor: "#000000",
        customSQLCount: "",
      },
      timedate: {
        timeType: "classic",
        showSeconds: true,
        dateFormat: "YYYY年MM月DD日",
        showLunar: true,
        showZodiac: true,
        showSolarTerm: true,
        showWeek: true,
        showDate: true,
        morningImageType: "remote",
        afternoonImageType: "remote",
        nightImageType: "remote",
        morningBgUrl: defaultBackgrounds.timedateMorning,
        afternoonBgUrl: defaultBackgrounds.timedateAfternoon,
        nightBgUrl: defaultBackgrounds.timedateNight,
        morningBgImage: null,
        afternoonBgImage: null,
        nightBgImage: null,
        timedateFontSize: 3,
        simple1Size: 3,
        simple1FontWeight: 4,
        simple1ShowSecond: true,
        simple1ShowDate: true,
        simple2BgSelect: "remote",
        simple2RemoteBg: defaultBackgrounds.simple2,
        simple2LocalBg: "",
        dial1ShowSecond: true,
        dial1ShowMarkers: true,
        dial1ShowDate: true,
        dial2ShowSecond: true,
        dial2ShowMarkers: true,
        dial2ShowDate: true,
        dial3ShowSecond: true,
        dial4ShowSecond: true,
        dial5ShowSecond: true,
        dial6ShowSecond: true,
        dial7ShowSecond: true,
        dial8ShowSecond: true,
        dial9ShowSecond: true,
      },
      dailyQuote: {
        dailyQuoteMode: "custom",
        customDailyQuoteContent: "",
        dailyQuoteSource: "classic",
        dailyQuoteAiPrompt: DEFAULT_DAILY_QUOTE_AI_PROMPT,
        dailyQuoteAiUseMemory: true,
        dailyQuoteFontSize: 1,
        dailyQuoteBgSelect: "remote",
        dailyQuoteRemoteBg: defaultBackgrounds.dailyQuote,
        dailyQuoteLocalBg: "",
      },
      weather: {
        cityName: "",
        cityCode: "",
        weatherStyle: "default",
      },
      HOT: {
        source: "bilibili",
      },
      "custom-text": {
        customText: "",
      },
      "custom-web": {
        url: "",
      },
      "custom-protyle": {
        isRandomDoc: false,
        customBlockId: "",
        ...getProtyleDisplayPreset("compact"),
      },
      focus: {
        focusImageType: "remote",
        focusBgImage: defaultBackgrounds.focus,
        focusLocalImage: null,
        breakImageType: "remote",
        breakBgImage: defaultBackgrounds.focusBreak,
        breakLocalImage: null,
      },
      musicPlayer: {
        musicFolderPath: "",
        sourceMode: "subsonic",
        cloudStreamQuality: "192",
        cloudTranscodeFormat: "mp3",
        autoPlay: false,
      },
      almanac: {
        almanacStyle: "classic",
      },
      stikynot: {
        stikynotStyle: "default",
      },
      News: {
        NewsType: "daily-news-bulletin",
      },
      constellation: {
        selectedConstellation: "capricorn",
        constellationStyle: "classic",
      },
      historyDays: {
        historyDaysType: "list",
      },
      PicCaro: {
        PicFolderPath: "",
        PicAutoPlay: false,
        PicInterval: 3,
        PicNavigation: false,
        PicPagination: false,
        PicPaginationType: "bullets",
        PicPaginationDyBu: false,
        PicPaginationPrOp: false,
        PicEffect: "slide",
        PicSlidesPerView: "1",
        PicRandomSwitch: false,
      },
      CYBMOK: {
        CMKnockSound: "普通",
      },
      fixedAssets: {
        fixedAssetsTitle: "固定资产",
        fixedAssetsListLimit: 6,
        fixedAssetsSortBy: "updated",
        fixedAssetsShowHourly: true,
        fixedAssetsShowMonthly: true,
        fixedAssetsShowWeekly: false,
        fixedAssetsShowQuarterly: false,
        fixedAssetsShowYearly: false,
        fixedAssetsItemCostPeriod: "day",
      },
      accounting: {
        accountingTitle: "记账",
        accountingHomeRecentLimit: 5,
        accountingShowBudget: true,
        accountingShowRecentRecords: true,
      },
      enhancedDiary: {},
    };

    return { ...(defaults[type] || {}) };
  }

  function normalizeLoadedForm(type: string, source: any): FormState {
    const next = { ...createDefaultForm(type), ...(source || {}) };

    if (type === "custom-protyle") {
      next.customBlockId = source?.customBlockId || "";
      const hasSavedConfig = Boolean(source && typeof source === "object" && Object.keys(source).length > 0);
      Object.assign(next, normalizeProtyleDisplayConfig(source, hasSavedConfig ? "standard" : "compact"));
    }

    if (type === "globalCalendar") {
      const calendar = normalizeGlobalCalendarConfig(source);
      Object.assign(next, calendar, {
        calendarSourceTasks: calendar.sources.tasks,
        calendarSourceDiary: calendar.sources.diary,
        calendarSourceCountdown: calendar.sources.countdown,
      });
    }

    if (type === "latest-docs") {
      next.limit = clampRecentDocsLimit(next.limit, 5);
      next.latestDocsSortBy = normalizeRecentDocsSortBy(
        next.latestDocsSortBy,
        normalizeBoolean(next.ensureOpenDocs, false) ? "openAt" : "updated",
      );
    }

    if (type === "favorites") {
      next.favoritiesSortOrder = normalizeFavoritesSortOrder(
        next.favoritiesSortOrder,
      );
    }

    if (type === "constellation") {
      next.selectedConstellation = normalizeConstellationValue(
        next.selectedConstellation,
      );
      next.constellationStyle = normalizeConstellationStyle(
        next.constellationStyle,
      );
    }

    if (type === "historyDays" && next.historyDaysType === "card") {
      next.historyDaysType = "img";
    }

    return next;
  }

  async function initialize(): Promise<void> {
    try {
      const result = await lsNotebooks();
      notebooks = result.notebooks;
    } catch (error) {
      notebooks = [];
      console.warn("[mobile content form] 读取笔记本失败", error);
    }

    let loadedConfig: WidgetConfig | null = null;
    if (currentBlockId) {
      try {
        loadedConfig = parseWidgetConfig(
          await loadWidgetInstanceConfig(deviceViewContext, currentBlockId),
        );
      } catch (error) {
        console.warn("[mobile content form] 读取组件配置失败", error);
      }
    }

    existingConfig = loadedConfig;
    const matchingData = getMatchingData(loadedConfig);
    form = normalizeLoadedForm(widgetType, matchingData);
    if (widgetType === "countdown") {
      form.countdownDisplaySystem =
        matchingData?.countdownDisplaySystem === "classic" ||
        matchingData?.countdownDisplaySystem === "center"
          ? matchingData.countdownDisplaySystem
          : "center";
      form.countdownView = normalizeCountdownWidgetView(form.countdownView);
      if (plugin?.ADVANCED) {
        try {
          const countdownData = await loadCountdownCenterData();
          countdownCategories = countdownData.categories;
          countdownCenterEvents = countdownData.events;
        } catch (error) {
          console.warn("[mobile content form] 纪念日筛选选项读取失败", error);
        }
      }
    }
    if (widgetType === "favorites") {
      originalMobileFavGrouping = Boolean(form.favoritesGroupingEnabled);
      originalMobileFavIds = form.favoritesGroupIds || "";
    }
    if (widgetType === "musicPlayer") {
      form.sourceMode = "subsonic";
      form.cloudStreamQuality = ["original", "320", "192", "128"].includes(form.cloudStreamQuality)
        ? form.cloudStreamQuality
        : "192";
      form.cloudTranscodeFormat = form.cloudStreamQuality === "original" ? "auto" : "mp3";
      musicCloudConfigured = !!(await new MusicCloudSettingsStore(plugin).load()).profile;
    }
    isReady = true;
  }

  function openNotificationSettings(subpage: "review-notify" | "focus-notify"): void {
    if (!mobileAdvancedEnabled || !isNotificationCenterFeatureAvailable()) {
      showMessage(getNotificationCenterPremiumRequiredMessage(), 4000, "error");
      return;
    }
    onOpenSubpage(subpage);
  }

  function openCountdownCenter(): void {
    if (!mobileAdvancedEnabled) {
      showMessage(t("mobile.form.anniversariesRequireAVipMembershipYourDataStaysAvailableWhen"), 5000, "info");
      return;
    }
    onOpenSubpage("countdown-center");
  }

  let appliedSubpageRevision = 0;
  $effect(() => {
    const revision = subpageRevision;
    if (!isReady || revision <= appliedSubpageRevision) return;
    appliedSubpageRevision = revision;
    if (widgetType === "musicPlayer") {
      void new MusicCloudSettingsStore(plugin).load().then((settings) => {
        musicCloudConfigured = Boolean(settings.profile);
      }).catch((error) => {
        console.warn("[mobile content form] NAS 音乐服务状态刷新失败", error);
      });
      return;
    }
    if (widgetType === "countdown") {
      void loadCountdownCenterData().then((countdownData) => {
        countdownCategories = countdownData.categories;
        countdownCenterEvents = countdownData.events;
      }).catch((error) => {
        console.warn("[mobile content form] 纪念日筛选选项刷新失败", error);
      });
    }
  });

  function selectedNotebookIds(key: string): string[] {
    return normalizeString(form[key])
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function isNotebookSelected(key: string, id: string): boolean {
    return selectedNotebookIds(key).includes(id);
  }

  function toggleNotebook(key: string, id: string): void {
    const selected = new Set(selectedNotebookIds(key));
    if (selected.has(id)) {
      selected.delete(id);
    } else {
      selected.add(id);
    }
    form[key] = Array.from(selected).join(",");
  }

  function toggleCountdownViewArray(key: string, value: string): void {
    const current = Array.isArray(form.countdownView?.[key])
      ? form.countdownView[key]
      : [];
    form.countdownView[key] = current.includes(value)
      ? current.filter((item: string) => item !== value)
      : [...current, value];
  }

  function selectCountdownStyle(value: string): void {
    if (value === "center") {
      form.countdownDisplaySystem = "center";
      return;
    }
    if (!["list1", "list2", "card1", "card2"].includes(value)) return;
    form.countdownDisplaySystem = "classic";
    form.countdownStyle = value;
  }

  function baseConfig(): WidgetConfig {
    const activeTab =
      existingConfig?.type === widgetType
        ? existingConfig.activeTab || getMobileWidgetActiveTab(widgetType)
        : getMobileWidgetActiveTab(widgetType);

    return {
      activeTab,
      type: widgetType,
      instanceId: currentBlockId,
    };
  }

  function withExistingData(
    overrides: Record<string, any>,
  ): Record<string, any> {
    const data = {
      ...getMatchingData(),
      ...overrides,
    };
    if (widgetType === "weather") {
      delete data.city;
    }
    if (widgetType === "focus") delete data.focusDatabaseId;
    if (widgetType === "CYBMOK") {
      delete data.CYBMOKDatabaseId;
      delete data.cybmokDatabaseId;
    }
    if (widgetType === "countdown") {
      delete data.countdownDatabaseId;
      delete data.eventList;
    }
    if (widgetType === "fixedAssets") delete data.fixedAssetsDatabaseId;
    if (widgetType === "reviewDocs") delete data.reviewDocsDatabaseId;
    return data;
  }

  function buildWidgetConfig(): WidgetConfig {
    const base = baseConfig();

    switch (widgetType) {
      case "latest-docs":
        return {
          ...base,
          data: [
            withExistingData({
              limit: clampRecentDocsLimit(form.limit, 5),
              docNotebookId: normalizeString(form.docNotebookId),
              latestDocsSortBy: normalizeRecentDocsSortBy(
                form.latestDocsSortBy,
              ),
              ensureOpenDocs:
                normalizeRecentDocsSortBy(form.latestDocsSortBy) === "openAt",
              latestDocsTitle: normalizeString(
                form.latestDocsTitle,
                LATEST_DOCS_DEFAULT_TITLE,
              ),
              latestDocsPrefix: normalizeString(form.latestDocsPrefix, "📄"),
              useBuiltinDocIcon: normalizeBoolean(
                form.useBuiltinDocIcon,
                false,
              ),
              showLatestDocDetails: normalizeBoolean(
                form.showLatestDocDetails,
                true,
              ),
              showLatestDocFloatDoc: false,
              latestDocsFloatDocShowTime: 0.1,
            }),
          ],
        };
      case "custom-text":
        return {
          ...base,
          data: [
            withExistingData({
              customText: normalizeString(form.customText),
            }),
          ],
        };
      case "custom-web":
        return {
          ...base,
          data: [
            withExistingData({
              url: normalizeString(form.url),
            }),
          ],
        };
      case "custom-protyle": {
        const display = normalizeProtyleDisplayConfig(form, "compact");
        return {
          ...base,
          data: [
            withExistingData({
              isRandomDoc: normalizeBoolean(form.isRandomDoc, false),
              customBlockId: normalizeString(form.customBlockId),
              ...display,
            }),
          ],
        };
      }
      case "favorites":
        return {
          ...base,
          data: withExistingData({
            favoritiesTitle: normalizeString(
              form.favoritiesTitle,
              "💖收藏文档",
            ),
            favoritiesSortOrder: normalizeString(
              normalizeFavoritesSortOrder(form.favoritiesSortOrder),
              "favoritedDesc",
            ),
            showNoteMeta: normalizeBoolean(form.showNoteMeta, true),
            favoritiesDocPrefix: normalizeString(
              form.favoritiesDocPrefix,
              "❤",
            ),
            useBuiltinDocIcon: normalizeBoolean(form.useBuiltinDocIcon, false),
            favoritesNotebookId: normalizeString(form.favoritesNotebookId),
            favoritesGroupingEnabled: mobileAdvancedEnabled
              ? normalizeBoolean(form.favoritesGroupingEnabled, false)
              : (originalMobileFavGrouping ?? normalizeBoolean(form.favoritesGroupingEnabled, false)),
            favoritesGroupIds: mobileAdvancedEnabled
              ? normalizeString(form.favoritesGroupIds)
              : (originalMobileFavIds ?? normalizeString(form.favoritesGroupIds)),
            showFavFloatDoc: false,
            favFloatDocShowTime: 0.1,
          }),
        };
      case "recent-journals":
        return {
          ...base,
          data: withExistingData({
            limit: normalizeNumber(form.limit, 5),
            recentJournalsShowType: normalizeString(
              form.recentJournalsShowType,
              "list",
            ),
            recentJournalsCalendarIcon: normalizeString(
              form.recentJournalsCalendarIcon,
              "📝",
            ),
            recentJournalsCalendarIconSize: normalizeNumber(
              form.recentJournalsCalendarIconSize,
              16,
            ),
            useBuiltinDocIcon: normalizeBoolean(form.useBuiltinDocIcon, false),
            showLatestDailyNotesFloatDoc: false,
            latestDailyNotesFloatDocShowTime: 0.1,
          }),
        };
      case "TaskMan":
        return {
          ...base,
          data: withExistingData({
            TaskManTitle: normalizeString(form.TaskManTitle, "📋任务管理"),
            tasksNotebookId: normalizeString(form.tasksNotebookId),
            showCompletedTasks: normalizeBoolean(form.showCompletedTasks, true),
            showTasksDetails: normalizeBoolean(form.showTasksDetails, true),
          }),
        };
      case "countdown":
        return {
          ...base,
          data: withExistingData({
            countdownStyle: normalizeString(form.countdownStyle, "list1"),
            countdownDisplaySystem:
              form.countdownDisplaySystem === "classic"
                ? "classic"
                : "center",
            countdownView: normalizeCountdownWidgetView(form.countdownView),
            countdownCard1BgSelect: normalizeString(
              form.countdownCard1BgSelect,
              "remote",
            ),
            countdownCard1RemoteBg: normalizeString(
              form.countdownCard1RemoteBg,
              defaultBackgrounds.countdownCard1,
            ),
            countdownCard1LocalBg: normalizeString(form.countdownCard1LocalBg),
            countdownCard2BgColor: normalizeString(
              form.countdownCard2BgColor,
              "#000000",
            ),
            countdownList2BgColor: normalizeString(
              form.countdownList2BgColor,
              "#000000",
            ),
          }),
        };
      case "weather":
        return {
          ...base,
          data: withExistingData({
            cityName: normalizeString(form.cityName),
            cityCode: normalizeString(form.cityCode),
            weatherStyle: normalizeString(form.weatherStyle, "default"),
          }),
        };
      case "HOT":
        return {
          ...base,
          data: withExistingData({
            source: normalizeString(form.source, "bilibili"),
          }),
        };
      case "timedate":
        return {
          ...base,
          data: withExistingData({
            timeType: normalizeString(form.timeType, "classic"),
            showSeconds: normalizeBoolean(form.showSeconds, true),
            dateFormat: normalizeString(form.dateFormat, "YYYY年MM月DD日"),
            showLunar: normalizeBoolean(form.showLunar, true),
            showZodiac: normalizeBoolean(form.showZodiac, true),
            showSolarTerm: normalizeBoolean(form.showSolarTerm, true),
            showWeek: normalizeBoolean(form.showWeek, true),
            showDate: normalizeBoolean(form.showDate, true),
            morningImageType: normalizeString(form.morningImageType, "remote"),
            afternoonImageType: normalizeString(
              form.afternoonImageType,
              "remote",
            ),
            nightImageType: normalizeString(form.nightImageType, "remote"),
            morningBgUrl: normalizeString(
              form.morningBgUrl,
              defaultBackgrounds.timedateMorning,
            ),
            afternoonBgUrl: normalizeString(
              form.afternoonBgUrl,
              defaultBackgrounds.timedateAfternoon,
            ),
            nightBgUrl: normalizeString(
              form.nightBgUrl,
              defaultBackgrounds.timedateNight,
            ),
            morningBgImage: form.morningBgImage || null,
            afternoonBgImage: form.afternoonBgImage || null,
            nightBgImage: form.nightBgImage || null,
            timedateFontSize: normalizeNumber(form.timedateFontSize, 3),
            simple1Size: normalizeNumber(form.simple1Size, 3),
            simple1FontWeight: normalizeNumber(form.simple1FontWeight, 4),
            simple1ShowSecond: normalizeBoolean(form.simple1ShowSecond, true),
            simple1ShowDate: normalizeBoolean(form.simple1ShowDate, true),
            simple2BgSelect: normalizeString(form.simple2BgSelect, "remote"),
            simple2RemoteBg: normalizeString(
              form.simple2RemoteBg,
              defaultBackgrounds.simple2,
            ),
            simple2LocalBg: normalizeString(form.simple2LocalBg),
            dial1ShowSecond: normalizeBoolean(form.dial1ShowSecond, true),
            dial1ShowMarkers: normalizeBoolean(form.dial1ShowMarkers, true),
            dial1ShowDate: normalizeBoolean(form.dial1ShowDate, true),
            dial2ShowSecond: normalizeBoolean(form.dial2ShowSecond, true),
            dial2ShowMarkers: normalizeBoolean(form.dial2ShowMarkers, true),
            dial2ShowDate: normalizeBoolean(form.dial2ShowDate, true),
            dial3ShowSecond: normalizeBoolean(form.dial3ShowSecond, true),
            dial4ShowSecond: normalizeBoolean(form.dial4ShowSecond, true),
            dial5ShowSecond: normalizeBoolean(form.dial5ShowSecond, true),
            dial6ShowSecond: normalizeBoolean(form.dial6ShowSecond, true),
            dial7ShowSecond: normalizeBoolean(form.dial7ShowSecond, true),
            dial8ShowSecond: normalizeBoolean(form.dial8ShowSecond, true),
            dial9ShowSecond: normalizeBoolean(form.dial9ShowSecond, true),
          }),
        };
      case "focus":
        return {
          ...base,
          data: withExistingData({
            focusImageType: normalizeString(form.focusImageType, "remote"),
            focusBgImage: normalizeString(
              form.focusBgImage,
              defaultBackgrounds.focus,
            ),
            focusLocalImage: form.focusLocalImage || null,
            breakImageType: normalizeString(form.breakImageType, "remote"),
            breakBgImage: normalizeString(
              form.breakBgImage,
              defaultBackgrounds.focusBreak,
            ),
            breakLocalImage: form.breakLocalImage || null,
          }),
        };
      case "sql":
        return {
          ...base,
          data: withExistingData({
            sqlTitle: normalizeString(form.sqlTitle, "SQL 查询结果"),
            sqlInput: normalizeString(form.sqlInput),
            columnOrder: normalizeString(form.columnOrder),
            hiddenFields: normalizeString(form.hiddenFields),
          }),
        };
      case "heatmap":
        return {
          ...base,
          data: withExistingData({
            timeRangeType: normalizeString(form.timeRangeType, "past"),
            heatmapTitle: normalizeString(form.heatmapTitle),
            pastMonthCount: Math.max(
              1,
              Math.min(12, normalizeNumber(form.pastMonthCount, 6)),
            ),
            showLabel: normalizeBoolean(form.showLabel, true),
            selectedColorPreset: normalizeString(
              form.selectedColorPreset,
              "github",
            ),
            customColor: normalizeString(form.customColor, "#1ea769"),
            heatmapCountType: normalizeString(form.heatmapCountType, "block"),
          }),
        };
      case "TaskManPlus":
        return {
          ...base,
          data: withExistingData({
            TaskManPlusTitle: normalizeString(
              form.TaskManPlusTitle,
              "📋任务管理Plus",
            ),
            isCustomFilter: normalizeBoolean(form.isCustomFilter, false),
            internalFilter: normalizeString(form.internalFilter, "all"),
            customFilter: normalizeString(form.customFilter),
            tasksSort: normalizeString(form.tasksSort, "startdate"),
          }),
        };
      case "quick-notes":
        return {
          ...base,
          data: withExistingData({
            quickNotesTitle: normalizeString(form.quickNotesTitle, "快速笔记"),
            quickNotesSort: normalizeString(form.quickNotesSort, "DOC_ASC"),
          }),
        };
      case "dailyQuote":
        return {
          ...base,
          data: withExistingData({
            dailyQuoteMode: normalizeString(form.dailyQuoteMode, "custom"),
            customDailyQuoteContent: normalizeString(
              form.customDailyQuoteContent,
            ),
            dailyQuoteSource: normalizeString(form.dailyQuoteSource, "classic"),
            dailyQuoteAiPrompt: normalizeDailyQuoteAiPrompt(form.dailyQuoteAiPrompt),
            dailyQuoteAiUseMemory: normalizeDailyQuoteAiUseMemory(form.dailyQuoteAiUseMemory),
            dailyQuoteFontSize: normalizeNumber(form.dailyQuoteFontSize, 1),
            dailyQuoteBgSelect: normalizeString(
              form.dailyQuoteBgSelect,
              "remote",
            ),
            dailyQuoteRemoteBg: normalizeString(
              form.dailyQuoteRemoteBg,
              defaultBackgrounds.dailyQuote,
            ),
            dailyQuoteLocalBg: normalizeString(form.dailyQuoteLocalBg),
          }),
        };
      case "visualChart":
        const visualChart = existingConfig?.type === "visualChart"
          ? visualChartConfigFromWidgetContent(existingConfig)
          : createDefaultVisualChartConfig();
        return {
          ...base,
          data: withExistingData({
            visualChartType: visualChart.chartType,
            visualChart,
          }),
        };
      case "globalCalendar": {
        const calendar = normalizeGlobalCalendarConfig({
          ...form,
          sources: {
            tasks: normalizeBoolean(form.calendarSourceTasks, true),
            diary: normalizeBoolean(form.calendarSourceDiary, true),
            countdown: normalizeBoolean(form.calendarSourceCountdown, true),
          },
        });
        return { ...base, data: withExistingData(calendar) };
      }
      case "musicPlayer":
        return {
          ...base,
          data: withExistingData({
            musicFolderPath: normalizeString(form.musicFolderPath),
            sourceMode: "subsonic",
            cloudStreamQuality: normalizeString(form.cloudStreamQuality, "192"),
            cloudTranscodeFormat: normalizeString(form.cloudStreamQuality, "192") === "original" ? "auto" : "mp3",
            autoPlay: normalizeBoolean(form.autoPlay, false),
          }),
        };
      case "almanac":
        return {
          ...base,
          data: withExistingData({
            almanacStyle: normalizeString(form.almanacStyle, "classic"),
          }),
        };
      case "stikynot":
        return {
          ...base,
          data: withExistingData({
            stikynotStyle: normalizeString(form.stikynotStyle, "default"),
          }),
        };
      case "News":
        return {
          ...base,
          data: withExistingData({
            NewsType: normalizeString(form.NewsType, "daily-news-bulletin"),
          }),
        };
      case "childDocs":
        return {
          ...base,
          data: withExistingData({
            childDocsTitle: normalizeString(form.childDocsTitle, "📄子文档"),
            childDocsPrefix: normalizeString(form.childDocsPrefix, "📄"),
            useBuiltinDocIcon: normalizeBoolean(form.useBuiltinDocIcon, false),
            showChildDocsDetails: normalizeBoolean(
              form.showChildDocsDetails,
              true,
            ),
            childDocsParentId: normalizeString(form.childDocsParentId),
            childDocsSortOrder: normalizeString(
              form.childDocsSortOrder,
              "updated",
            ),
            showChildDocsFloatDoc: false,
            childDocsFloatDocShowTime: 0.1,
          }),
        };
      case "constellation":
        return {
          ...base,
          data: withExistingData({
            selectedConstellation: normalizeConstellationValue(form.selectedConstellation),
            constellationStyle: normalizeConstellationStyle(form.constellationStyle),
          }),
        };
      case "historyDays":
        return {
          ...base,
          data: withExistingData({
            historyDaysType: normalizeString(form.historyDaysType, "list"),
          }),
        };
      case "statisticalCard":
        return {
          ...base,
          data: withExistingData({
            statisticalCardTitle: normalizeString(
              form.statisticalCardTitle,
              "统计卡片",
            ),
            statisticalCardTitleSize: normalizeNumber(
              form.statisticalCardTitleSize,
              1,
            ),
            statisticalCardTitleColor: normalizeString(
              form.statisticalCardTitleColor,
              "#000000",
            ),
            statisticalCardContent: normalizeString(
              form.statisticalCardContent,
              "notebooksCount",
            ),
            statisticalCardCountSize: normalizeNumber(
              form.statisticalCardCountSize,
              2,
            ),
            statisticalCardCountColor: normalizeString(
              form.statisticalCardCountColor,
              "#000000",
            ),
            customSQLCount: normalizeString(form.customSQLCount),
          }),
        };
      case "PicCaro":
        return {
          ...base,
          data: withExistingData({
            PicFolderPath: normalizeString(form.PicFolderPath),
            PicAutoPlay: normalizeBoolean(form.PicAutoPlay, false),
            PicInterval: normalizeNumber(form.PicInterval, 3),
            PicNavigation: normalizeBoolean(form.PicNavigation, false),
            PicPagination: normalizeBoolean(form.PicPagination, false),
            PicPaginationType: normalizeString(
              form.PicPaginationType,
              "bullets",
            ),
            PicPaginationDyBu: normalizeBoolean(form.PicPaginationDyBu, false),
            PicPaginationPrOp: normalizeBoolean(form.PicPaginationPrOp, false),
            PicEffect: normalizeString(form.PicEffect, "slide"),
            PicSlidesPerView: normalizeString(form.PicSlidesPerView, "1"),
            PicRandomSwitch: normalizeBoolean(form.PicRandomSwitch, false),
          }),
        };
      case "CYBMOK":
        return {
          ...base,
          data: withExistingData({
            CMKnockSound: normalizeString(form.CMKnockSound, "普通"),
          }),
        };
      case "countdownTimer":
        return {
          ...base,
          data: withExistingData({
            advancedEnabled: normalizeBoolean(form.advancedEnabled, false),
            countdownTimerStyle: normalizeString(
              form.countdownTimerStyle,
              "default",
            ),
          }),
        };
      case "fixedAssets":
        return {
          ...base,
          data: withExistingData({
            fixedAssetsTitle: normalizeString(
              form.fixedAssetsTitle,
              "固定资产",
            ),
            fixedAssetsListLimit: normalizeNumber(form.fixedAssetsListLimit, 6),
            fixedAssetsSortBy: normalizeString(
              form.fixedAssetsSortBy,
              "updated",
            ),
            fixedAssetsShowHourly: normalizeBoolean(
              form.fixedAssetsShowHourly,
              true,
            ),
            fixedAssetsShowMonthly: normalizeBoolean(
              form.fixedAssetsShowMonthly,
              true,
            ),
            fixedAssetsShowWeekly: normalizeBoolean(
              form.fixedAssetsShowWeekly,
              false,
            ),
            fixedAssetsShowQuarterly: normalizeBoolean(
              form.fixedAssetsShowQuarterly,
              false,
            ),
            fixedAssetsShowYearly: normalizeBoolean(
              form.fixedAssetsShowYearly,
              false,
            ),
            fixedAssetsItemCostPeriod: normalizeString(
              form.fixedAssetsItemCostPeriod,
              "day",
            ),
          }),
        };
      case "accounting":
        return {
          ...base,
          data: withExistingData({
            accountingTitle: normalizeString(form.accountingTitle, "记账"),
            accountingHomeRecentLimit: normalizeNumber(
              form.accountingHomeRecentLimit,
              5,
            ),
            accountingShowBudget: normalizeBoolean(
              form.accountingShowBudget,
              true,
            ),
            accountingShowRecentRecords: normalizeBoolean(
              form.accountingShowRecentRecords,
              true,
            ),
          }),
        };
      case "reviewDocs":
        return {
          ...base,
          data: withExistingData({
            reviewDocsTitle: normalizeString(
              form.reviewDocsTitle,
              "📚复习文档",
            ),
            reviewDocsLimit: normalizeNumber(form.reviewDocsLimit, 20),
            reviewDocsDefaultView: normalizeString(
              form.reviewDocsDefaultView,
              "due",
            ),
            reviewDocsShowFuture: normalizeBoolean(
              form.reviewDocsShowFuture,
              true,
            ),
            reviewDocsFutureDays: normalizeNumber(form.reviewDocsFutureDays, 7),
            reviewDocsShowDocs: normalizeBoolean(form.reviewDocsShowDocs, true),
            reviewDocsShowBlocks: normalizeBoolean(
              form.reviewDocsShowBlocks,
              true,
            ),
            reviewDocsShowNote: normalizeBoolean(form.reviewDocsShowNote, true),
            reviewDocsShowPath: normalizeBoolean(form.reviewDocsShowPath, true),
            reviewDocsShowStats: normalizeBoolean(
              form.reviewDocsShowStats,
              true,
            ),
            reviewDocsSortBy: normalizeString(form.reviewDocsSortBy, "dueAsc"),
            reviewDocsShowFloatDoc: false,
            reviewDocsFloatDocShowTime: 0.1,
            reviewDocsDefaultIntervals: normalizeString(
              form.reviewDocsDefaultIntervals,
              "0,1,2,4,7,15,30,60",
            ),
          }),
        };
      case "conditionDocs":
        return {
          ...base,
          data: withExistingData({
            conditionDocsTitle: normalizeString(
              form.conditionDocsTitle,
              "📄条件文档",
            ),
            conditionDocsCondition: normalizeString(
              form.conditionDocsCondition,
              "keyword",
            ),
            conditionDocsKeyPosition: normalizeString(
              form.conditionDocsKeyPosition,
              "anywhere",
            ),
            conditionDocsKeyWord: normalizeString(form.conditionDocsKeyWord),
            conditionDocsSortOrder: normalizeString(
              form.conditionDocsSortOrder,
              "updated",
            ),
            useBuiltinDocIcon: normalizeBoolean(form.useBuiltinDocIcon, false),
            showConditionDocsFloatDoc: false,
            conditionDocsFloatDocShowTime: 0.1,
            conditionDocsTag: normalizeString(form.conditionDocsTag),
          }),
        };
      case "enhancedDiary":
        return {
          ...base,
          data: withExistingData({}),
        };
      default:
        return {
          ...base,
          data: existingConfig?.type === widgetType ? existingConfig.data : {},
        };
    }
  }

  async function submit(): Promise<void> {
    if (isSaving) return;
    if (["countdown", "visualChart"].includes(widgetType) && !plugin?.ADVANCED) {
      showMessage(
        t("mobile.form.widgetRequiresAVipMembershipYourExistingDataIsKept", { value1: title }),
        4000,
      );
      return;
    }
    isSaving = true;

    try {
      const contentTypeJson = buildWidgetConfig();
      await onConfirm(JSON.stringify(contentTypeJson));
    } finally {
      isSaving = false;
    }
  }

  function option(value: string | number, label: string, disabled?: boolean): FieldOption {
    return disabled === undefined ? { value, label } : { value, label, disabled };
  }

  function premiumOption(
    value: string | number,
    label: string,
    requiresAdvanced: boolean,
  ): FieldOption {
    return {
      ...option(value, label, requiresAdvanced && !mobileAdvancedEnabled),
      requiresAdvanced,
    };
  }

  function toPremiumSelectOptions(options: FieldOption[] | undefined): PremiumSelectOption[] {
    return (options || []).map((item) => ({
      value: String(item.value),
      label: item.label,
      requiresAdvanced: item.requiresAdvanced === true,
      disabled: item.disabled === true,
    }));
  }

  function getFields(type: string, state: FormState): MobileField[] {
    const titleField = (key: string, placeholder: string): MobileField => ({
      key,
      type: "text",
      label: t("widget.latestDocs.settings.title"),
      placeholder,
    });

    const limitField = (
      key = "limit",
      label = t("mobile.form.itemsToShow"),
      max = 50,
    ): MobileField => ({
      key,
      type: "number",
      label,
      min: 1,
      max,
      step: 1,
    });

    const notebookField = (key: string): MobileField => ({
      key,
      type: "notebooks",
      label: t("widget.latestDocs.settings.notebooks"),
      description: t("mobile.form.leaveEmptyToIncludeAllNotebooks"),
    });

    switch (type) {
      case "latest-docs":
        return [
          { ...titleField("latestDocsTitle", t("widget.latestDocs.title")), label: t("widget.latestDocs.settings.title") },
          { key: "latestDocsPrefix", type: "text", label: t("widget.latestDocs.settings.icon") },
          limitField("limit", t("widget.latestDocs.settings.limit"), 20),
          {
            key: "latestDocsSortBy",
            type: "select",
            label: t("widget.latestDocs.settings.sort"),
            options: RECENT_DOCS_SORT_OPTIONS.map((item) =>
              option(item.value, t(`widget.latestDocs.sort.${item.value}`)),
            ),
          },
          {
            ...notebookField("docNotebookId"),
            label: t("widget.latestDocs.settings.notebooks"),
            description: t("widget.latestDocs.settings.notebooksDescription"),
          },
          {
            key: "useBuiltinDocIcon",
            type: "switch",
            label: t("widget.latestDocs.settings.builtinIconDescription"),
          },
          {
            key: "showLatestDocDetails",
            type: "switch",
            label: t("widget.latestDocs.settings.details"),
          },
        ];
      case "favorites":
        return [
          titleField("favoritiesTitle", t("widget.favorites.title")),
          { key: "favoritiesDocPrefix", type: "text", label: t("widget.latestDocs.settings.icon") },
          notebookField("favoritesNotebookId"),
          {
            key: "favoritiesSortOrder",
            type: "select",
            label: t("widget.docs.sortBy"),
            options: FAVORITES_SORT_OPTIONS.map((item) =>
              option(item.value, item.label),
            ),
          },
          { key: "showNoteMeta", type: "switch", label: t("widget.latestDocs.settings.details") },
          {
            key: "useBuiltinDocIcon",
            type: "switch",
            label: t("mobile.form.preferDocumentIcons"),
          },
          {
            key: "favoritesGroupingEnabled",
            type: "switch",
            label: t("mobile.form.groupDocuments"),
            vipOnly: true,
          },
        ];
      case "recent-journals":
        return [
          limitField(),
          {
            key: "recentJournalsShowType",
            type: "select",
            label: t("mobile.form.view"),
            options: [option("list", t("widget.docs.list")), option("calendar", t("workspaces.diary.calendar"))],
          },
          {
            key: "recentJournalsCalendarIcon",
            type: "text",
            label: t("mobile.form.diaryIcon"),
          },
          {
            key: "recentJournalsCalendarIconSize",
            type: "number",
            label: t("widget.docs.iconSize"),
            min: 10,
            max: 40,
          },
          {
            key: "useBuiltinDocIcon",
            type: "switch",
            label: t("mobile.form.preferDocumentIcons"),
          },
        ];
      case "childDocs":
        return [
          titleField("childDocsTitle", t("widget.childDocs.title")),
          { key: "childDocsPrefix", type: "text", label: t("widget.latestDocs.settings.icon") },
          {
            key: "childDocsParentId",
            type: "text",
            label: t("workspaces.diary.parentDocumentId"),
            placeholder: t("mobile.form.leaveEmptyToUseTheCurrentDocument"),
          },
          {
            key: "childDocsSortOrder",
            type: "select",
            label: t("widget.docs.sortBy"),
            options: [
              option("updated", t("mobile.form.lastUpdated")),
              option("created", t("mobile.form.dateCreated")),
              option("name", t("mobile.form.name")),
            ],
          },
          {
            key: "showChildDocsDetails",
            type: "switch",
            label: t("widget.latestDocs.settings.details"),
          },
          {
            key: "useBuiltinDocIcon",
            type: "switch",
            label: t("mobile.form.preferDocumentIcons"),
          },
        ];
      case "conditionDocs":
        return [
          titleField("conditionDocsTitle", t("widget.conditionDocs.title")),
          {
            key: "conditionDocsCondition",
            type: "select",
            label: t("mobile.form.filterBy"),
            options: [option("keyword", t("widget.docs.keyword")), option("tag", t("widget.tasks.tags"))],
          },
          {
            key: "conditionDocsKeyPosition",
            type: "select",
            label: t("widget.docs.matchKeywordIn"),
            options: [
              option("anywhere", t("widget.docs.anywhere")),
              option("title", t("widget.media.title")),
              option("path", t("mobile.form.path")),
            ],
          },
          {
            key: "conditionDocsKeyWord",
            type: "text",
            label: t("widget.docs.keyword"),
          },
          { key: "conditionDocsTag", type: "text", label: t("widget.tasks.tags") },
          {
            key: "conditionDocsSortOrder",
            type: "select",
            label: t("widget.docs.sortBy"),
            options: [
              option("updated", t("mobile.form.lastUpdated")),
              option("created", t("mobile.form.dateCreated")),
              option("name", t("mobile.form.name")),
            ],
          },
          {
            key: "useBuiltinDocIcon",
            type: "switch",
            label: t("mobile.form.preferDocumentIcons"),
          },
        ];
      case "reviewDocs":
        return [
          titleField("reviewDocsTitle", t("widget.reviewDocs.title")),
          {
            key: "reviewDocsStorageInfo",
            type: "info",
            label:
              t("mobile.form.reviewPlansUseALocalIndexAllReviewWidgetsShare"),
          },
          limitField("reviewDocsLimit"),
          {
            key: "reviewDocsDefaultView",
            type: "select",
            label: t("workspaces.review.defaultView"),
            options: [option("due", t("mobile.form.due")), option("all", t("mobile.all"))],
          },
          {
            key: "reviewDocsSortBy",
            type: "select",
            label: t("widget.docs.sortBy"),
            options: [
              option("dueAsc", t("mobile.form.earliestDueFirst")),
              option("dueDesc", t("mobile.form.latestDueFirst")),
              option("updated", t("widget.docs.lastUpdated")),
            ],
          },
          {
            key: "reviewDocsShowFuture",
            type: "switch",
            label: t("mobile.form.showUpcomingReviews"),
          },
          {
            key: "reviewDocsFutureDays",
            type: "number",
            label: t("mobile.form.daysAhead"),
            min: 1,
            max: 365,
          },
          {
            key: "reviewDocsShowDocs",
            type: "switch",
            label: t("workspaces.review.showDocuments"),
          },
          {
            key: "reviewDocsShowBlocks",
            type: "switch",
            label: t("workspaces.review.showBlocks"),
          },
          {
            key: "reviewDocsShowPath",
            type: "switch",
            label: t("mobile.form.showPaths"),
          },
          {
            key: "reviewDocsShowStats",
            type: "switch",
            label: t("mobile.form.showStatistics"),
          },
        ];
      case "TaskMan":
        return [
          titleField("TaskManTitle", t("widget.taskMan.title")),
          notebookField("tasksNotebookId"),
          {
            key: "showCompletedTasks",
            type: "switch",
            label: t("mobile.form.showCompletedTasks"),
          },
          {
            key: "showTasksDetails",
            type: "switch",
            label: t("widget.tasks.showTaskDetails"),
          },
        ];
      case "TaskManPlus":
        return [
          titleField("TaskManPlusTitle", t("widget.taskManPlus.title")),
          {
            key: "isCustomFilter",
            type: "switch",
            label: t("mobile.form.useACustomFilter"),
          },
          ...(state.isCustomFilter
            ? [
                {
                  key: "customFilter",
                  type: "textarea",
                  label: t("widget.tasks.filterSyntax"),
                  rows: 5,
                } as MobileField,
              ]
            : [
                {
                  key: "internalFilter",
                  type: "select",
                  label: t("mobile.form.filter"),
                  options: [
                    option("all", t("widget.tasks.allTasks")),
                    option("uncompleted", t("mobile.form.openTasks")),
                    option("completed", t("widget.tasks.completedTasks")),
                    option("today", t("widget.tasks.todaySTasks")),
                    option("tomorrow", t("widget.tasks.tomorrowSTasks")),
                    option("mostImportant", t("mobile.form.importantTasks")),
                  ],
                } as MobileField,
              ]),
          {
            key: "tasksSort",
            type: "select",
            label: t("widget.docs.sortBy"),
            options: [
              option("startdate", t("widget.tasks.startDate")),
              option("deadline", t("widget.tasks.dueDate")),
              option("priority", t("widget.tasks.priority")),
            ],
          },
        ];
      case "quick-notes":
        return [
          titleField("quickNotesTitle", t("widget.quickNotes.title")),
          {
            key: "quickNotesSort",
            type: "select",
            label: t("widget.docs.sortBy"),
            options: [
              option("DOC_ASC", t("widget.tasks.documentOrder")),
              option("DOC_INV", t("widget.tasks.reverseDocumentOrder")),
              option("UPD", t("widget.docs.lastUpdated")),
              option("CRE", t("mobile.form.dateCreatedDetail")),
            ],
          },
        ];
      case "countdown":
        return [
          {
            key: "countdownStorageInfo",
            type: "info",
            label:
              t("mobile.form.pluginStoresAnniversariesLocallyAndSharesThemAcrossAnniversaryWidgets"),
          },
        ];
      case "countdownTimer":
        return [
          {
            key: "countdownTimerStyle",
            type: "select",
            label: t("mobile.form.timerStyle"),
            options: [option("default", t("settings.default")), option("ring1", t("mobile.form.ring1"))],
          },
          {
            key: "advancedEnabled",
            type: "switch",
            label: t("mobile.form.enableAdvancedFeatures"),
          },
        ];
      case "heatmap":
        return [
          titleField("heatmapTitle", t("widget.heatmap.title")),
          {
            key: "pastMonthCount",
            type: "number",
            label: t("mobile.form.showMonths"),
            min: 1,
            max: 12,
          },
          { key: "showLabel", type: "switch", label: t("workspaces.countdown.option.showtags") },
          {
            key: "selectedColorPreset",
            type: "select",
            label: t("mobile.form.colorScheme"),
            options: [
              option("github", t("widget.viz.githubGreen")),
              option("blue", t("widget.viz.blue")),
              option("custom", t("mobile.custom")),
            ],
          },
          ...(state.selectedColorPreset === "custom"
            ? [
                {
                  key: "customColor",
                  type: "color",
                  label: t("mobile.customColor"),
                } as MobileField,
              ]
            : []),
          {
            key: "heatmapCountType",
            type: "select",
            label: t("mobile.form.count"),
            options: [
                option("block", t("mobile.form.blocks")),
                premiumOption("words", t("mobile.form.words"), isPremiumHeatmapCountType("words")),
                premiumOption("documentCreated", t("widget.viz.documentsCreated2"), isPremiumHeatmapCountType("documentCreated")),
                premiumOption("documentUpdated", t("widget.viz.documentsUpdated2"), isPremiumHeatmapCountType("documentUpdated")),
            ],
          },
        ];
      case "visualChart":
        return [
          {
            key: "visualChartConsoleInfo",
            type: "info",
            label: t("mobile.form.openTheChartWorkspace"),
            description: t("mobile.form.afterAddingTheChartUseItsSettingsButtonToConfigure"),
          },
        ];
      case "globalCalendar":
        return [
          { key: "title", type: "text", label: t("widget.latestDocs.settings.title") },
          {
            key: "weekStartsOn",
            type: "select",
            label: t("mobile.form.firstDayOfTheWeek"),
            options: [option(1, t("workspaces.calendar.monday")), option(0, t("workspaces.calendar.sunday"))],
          },
          { key: "showAdjacentDays", type: "switch", label: t("mobile.form.showDatesFromAdjacentMonths") },
          { key: "showEventCount", type: "switch", label: t("mobile.form.showDailyEventCounts") },
          { key: "maxPreviewEvents", type: "number", label: t("mobile.form.eventsToPreviewPerDay"), min: 1, max: 8 },
          {
            key: "defaultDetailView",
            type: "select",
            label: t("mobile.form.defaultCalendarView"),
            options: [option("month", t("workspaces.calendar.month")), option("agenda", t("mobile.form.agenda"))],
          },
          { key: "calendarSourceTasks", type: "switch", label: t("mobile.form.showTasks") },
          { key: "calendarSourceDiary", type: "switch", label: t("mobile.form.showEnhancedDiaryEntries") },
          { key: "calendarSourceCountdown", type: "switch", label: t("mobile.form.showAnniversariesAndCountdowns") },
        ];
      case "sql":
        return [
          titleField("sqlTitle", t("widget.sql.title")),
          {
            key: "sqlInput",
            type: "textarea",
            label: t("mobile.form.sqlQuery"),
            rows: 6,
          },
          {
            key: "columnOrder",
            type: "text",
            label: t("mobile.form.columnOrder"),
            description: t("mobile.form.separateFieldsWithCommas"),
          },
          {
            key: "hiddenFields",
            type: "text",
            label: t("widget.viz.hiddenFields"),
            description: t("mobile.form.separateFieldsWithCommas"),
          },
        ];
      case "statisticalCard":
        return [
          titleField("statisticalCardTitle", t("widget.statisticalCard.title")),
          {
            key: "statisticalCardContent",
            type: "select",
            label: t("widget.viz.metric2"),
            options: [
              option("notebooksCount", t("widget.viz.notebooks")),
              option("docsCount", t("widget.viz.documents")),
              option("blocksCount", t("widget.viz.blocks2")),
              option("wordsCount", t("mobile.form.words")),
              option("tasksCount", t("widget.viz.tasks")),
              option("doneTasksCount", t("widget.tasks.completedTasks")),
              option("undoneTasksCount", t("mobile.form.openTasks")),
              option("dailyNotesCount", t("mobile.form.diaryEntries")),
              option("tagsCount", t("widget.viz.tags")),
              option("citationCount", t("mobile.form.blockReferences")),
              option("codeBlocksCount", t("widget.viz.codeBlocks")),
              option("mathBlocksCount", t("mobile.form.mathBlocks")),
              option("headingBlocksCount", t("mobile.form.headingBlocks")),
              option("paragraphBlocksCount", t("mobile.form.paragraphBlocks")),
              option("dueTodayTasksCount", t("widget.viz.tasksDueToday")),
              option("overdueTasksCount", t("widget.viz.overdueTasks")),
              option("highPriorityTasksCount", t("widget.viz.highPriorityTasks")),
              option("unscheduledTasksCount", t("widget.viz.unscheduledTasks")),
              option("customSQLCount", t("mobile.form.sqlResultCount")),
            ],
          },
          ...(state.statisticalCardContent === "customSQLCount"
            ? [
                {
                  key: "customSQLCount",
                  type: "textarea",
                  label: t("widget.viz.customSql"),
                  rows: 5,
                } as MobileField,
              ]
            : []),
          {
            key: "statisticalCardTitleSize",
            type: "number",
            label: t("widget.viz.titleSize"),
            min: 1,
            max: 6,
          },
          {
            key: "statisticalCardCountSize",
            type: "number",
            label: t("widget.viz.numberSize"),
            min: 1,
            max: 8,
          },
          {
            key: "statisticalCardTitleColor",
            type: "color",
            label: t("widget.viz.titleColor"),
          },
          {
            key: "statisticalCardCountColor",
            type: "color",
            label: t("widget.viz.numberColor"),
          },
        ];
      case "timedate":
        return [
          {
            key: "timeType",
            type: "select",
            label: t("mobile.form.style"),
            options: [
              option("classic", t("theme.classic.name")),
              option("simple1", t("mobile.form.minimal1")),
              option("simple2", t("mobile.form.minimal2")),
              option("dial1", t("mobile.form.clockFace1")),
              option("dial2", t("mobile.form.clockFace2")),
              premiumOption("dial3", t("mobile.form.clockFace3"), isPremiumTimedateMode("dial3")),
              premiumOption("dial4", t("mobile.form.clockFace4"), isPremiumTimedateMode("dial4")),
              premiumOption("dial5", t("mobile.form.clockFace5"), isPremiumTimedateMode("dial5")),
              premiumOption("dial6", t("mobile.form.clockFace6"), isPremiumTimedateMode("dial6")),
              premiumOption("dial7", t("mobile.form.clockFace7"), isPremiumTimedateMode("dial7")),
              premiumOption("dial8", t("mobile.form.clockFace8"), isPremiumTimedateMode("dial8")),
              premiumOption("dial9", t("mobile.form.clockFace9"), isPremiumTimedateMode("dial9")),
            ],
          },
          { key: "showSeconds", type: "switch", label: t("widget.time.showSeconds2") },
          { key: "showDate", type: "switch", label: t("widget.time.showDate") },
          { key: "showWeek", type: "switch", label: t("mobile.form.showDayOfWeek") },
          { key: "showLunar", type: "switch", label: t("widget.time.showLunarDate") },
          { key: "showZodiac", type: "switch", label: t("mobile.form.showChineseZodiac") },
          {
            key: "showSolarTerm",
            type: "switch",
            label: t("mobile.form.showSolarTerms"),
          },
          {
            key: "dateFormat",
            type: "text",
            label: t("widget.time.dateFormat"),
          },
          {
            key: "timedateFontSize",
            type: "number",
            label: t("widget.time.fontSize"),
            min: 1,
            max: 8,
          },
        ];
      case "dailyQuote":
        return [
          {
            key: "dailyQuoteMode",
            type: "select",
            label: t("mobile.form.quoteSource"),
            options: [
              option("custom", t("mobile.custom")),
              premiumOption("ai", t("mobile.form.aiGenerated"), isPremiumDailyQuoteMode("ai")),
              premiumOption("remote", t("mobile.form.onlineQuotes"), isPremiumDailyQuoteMode("remote")),
            ],
          },
          ...(state.dailyQuoteMode === "custom"
            ? [
                {
                  key: "customDailyQuoteContent",
                  type: "textarea",
                  label: t("mobile.form.customContent"),
                  rows: 4,
                } as MobileField,
              ]
            : state.dailyQuoteMode === "ai"
              ? [
                  {
                    key: "dailyQuoteAiPrompt",
                    type: "textarea",
                    label: t("mobile.form.aiInstructions"),
                    description: t("mobile.form.describeTheToneAndStyleOfTheQuote"),
                    rows: 4,
                    maxLength: DAILY_QUOTE_AI_PROMPT_MAX_LENGTH,
                    vipOnly: true,
                  } as MobileField,
                  {
                    key: "dailyQuoteAiUseMemory",
                    type: "switch",
                    label: t("widget.news.useGlobalMemory"),
                    description: t("mobile.form.personalizeQuotesUsingGlobalMemoryInTheAiCenter"),
                    vipOnly: true,
                  } as MobileField,
                  {
                    key: "dailyQuoteAiInfo",
                    type: "info",
                    label: t("widget.news.modelAndCache"),
                    description: t("mobile.form.usesTheDefaultAiCenterModelGeneratesAQuoteDaily"),
                  } as MobileField,
                ]
              : [
                {
                  key: "dailyQuoteSource",
                  type: "select",
                  label: t("mobile.form.onlineSource"),
                  options: [
                    option("classic", t("theme.classic.name")),
                    option("celebrity", t("widget.news.famousQuotes")),
                    option("emotion", t("mobile.form.quotesAboutFeelings")),
                    option("gaoxiao", t("mobile.form.funnyQuotes")),
                    option("pyq", t("mobile.form.wechatMomentsQuotes")),
                    option("straybirdsZH", t("widget.news.strayBirdsChinese")),
                    option("straybirdsEN", t("widget.news.strayBirdsEnglish")),
                    option("lovegarden", t("widget.news.ipartmentQuotes")),
                  ],
                } as MobileField,
              ]),
          {
            key: "dailyQuoteFontSize",
            type: "number",
            label: t("widget.time.fontSize"),
            min: 1,
            max: 5,
          },
          {
            key: "dailyQuoteBgSelect",
            type: "select",
            label: t("mobile.background"),
            options: [option("remote", t("widget.common.remoteImage")), option("none", t("mobile.form.noBackground"))],
          },
          {
            key: "dailyQuoteRemoteBg",
            type: "text",
            label: t("mobile.form.backgroundUrl"),
          },
        ];
      case "weather":
        return [
          { key: "cityName", type: "text", label: t("widget.media.cityName") },
          { key: "cityCode", type: "text", label: t("mobile.form.cityCode") },
          {
            key: "weatherStyle",
            type: "select",
            label: t("mobile.form.style"),
            options: [
              option("default", t("settings.default")),
              premiumOption("simple1", t("mobile.form.minimal1Item1"), isPremiumWeatherStyle("simple1")),
              premiumOption("simple2", t("mobile.form.minimal2Item2"), isPremiumWeatherStyle("simple2")),
            ],
          },
        ];
      case "HOT":
        return [
          {
            key: "source",
            type: "select",
            label: t("mobile.form.trendingSource"),
            options: [
              option("bilibili", t("widget.news.bilibili")),
              option("acfun", t("widget.news.acfun")),
              option("weibo", t("mobile.form.weibo")),
              option("zhihu", t("widget.news.zhihu")),
              option("douyin", t("widget.news.douyin")),
              option("kuaishou", t("widget.news.kuaishou")),
              option("baidu", t("mobile.form.baiduTrending")),
              option("toutiao", t("widget.news.toutiao")),
              option("ithome", t("widget.news.itHome")),
              option("sspai", t("widget.news.sspai")),
            ],
          },
        ];
      case "custom-text":
        return [
          {
            key: "customText",
            type: "textarea",
            label: t("mobile.form.textContent"),
            rows: 8,
          },
        ];
      case "custom-web":
        return [
          {
            key: "url",
            type: "text",
            label: t("widget.custom.webAddress"),
            placeholder: "https://example.com",
          },
        ];
      case "custom-protyle":
        return [
          {
            key: "isRandomDoc",
            type: "switch",
            label: t("mobile.form.randomDocument"),
          },
          {
            key: "customBlockId",
            type: "text",
            label: t("mobile.form.documentOrBlockId"),
          },
          {
            key: "displayPreset",
            type: "select",
            label: t("widget.custom.layoutPreset"),
            description: t("mobile.form.immersiveModeHidesNavigationAndTheDocumentTitle"),
            options: [
              option("standard", t("widget.custom.standard")),
              option("compact", t("widget.custom.compact")),
              option("immersive", t("widget.custom.immersive")),
              option("custom", t("mobile.custom")),
            ],
          },
          {
            key: "showBreadcrumb",
            type: "switch",
            label: t("mobile.form.showTopNavigation"),
          },
          {
            key: "showDocumentTitle",
            type: "switch",
            label: t("widget.custom.showDocumentTitle"),
          },
          {
            key: "contentWidthMode",
            type: "select",
            label: t("widget.custom.contentWidth"),
            options: [option("system", t("widget.custom.followSiyuan")), option("full", t("widget.custom.fillWidget"))],
          },
          {
            key: "outerPadding",
            type: "select",
            label: t("mobile.form.outerMargin"),
            options: PROTYLE_OUTER_PADDING_OPTIONS.map((value) => option(value, `${value}px`)),
          },
          {
            key: "contentPadding",
            type: "select",
            label: t("widget.custom.contentPadding"),
            options: PROTYLE_CONTENT_PADDING_OPTIONS.map((value) => option(value, value === "system" ? t("widget.custom.followSiyuan") : `${value}px`)),
          },
          {
            key: "innerCard",
            type: "switch",
            label: t("widget.custom.innerCard"),
          },
        ];
      case "focus":
        return [
          {
            key: "focusStorageInfo",
            type: "info",
            label: t("mobile.form.allFocusTimerWidgetsShareLocallyStoredStatistics"),
          },
          {
            key: "focusImageType",
            type: "select",
            label: t("widget.time.focusBackground"),
            options: [option("remote", t("widget.common.remoteImage")), option("none", t("mobile.form.noBackground"))],
          },
          {
            key: "focusBgImage",
            type: "text",
            label: t("mobile.form.focusBackgroundUrl"),
          },
          {
            key: "breakImageType",
            type: "select",
            label: t("widget.time.breakBackground"),
            options: [option("remote", t("widget.common.remoteImage")), option("none", t("mobile.form.noBackground"))],
          },
          {
            key: "breakBgImage",
            type: "text",
            label: t("mobile.form.breakBackgroundUrl"),
          },
        ];
      case "musicPlayer":
        return [
          {
            key: "mobileMusicSourceInfo",
            type: "info",
            label: t("mobile.form.musicSourceNas"),
            description: t("mobile.form.useASubsonicOrOpensubsonicServerToPlayYourLibrary"),
          },
          {
            key: "cloudStreamQuality",
            type: "select",
            label: t("mobile.form.mobileStreamingQuality"),
            options: [option("original", t("widget.media.originalQuality")), option("320", "320 kbps"), option("192", t("mobile.form.item192KbpsRecommended")), option("128", "128 kbps")],
          },
          { key: "autoPlay", type: "switch", label: t("widget.media.autoplay"), description: t("mobile.form.yourDeviceMayRequireATapBeforeItCanPlay") },
        ];
      case "almanac":
        return [
          {
            key: "almanacStyle",
            type: "select",
            label: t("widget.media.almanacStyle"),
            options: [option("classic", t("theme.classic.name")), option("simple", t("theme.simple.name"))],
          },
        ];
      case "stikynot":
        return [
          {
            key: "stikynotStyle",
            type: "select",
            label: t("widget.tasks.stickyNoteStyle"),
            options: STIKYNOT_STYLE_PRESETS.map((preset) => option(preset.value, preset.label)),
          },
        ];
      case "News":
        return [
          {
            key: "NewsType",
            type: "select",
            label: t("mobile.form.newsSource"),
            options: [
              option("daily-news-bulletin", t("mobile.form.dailyBriefing")),
              option("daily-news-bulletin-v2", t("mobile.form.dailyBriefingV2")),
              option("daily-news-bulletin-v3", t("mobile.form.nationalHeadlines")),
              option("daily-news-bulletin-weather", t("mobile.form.dailyBriefingAndWeather")),
              option("daily-news-zhihu", t("widget.news.zhihuDaily")),
            ],
          },
        ];
      case "constellation":
        return [
          {
            key: "selectedConstellation",
            type: "select",
            label: t("widget.media.zodiacSign"),
            options: CONSTELLATION_OPTIONS.map((item) => option(item.value, t(item.labelKey))),
          },
          {
            key: "constellationStyle",
            type: "select",
            label: t("mobile.form.styleDetail"),
            options: CONSTELLATION_STYLE_OPTIONS.map((item) => option(item.value, t(item.labelKey))),
          },
        ];
      case "historyDays":
        return [
          {
            key: "historyDaysType",
            type: "select",
            label: t("mobile.form.view"),
            options: [option("list", t("widget.docs.list")), option("img", t("mobile.form.images"))],
          },
        ];
      case "PicCaro":
        return [
          { key: "PicFolderPath", type: "text", label: t("mobile.form.imageFolderPath") },
          { key: "PicAutoPlay", type: "switch", label: t("widget.media.autoplay") },
          {
            key: "PicInterval",
            type: "number",
            label: t("mobile.form.slideIntervalSeconds"),
            min: 1,
            max: 60,
          },
          { key: "PicNavigation", type: "switch", label: t("mobile.form.showNavigation") },
          { key: "PicPagination", type: "switch", label: t("mobile.form.showPagination") },
          {
            key: "PicEffect",
            type: "select",
            label: t("mobile.form.transition"),
            options: [
              option("slide", t("widget.media.slide")),
              option("fade", t("mobile.form.fade")),
              option("cube", t("widget.media.cube")),
            ],
          },
          {
            key: "PicRandomSwitch",
            type: "switch",
            label: t("mobile.form.shuffle"),
          },
        ];
      case "CYBMOK":
        return [
          {
            key: "cybmokStorageInfo",
            type: "info",
            label: t("mobile.form.allCyberWoodblockWidgetsShareTheLocallyStoredMeritCount"),
          },
          {
            key: "CMKnockSound",
            type: "select",
            label: t("widget.media.tapSound"),
            options: [
              option("普通", t("widget.media.standard")),
              option("清脆", t("mobile.form.bright")),
              option("低沉", t("mobile.form.deep")),
            ],
          },
        ];
      case "fixedAssets":
        return [
          titleField("fixedAssetsTitle", t("widget.fixedAssets.title")),
          {
            key: "fixedAssetsStorageInfo",
            type: "info",
            label: t("mobile.form.allAssetWidgetsShareLocallyStoredAssetRecords"),
          },
          limitField("fixedAssetsListLimit"),
          {
            key: "fixedAssetsSortBy",
            type: "select",
            label: t("widget.docs.sortBy"),
            options: [
              option("updated", t("mobile.form.lastUpdated")),
              option("created", t("mobile.form.dateCreated")),
              option("name", t("mobile.form.name")),
            ],
          },
          {
            key: "fixedAssetsItemCostPeriod",
            type: "select",
            label: t("mobile.form.costPeriod"),
            options: [
              option("day", t("widget.media.day")),
              option("week", t("workspaces.habits.week")),
              option("month", t("widget.media.month")),
              option("quarter", t("mobile.form.quarter")),
              option("year", t("widget.media.year")),
            ],
          },
          {
            key: "fixedAssetsShowHourly",
            type: "switch",
            label: t("mobile.form.showHourlyCost"),
          },
          {
            key: "fixedAssetsShowMonthly",
            type: "switch",
            label: t("mobile.form.showMonthlyCost"),
          },
          {
            key: "fixedAssetsShowYearly",
            type: "switch",
            label: t("mobile.form.showYearlyCost"),
          },
        ];
      case "accounting":
        return [
          titleField("accountingTitle", t("widget.accounting.title")),
          limitField("accountingHomeRecentLimit"),
          {
            key: "accountingShowBudget",
            type: "switch",
            label: t("workspaces.money.showBudget"),
          },
          {
            key: "accountingShowRecentRecords",
            type: "switch",
            label: t("workspaces.money.showRecentTransactions"),
          },
        ];
      case "enhancedDiary":
        return [
          {
            key: "enhancedDiaryInfo",
            type: "info",
            label: t("mobile.form.enhancedDiaryHasItsOwnWorkspace"),
            description:
              t("mobile.form.useTheWidgetToOpenTheWorkspaceAndConfigureEnhanced"),
          },
        ];
      default:
        return [
          {
            key: "fallback",
            type: "info",
            label: t("mobile.form.thisWidgetHasNoMobileSpecificSettings"),
            description: t("mobile.form.savingKeepsTheExistingConfiguration"),
          },
        ];
    }
  }

  // 收藏分组多选状态
  let mobileFavGroupOptions: Array<{ label: string; value: string }> = $state([]);
  let mobileFavGroupLoading = $state(true);
  let mobileFavGroupError = $state("");
  let mobileFavGroupVersion = 0;
  let mobileFavGroupLoaded = false;
  let mobileAdvancedEnabled = $state(false);
  let originalMobileFavGrouping: boolean | undefined;
  let originalMobileFavIds: string | undefined;

  async function loadMobileFavGroups() {
    if (!mobileAdvancedEnabled) return;
    if (mobileFavGroupLoaded) return;
    mobileFavGroupLoading = true;
    mobileFavGroupError = "";
    const version = ++mobileFavGroupVersion;
    try {
      const result = await loadGroupListForSettings();
      if (version !== mobileFavGroupVersion) return;
      if (result.kind === "error") {
        mobileFavGroupError = result.message;
      } else {
        const validIds = new Set(result.groups.map((g) => g.id));
        const selectedIds = (form.favoritesGroupIds || "").split(",").filter(Boolean);
        const staleIds = selectedIds.filter((id: string) => id !== VIRTUAL_UNGROUPED_ID && !validIds.has(id));
        mobileFavGroupOptions = [
          { label: t("mobile.form.allGroups"), value: "__all__" },
          { label: t("workspaces.favorites.defaultUngrouped"), value: VIRTUAL_UNGROUPED_ID },
          ...result.groups.map((g) => ({ label: g.name, value: g.id })),
          ...staleIds.map((id: string) => ({ label: t("mobile.form.unavailable", { value1: String(id.slice(0, 8)) }), value: id })),
        ];
      }
    } catch (error) {
      if (version !== mobileFavGroupVersion) return;
      mobileFavGroupError = error instanceof Error ? error.message : t("mobile.form.groupsAreTemporarilyUnavailable");
    } finally {
      if (version === mobileFavGroupVersion) {
        mobileFavGroupLoading = false;
        mobileFavGroupLoaded = true;
      }
    }
  }

  function toggleMobileGroupId(groupId: string) {
    if (groupId === "__all__") {
      form.favoritesGroupIds = "";
      return;
    }
    const ids = (form.favoritesGroupIds || "").split(",").filter(Boolean);
    const idx = ids.indexOf(groupId);
    if (idx >= 0) ids.splice(idx, 1);
    else ids.push(groupId);
    form.favoritesGroupIds = ids.join(",");
  }

  $effect(() => {
    if (widgetType === "favorites" && mobileAdvancedEnabled && form.favoritesGroupingEnabled) {
      void loadMobileFavGroups();
    }
  });

  onMount(() => {
    mobileAdvancedEnabled = getHomepageEntitlementSnapshot().advanced;
    void initialize();
    const unsubscribeEntitlement = subscribeHomepageEntitlement((snapshot) => {
      mobileAdvancedEnabled = snapshot.advanced;
      if (snapshot.advanced) return;
      mobileFavGroupVersion++;
      mobileFavGroupLoaded = false;
      mobileFavGroupLoading = false;
    });
    // 订阅收藏更新事件，管理弹窗操作后自动刷新组选项
    const unsubMobileFav = onFavoritesUpdated(() => {
      if (widgetType !== "favorites" || !mobileAdvancedEnabled || !form.favoritesGroupingEnabled) return;
      mobileFavGroupLoaded = false;
      mobileFavGroupVersion++;
      void loadMobileFavGroups();
    });
    return () => {
      unsubMobileFav();
      unsubscribeEntitlement();
    };
  });

  onDestroy(() => {
    mobileFavGroupVersion++;
  });
</script>

<form
  class="mobile-content-form"
  data-widget-type={widgetType}
  onsubmit={(event) => {
    event.preventDefault();
    void submit();
  }}
>
  {#if !isReady}
    <div class="mobile-form-loading">
      {t(isLatestDocs ? "widget.latestDocs.settings.loading" : "mobile.form.loadingWidget", { title })}
    </div>
  {:else}
    <div class="mobile-content-form-body">
      <section class="mobile-form-section">
        <div class="mobile-form-section-title">
          <strong>{title}</strong>
          <span>{isLatestDocs ? t("widget.latestDocs.settings.mobile") : t("mobile.form.mobileSettings")}</span>
        </div>

        {#each fields as field}
          {@const isVipField = field.vipOnly === true}
          {@const hasPremiumOptions = field.type === "select" && field.options?.some((item) => item.requiresAdvanced === true) === true}
          {#if field.type === "info"}
            <div class="mobile-form-info">
              <strong>{field.label}{#if isVipField}<PremiumMark />{/if}</strong>
              {#if field.description}
                <span>{field.description}</span>
              {/if}
            </div>
          {:else if field.type === "switch"}
            <label class="mobile-form-row mobile-form-row-switch">
              <span>
                <strong>
                    {field.label}{#if isVipField}<PremiumMark />{/if}
                </strong>
                {#if field.description}
                  <small>{field.description}</small>
                {/if}
              </span>
              <span class="mobile-switch">
                <input
                  type="checkbox"
                  bind:checked={form[field.key]}
                  disabled={isVipField && !mobileAdvancedEnabled}
                  onchange={() => handleFieldChange(field.key)}
                />
                <i></i>
              </span>
            </label>
          {:else if field.type === "notebooks"}
            <div class="mobile-form-row mobile-form-row-stack">
              <span>
                <strong>{field.label}{#if isVipField}<PremiumMark />{/if}</strong>
                {#if field.description}
                  <small>{field.description}</small>
                {/if}
              </span>
              <div class="mobile-notebook-list">
                {#each notebooks as notebook}
                  <label>
                    <input
                      type="checkbox"
                      checked={isNotebookSelected(field.key, notebook.id)}
                      onchange={() => toggleNotebook(field.key, notebook.id)}
                    />
                    <span>{notebook.name}</span>
                  </label>
                {:else}
                  <div class="mobile-notebook-empty">{isLatestDocs ? t("widget.latestDocs.settings.notebooksEmpty") : t("widget.latestDocs.settings.notebooksEmpty")}</div>
                {/each}
              </div>
            </div>
          {:else}
            <label class="mobile-form-row mobile-form-row-stack">
              <span>
                <strong>
                  {field.label}{#if isVipField}<PremiumMark />{/if}
                </strong>
                {#if field.description}
                  <small>{field.description}</small>
                {/if}
              </span>

              {#if field.type === "select"}
                {#if hasPremiumOptions}
                  <PremiumSelect
                    bind:value={form[field.key]}
                    options={toPremiumSelectOptions(field.options)}
                    disabled={isVipField && !mobileAdvancedEnabled}
                    ariaLabel={field.label}
                    size="md"
                    onValueChange={(value) => handleFieldChange(field.key, value)}
                  />
                {:else}
                  <select
                    bind:value={form[field.key]}
                    disabled={isVipField && !mobileAdvancedEnabled}
                    onchange={(event) => handleFieldChange(field.key, event.currentTarget.value)}
                  >
                    {#each field.options || [] as item}
                      <option value={item.value} disabled={item.disabled === true}>{item.label}</option>
                    {/each}
                  </select>
                {/if}
              {:else if field.type === "textarea"}
                <textarea
                  bind:value={form[field.key]}
                  rows={field.rows || 4}
                  maxlength={field.maxLength}
                  disabled={isVipField && !mobileAdvancedEnabled}
                  placeholder={field.placeholder || ""}
                ></textarea>
              {:else if field.type === "number"}
                <input
                  type="number"
                  bind:value={form[field.key]}
                  min={field.min}
                  max={field.max}
                  step={field.step || 1}
                  disabled={isVipField && !mobileAdvancedEnabled}
                  placeholder={field.placeholder || ""}
                />
              {:else if field.type === "color"}
                <input type="color" bind:value={form[field.key]} disabled={isVipField && !mobileAdvancedEnabled} />
              {:else}
                <input
                  type="text"
                  bind:value={form[field.key]}
                  maxlength={field.maxLength}
                  disabled={isVipField && !mobileAdvancedEnabled}
                  placeholder={field.placeholder || ""}
                />
              {/if}
            </label>
          {/if}
        {/each}

        {#if widgetType === "musicPlayer"}
          <button type="button" class="mobile-form-notify-entry" onclick={() => onOpenSubpage("music-cloud")}>
            {musicCloudConfigured ? t("mobile.form.editNasConnection") : t("mobile.form.setUpNasConnection")}
          </button>
          <div class="mobile-form-info">
            <strong>{musicCloudConfigured ? t("mobile.form.nasConnectionConfigured") : t("mobile.form.nasConnectionRequired")}</strong>
            <span>{t("mobile.form.desktopAndMobileShareTheServerAccountAndBothConnection")}</span>
          </div>
        {/if}

        {#if widgetType === "favorites"}
          <section class="mobile-form-section">
            <button type="button" class="mobile-form-notify-entry fm-mobile-manager-btn" class:fm-mobile-locked={!mobileAdvancedEnabled}
              onclick={() => {
                if (!mobileAdvancedEnabled) {
                  showMessage(t("mobile.form.managingFavoritesAndGroupsRequiresVipYourGroupsAndWidget"), 5000, "info");
                  return;
                }
                onOpenSubpage("favorites-manager");
              }}>
              <PremiumMark size={14} />
              {t("mobile.form.manageFavoriteDocuments")}
            </button>
          </section>
        {/if}

        {#if widgetType === "favorites" && form.favoritesGroupingEnabled && !mobileAdvancedEnabled}
          <div class="fm-loading-hint" style="padding:8px 0;font-size:12px;color:var(--b3-theme-secondary)">{t("mobile.form.groupsAreSavedFavoritesAppearInOneListWhileVip")}</div>
        {:else if widgetType === "favorites" && form.favoritesGroupingEnabled && mobileAdvancedEnabled}
          <section class="mobile-form-section">
            <div class="mobile-form-section-title">
              <strong>{t("mobile.form.chooseGroupsToShow")}</strong>
              <span>{t("mobile.form.selectAllGroupsOrLeaveTheSelectionEmptyToShow")}</span>
            </div>
            <div class="mobile-favorites-group-selector">
              {#if mobileFavGroupLoading}
                <div class="fm-loading-hint">{t("widget.docs.loadingGroups")}</div>
              {:else if mobileFavGroupError}
                <div class="fm-loading-hint">{t("mobile.form.groupsUnavailable", { reason: mobileFavGroupError })}</div>
              {:else}
                {#each mobileFavGroupOptions as option (option.value)}
                  <label class="mobile-form-checkbox-row">
                    <input type="checkbox"
                      checked={option.value === "__all__" ? !(form.favoritesGroupIds || "") : (form.favoritesGroupIds || "").split(",").includes(option.value)}
                      onchange={() => toggleMobileGroupId(option.value)} />
                    <span>{option.label}</span>
                  </label>
                {/each}
              {/if}
            </div>
          </section>
        {/if}
      </section>

      {#if widgetType === "countdown"}
        <section class="mobile-form-section">
          <div class="mobile-form-section-title">
            <strong>{t("mobile.catalog.anniversaryCenter")}</strong>
            <span>{t("mobile.form.manageDatesCategoriesRemindersAndDisplayOptions")}</span>
          </div>
          <button
            type="button"
            class="mobile-form-notify-entry"
            onclick={openCountdownCenter}>{t("workspaces.countdown.openAnniversaryCenter")}</button
          >
          <label class="mobile-form-field"
            ><span>{t("shell.widget.styleTitle")}</span><select
              value={countdownStyleChoice}
              onchange={(event) =>
                selectCountdownStyle(event.currentTarget.value)}
              ><option value="list1">{t("workspaces.countdown.list1")}</option><option value="list2"
                >{t("workspaces.countdown.list2")}</option
              ><option value="card1">{t("workspaces.countdown.card1")}</option><option value="card2"
                >{t("workspaces.countdown.card2")}</option
              ><option value="center">{t("mobile.catalog.anniversaryCenter")}</option
              ></select
            ></label
          >
          {#if form.countdownDisplaySystem === "classic"}
            {#if form.countdownStyle === "card1"}<label
                class="mobile-form-field"
                ><span>{t("mobile.cardBackground")}</span><select
                  bind:value={form.countdownCard1BgSelect}
                  ><option value="remote">{t("widget.common.remoteImage")}</option><option value="local"
                    >{t("settings.localImage")}</option
                  ></select
                ></label
              ><label class="mobile-form-field"
                ><span>{t("mobile.form.remoteBackgroundUrl")}</span><input
                  type="text"
                  bind:value={form.countdownCard1RemoteBg}
                /></label
              >{:else if form.countdownStyle === "card2"}<label
                class="mobile-form-field"
                ><span>{t("mobile.form.cardColor")}</span><input
                  type="color"
                  bind:value={form.countdownCard2BgColor}
                /></label
              >{:else if form.countdownStyle === "list2"}<label
                class="mobile-form-field"
                ><span>{t("mobile.form.listColor")}</span><input
                  type="color"
                  bind:value={form.countdownList2BgColor}
                /></label
              >{/if}
          {:else}<label
              class="mobile-form-field"
              ><span>{t("workspaces.countdown.anniversaryCenterLayout")}</span><select
                bind:value={form.countdownView.viewMode}
                ><option value="list">{t("widget.docs.list")}</option><option value="compact"
                  >{t("widget.custom.compact")}</option
                ><option value="cards">{t("theme.card.name")}</option><option value="timeline"
                  >{t("workspaces.countdown.timeline")}</option
                ></select
              ></label
            >{/if}
          <label class="mobile-form-field"
            ><span>{t("mobile.form.eventsToShow")}</span><select
              bind:value={form.countdownView.scopeMode}
              ><option value="all">{t("workspaces.countdown.allEvents")}</option><option value="filter"
                >{t("workspaces.countdown.filterEvents")}</option
              ><option value="selected">{t("workspaces.countdown.selectedEvents")}</option></select
            ></label
          >
          {#if form.countdownView.scopeMode === "filter"}<div
              class="mobile-countdown-filter-chips"
            >
              <strong>{t("workspaces.review.category2")}</strong>
              <div>
                {#each countdownCategories as category}<button
                    type="button"
                    class:active={form.countdownView.categoryIds.includes(
                      category.id,
                    )}
                    aria-pressed={form.countdownView.categoryIds.includes(
                      category.id,
                    )}
                    onclick={() =>
                      toggleCountdownViewArray("categoryIds", category.id)}
                    >{category.name}</button
                  >{/each}
              </div>
              <strong>{t("widget.tasks.tags")}</strong>
              <div>
                {#each countdownTags as tag}<button
                    type="button"
                    class:active={form.countdownView.tags.includes(tag)}
                    aria-pressed={form.countdownView.tags.includes(tag)}
                    onclick={() => toggleCountdownViewArray("tags", tag)}
                    >#{tag}</button
                  >{/each}
              </div>
            </div>{:else if form.countdownView.scopeMode === "selected"}<div
              class="mobile-countdown-filter-chips"
            >
              <strong>{t("workspaces.countdown.selectedEvents")}</strong>
              <div>
                {#each countdownCenterEvents as event}<button
                    type="button"
                    class:active={form.countdownView.eventIds.includes(
                      event.id,
                    )}
                    aria-pressed={form.countdownView.eventIds.includes(
                      event.id,
                    )}
                    onclick={() =>
                      toggleCountdownViewArray("eventIds", event.id)}
                    >{event.name}</button
                  >{/each}
              </div>
            </div>{/if}
          <label class="mobile-form-field"
            ><span>{t("workspaces.countdown.dateRange")}</span><select
              bind:value={form.countdownView.dateRange}
              ><option value="all">{t("mobile.all")}</option><option value="today"
                >{t("workspaces.calendar.today")}</option
              ><option value="next7">{t("workspaces.countdown.next7Days")}</option><option value="next30"
                >{t("workspaces.countdown.next30Days")}</option
              ><option value="next90">{t("workspaces.countdown.next90Days")}</option><option
                value="thisMonth">{t("workspaces.countdown.thisMonth")}</option
              ><option value="thisYear">{t("workspaces.countdown.thisYear")}</option></select
            ></label
          >
          <label class="mobile-form-field"
            ><span>{t("mobile.form.sortBy")}</span><select bind:value={form.countdownView.sortBy}
              ><option value="nearest">{t("mobile.form.soonestFirst")}</option><option value="priority"
                >{t("widget.tasks.priority")}</option
              ><option value="manual">{t("workspaces.countdown.manual")}</option><option value="name"
                >{t("workspaces.habits.name")}</option
              ></select
            ></label
          >
          <label class="mobile-form-field"
            ><span>{t("mobile.form.maxItems")}</span><input
              type="number"
              min="1"
              max="100"
              bind:value={form.countdownView.maxItems}
            /></label
          >
          {#if form.countdownDisplaySystem === "center"}<label class="mobile-form-field"
            ><span>{t("mobile.form.useGlobalDisplaySettings")}</span><span class="mobile-switch"
              ><input
                type="checkbox"
                checked={form.countdownView.displayMode !== "custom"}
                onchange={(event) => {
                  if (event.currentTarget.checked)
                    form.countdownView.displayMode = "inherit";
                  else {
                    form.countdownView.displayMode = "custom";
                    form.countdownView.displayOverrides = {
                      ...DEFAULT_COUNTDOWN_DISPLAY_PREFERENCES,
                      ...form.countdownView.displayOverrides,
                    };
                  }
                }}
              /><i></i></span
            ></label
          >
          {#if form.countdownView.displayMode === "custom"}
            {#each [["showWeekday", t("mobile.form.showDayOfWeek")], ["showOriginalDate", t("workspaces.countdown.option.showoriginaldate")], ["showOccurrenceDate", t("mobile.form.showOccurrenceDate")], ["showLunarDate", t("widget.time.showLunarDate")], ["showCategory", t("workspaces.countdown.option.showcategory")], ["showTags", t("workspaces.countdown.option.showtags")], ["showPriority", t("workspaces.countdown.option.showpriority")], ["showCountLabel", t("mobile.form.showAnniversaryOrAge")], ["showNotePreview", t("workspaces.review.showNotes")], ["showLinkedNoteAction", t("mobile.form.showLinkedNoteAction")]] as item}
              <label class="mobile-form-field"
                ><span>{item[1]}</span><span class="mobile-switch"
                  ><input
                    type="checkbox"
                    checked={form.countdownView.displayOverrides[item[0]]}
                    onchange={(event) =>
                      (form.countdownView.displayOverrides[item[0]] =
                        event.currentTarget.checked)}
                  /><i></i></span
                ></label
              >
            {/each}
            <label class="mobile-form-field"
              ><span>{t("widget.time.dateFormat")}</span><select
                bind:value={form.countdownView.displayOverrides.dateFormat}
                ><option value="localized">{t("mobile.form.localizedDate")}</option><option
                  value="ymd">YYYY-MM-DD</option
                ><option value="md">MM-DD</option></select
              ></label
            >
          {/if}{/if}
        </section>
      {/if}

      {#if widgetType === "reviewDocs" || widgetType === "focus"}
        <section class="mobile-form-section">
          <div class="mobile-form-section-title">
            <strong
              >{widgetType === "reviewDocs" ? t("mobile.catalog.reviewAlerts") : t("mobile.form.focusNotifications")}</strong
            >
            <span>{t("mobile.form.notificationRulesAreSharedAcrossWidgets")}</span>
          </div>
          <button
            type="button"
            class="mobile-form-notify-entry"
            disabled={!mobileAdvancedEnabled || !isNotificationCenterFeatureAvailable()}
            onclick={() => openNotificationSettings(
              widgetType === "reviewDocs" ? "review-notify" : "focus-notify",
            )}
          >
            {t(widgetType === "reviewDocs" ? "mobile.form.openReviewNotifications" : "mobile.form.openFocusNotifications")}
          </button>
        </section>
      {/if}
    </div>

    <div class="mobile-form-actions">
      <button type="button" class="mobile-form-cancel" onclick={onClose}>
        {t("common.cancel")}
      </button>
      <button type="submit" class="mobile-form-confirm" disabled={isSaving}>
        {isSaving ? t("settings.save.working") : t("common.save")}
      </button>
    </div>
  {/if}
</form>

<style>
  .mobile-countdown-filter-chips {
    display: grid;
    gap: 8px;
  }
  .mobile-countdown-filter-chips > div {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }
  .mobile-countdown-filter-chips button {
    min-height: 40px;
    padding: 0 12px;
    border: 1px solid var(--b3-border-color);
    border-radius: 20px;
    background: var(--b3-theme-background);
    color: var(--b3-theme-on-background);
  }
  .mobile-countdown-filter-chips button.active {
    border-color: var(--b3-theme-primary);
    color: var(--b3-theme-primary);
    background: color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
  }

  .fm-mobile-manager-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;

    &.fm-mobile-locked {
      opacity: 1;
      border: 1px dashed var(--b3-border-color);
      background: var(--b3-theme-surface);
      color: var(--b3-theme-secondary);
    }
  }
</style>
