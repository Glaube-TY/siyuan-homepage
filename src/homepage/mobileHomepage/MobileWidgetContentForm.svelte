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
  import { VIRTUAL_UNGROUPED_ID, VIRTUAL_UNGROUPED_NAME } from "@/features/favorites-manager/types";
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
    NOTIFICATION_CENTER_PREMIUM_REQUIRED_MESSAGE,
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

  const title = $derived(isLatestDocs ? t("widget.latestDocs.title") : getMobileWidgetLabel(widgetType));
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
      showMessage(NOTIFICATION_CENTER_PREMIUM_REQUIRED_MESSAGE, 4000, "error");
      return;
    }
    onOpenSubpage(subpage);
  }

  function openCountdownCenter(): void {
    if (!mobileAdvancedEnabled) {
      showMessage("纪念日中心为 VIP 专属功能。会员状态恢复后可继续使用，现有数据不会丢失。", 5000, "info");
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
        `${widgetType === "countdown" ? "纪念日" : "可视化图表"}组件为高级会员专属功能，请开通会员后使用。已有本地数据不会被删除。`,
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
      label: "组件标题",
      placeholder,
    });

    const limitField = (
      key = "limit",
      label = "显示条数",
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
      label: "笔记本范围",
      description: "不选择时默认包含全部笔记本",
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
          titleField("favoritiesTitle", "💖收藏文档"),
          { key: "favoritiesDocPrefix", type: "text", label: "文档前缀" },
          notebookField("favoritesNotebookId"),
          {
            key: "favoritiesSortOrder",
            type: "select",
            label: "排序方式",
            options: FAVORITES_SORT_OPTIONS.map((item) =>
              option(item.value, item.label),
            ),
          },
          { key: "showNoteMeta", type: "switch", label: "显示文档信息" },
          {
            key: "useBuiltinDocIcon",
            type: "switch",
            label: "优先使用文档图标",
          },
          {
            key: "favoritesGroupingEnabled",
            type: "switch",
            label: "按分组显示",
            vipOnly: true,
          },
        ];
      case "recent-journals":
        return [
          limitField(),
          {
            key: "recentJournalsShowType",
            type: "select",
            label: "显示方式",
            options: [option("list", "列表"), option("calendar", "日历")],
          },
          {
            key: "recentJournalsCalendarIcon",
            type: "text",
            label: "日记图标",
          },
          {
            key: "recentJournalsCalendarIconSize",
            type: "number",
            label: "图标大小",
            min: 10,
            max: 40,
          },
          {
            key: "useBuiltinDocIcon",
            type: "switch",
            label: "优先使用文档图标",
          },
        ];
      case "childDocs":
        return [
          titleField("childDocsTitle", "📄子文档"),
          { key: "childDocsPrefix", type: "text", label: "文档前缀" },
          {
            key: "childDocsParentId",
            type: "text",
            label: "父文档 ID",
            placeholder: "留空时使用当前文档",
          },
          {
            key: "childDocsSortOrder",
            type: "select",
            label: "排序方式",
            options: [
              option("updated", "按更新时间"),
              option("created", "按创建时间"),
              option("name", "按名称"),
            ],
          },
          {
            key: "showChildDocsDetails",
            type: "switch",
            label: "显示文档信息",
          },
          {
            key: "useBuiltinDocIcon",
            type: "switch",
            label: "优先使用文档图标",
          },
        ];
      case "conditionDocs":
        return [
          titleField("conditionDocsTitle", "📄条件文档"),
          {
            key: "conditionDocsCondition",
            type: "select",
            label: "筛选方式",
            options: [option("keyword", "关键词"), option("tag", "标签")],
          },
          {
            key: "conditionDocsKeyPosition",
            type: "select",
            label: "关键词位置",
            options: [
              option("anywhere", "任意位置"),
              option("title", "标题"),
              option("path", "路径"),
            ],
          },
          {
            key: "conditionDocsKeyWord",
            type: "text",
            label: "关键词",
          },
          { key: "conditionDocsTag", type: "text", label: "标签" },
          {
            key: "conditionDocsSortOrder",
            type: "select",
            label: "排序方式",
            options: [
              option("updated", "按更新时间"),
              option("created", "按创建时间"),
              option("name", "按名称"),
            ],
          },
          {
            key: "useBuiltinDocIcon",
            type: "switch",
            label: "优先使用文档图标",
          },
        ];
      case "reviewDocs":
        return [
          titleField("reviewDocsTitle", "📚复习文档"),
          {
            key: "reviewDocsStorageInfo",
            type: "info",
            label:
              "复习计划使用本地索引，操作日志保存在插件本地并由所有复习组件共享。",
          },
          limitField("reviewDocsLimit"),
          {
            key: "reviewDocsDefaultView",
            type: "select",
            label: "默认视图",
            options: [option("due", "到期"), option("all", "全部")],
          },
          {
            key: "reviewDocsSortBy",
            type: "select",
            label: "排序方式",
            options: [
              option("dueAsc", "到期时间升序"),
              option("dueDesc", "到期时间降序"),
              option("updated", "更新时间"),
            ],
          },
          {
            key: "reviewDocsShowFuture",
            type: "switch",
            label: "显示未来复习",
          },
          {
            key: "reviewDocsFutureDays",
            type: "number",
            label: "未来天数",
            min: 1,
            max: 365,
          },
          {
            key: "reviewDocsShowDocs",
            type: "switch",
            label: "显示文档",
          },
          {
            key: "reviewDocsShowBlocks",
            type: "switch",
            label: "显示块",
          },
          {
            key: "reviewDocsShowPath",
            type: "switch",
            label: "显示路径",
          },
          {
            key: "reviewDocsShowStats",
            type: "switch",
            label: "显示统计",
          },
        ];
      case "TaskMan":
        return [
          titleField("TaskManTitle", "📋任务管理"),
          notebookField("tasksNotebookId"),
          {
            key: "showCompletedTasks",
            type: "switch",
            label: "显示已完成任务",
          },
          {
            key: "showTasksDetails",
            type: "switch",
            label: "显示任务详情",
          },
        ];
      case "TaskManPlus":
        return [
          titleField("TaskManPlusTitle", "📋任务管理Plus"),
          {
            key: "isCustomFilter",
            type: "switch",
            label: "使用自定义筛选",
          },
          ...(state.isCustomFilter
            ? [
                {
                  key: "customFilter",
                  type: "textarea",
                  label: "筛选语法",
                  rows: 5,
                } as MobileField,
              ]
            : [
                {
                  key: "internalFilter",
                  type: "select",
                  label: "筛选条件",
                  options: [
                    option("all", "所有任务"),
                    option("uncompleted", "未完成任务"),
                    option("completed", "已完成任务"),
                    option("today", "今天任务"),
                    option("tomorrow", "明天任务"),
                    option("mostImportant", "重要任务"),
                  ],
                } as MobileField,
              ]),
          {
            key: "tasksSort",
            type: "select",
            label: "排序方式",
            options: [
              option("startdate", "开始日期"),
              option("deadline", "截止日期"),
              option("priority", "优先级"),
            ],
          },
        ];
      case "quick-notes":
        return [
          titleField("quickNotesTitle", "快速笔记"),
          {
            key: "quickNotesSort",
            type: "select",
            label: "排序方式",
            options: [
              option("DOC_ASC", "文档正序"),
              option("DOC_INV", "文档逆序"),
              option("UPD", "更新时间"),
              option("CRE", "创建时间"),
            ],
          },
        ];
      case "countdown":
        return [
          {
            key: "countdownStorageInfo",
            type: "info",
            label:
              "纪念日数据保存在插件本地，并与所有纪念日组件和通知自动同步。",
          },
        ];
      case "countdownTimer":
        return [
          {
            key: "countdownTimerStyle",
            type: "select",
            label: "计时器样式",
            options: [option("default", "默认"), option("ring1", "圆环 1")],
          },
          {
            key: "advancedEnabled",
            type: "switch",
            label: "启用高级能力",
          },
        ];
      case "heatmap":
        return [
          titleField("heatmapTitle", "创作热力图"),
          {
            key: "pastMonthCount",
            type: "number",
            label: "显示月份",
            min: 1,
            max: 12,
          },
          { key: "showLabel", type: "switch", label: "显示标签" },
          {
            key: "selectedColorPreset",
            type: "select",
            label: "颜色方案",
            options: [
              option("github", "GitHub 绿色"),
              option("blue", "蓝色"),
              option("custom", "自定义"),
            ],
          },
          ...(state.selectedColorPreset === "custom"
            ? [
                {
                  key: "customColor",
                  type: "color",
                  label: "自定义颜色",
                } as MobileField,
              ]
            : []),
          {
            key: "heatmapCountType",
            type: "select",
            label: "计数类型",
            options: [
                option("block", "内容块"),
                premiumOption("words", "字数", isPremiumHeatmapCountType("words")),
                premiumOption("documentCreated", "创建文档数", isPremiumHeatmapCountType("documentCreated")),
                premiumOption("documentUpdated", "更新文档数", isPremiumHeatmapCountType("documentUpdated")),
            ],
          },
        ];
      case "visualChart":
        return [
          {
            key: "visualChartConsoleInfo",
            type: "info",
            label: "使用独立图表工作台",
            description: "添加后在主页点击图表右上角的设置按钮，统一配置数据源、字段映射、样式与动态刷新。",
          },
        ];
      case "globalCalendar":
        return [
          { key: "title", type: "text", label: "组件标题" },
          {
            key: "weekStartsOn",
            type: "select",
            label: "每周起始日",
            options: [option(1, "星期一"), option(0, "星期日")],
          },
          { key: "showAdjacentDays", type: "switch", label: "显示相邻月份日期" },
          { key: "showEventCount", type: "switch", label: "显示每日事项数量" },
          { key: "maxPreviewEvents", type: "number", label: "首页每日预览数", min: 1, max: 8 },
          {
            key: "defaultDetailView",
            type: "select",
            label: "详细页默认视图",
            options: [option("month", "月历"), option("agenda", "日程")],
          },
          { key: "calendarSourceTasks", type: "switch", label: "显示任务" },
          { key: "calendarSourceDiary", type: "switch", label: "显示强化日记" },
          { key: "calendarSourceCountdown", type: "switch", label: "显示纪念日与倒数日" },
        ];
      case "sql":
        return [
          titleField("sqlTitle", "SQL 查询结果"),
          {
            key: "sqlInput",
            type: "textarea",
            label: "SQL 语句",
            rows: 6,
          },
          {
            key: "columnOrder",
            type: "text",
            label: "列顺序",
            description: "多个字段用英文逗号分隔",
          },
          {
            key: "hiddenFields",
            type: "text",
            label: "隐藏字段",
            description: "多个字段用英文逗号分隔",
          },
        ];
      case "statisticalCard":
        return [
          titleField("statisticalCardTitle", "统计卡片"),
          {
            key: "statisticalCardContent",
            type: "select",
            label: "统计类型",
            options: [
              option("notebooksCount", "笔记本数"),
              option("docsCount", "文档数"),
              option("blocksCount", "块数"),
              option("wordsCount", "字数"),
              option("tasksCount", "任务数"),
              option("doneTasksCount", "已完成任务"),
              option("undoneTasksCount", "未完成任务"),
              option("dailyNotesCount", "日记数"),
              option("tagsCount", "标签数"),
              option("citationCount", "引用块数量"),
              option("codeBlocksCount", "代码数"),
              option("mathBlocksCount", "公式数"),
              option("headingBlocksCount", "标题块数量"),
              option("paragraphBlocksCount", "段落块数量"),
              option("dueTodayTasksCount", "今日截止任务"),
              option("overdueTasksCount", "已逾期任务"),
              option("highPriorityTasksCount", "高优先级任务"),
              option("unscheduledTasksCount", "未排期任务"),
              option("customSQLCount", "SQL 查询结果数"),
            ],
          },
          ...(state.statisticalCardContent === "customSQLCount"
            ? [
                {
                  key: "customSQLCount",
                  type: "textarea",
                  label: "自定义 SQL",
                  rows: 5,
                } as MobileField,
              ]
            : []),
          {
            key: "statisticalCardTitleSize",
            type: "number",
            label: "标题大小",
            min: 1,
            max: 6,
          },
          {
            key: "statisticalCardCountSize",
            type: "number",
            label: "数字大小",
            min: 1,
            max: 8,
          },
          {
            key: "statisticalCardTitleColor",
            type: "color",
            label: "标题颜色",
          },
          {
            key: "statisticalCardCountColor",
            type: "color",
            label: "数字颜色",
          },
        ];
      case "timedate":
        return [
          {
            key: "timeType",
            type: "select",
            label: "显示样式",
            options: [
              option("classic", "经典"),
              option("simple1", "简洁 1"),
              option("simple2", "简洁 2"),
              option("dial1", "表盘 1"),
              option("dial2", "表盘 2"),
              premiumOption("dial3", "表盘 3", isPremiumTimedateMode("dial3")),
              premiumOption("dial4", "表盘 4", isPremiumTimedateMode("dial4")),
              premiumOption("dial5", "表盘 5", isPremiumTimedateMode("dial5")),
              premiumOption("dial6", "表盘 6", isPremiumTimedateMode("dial6")),
              premiumOption("dial7", "表盘 7", isPremiumTimedateMode("dial7")),
              premiumOption("dial8", "表盘 8", isPremiumTimedateMode("dial8")),
              premiumOption("dial9", "表盘 9", isPremiumTimedateMode("dial9")),
            ],
          },
          { key: "showSeconds", type: "switch", label: "显示秒" },
          { key: "showDate", type: "switch", label: "显示日期" },
          { key: "showWeek", type: "switch", label: "显示星期" },
          { key: "showLunar", type: "switch", label: "显示农历" },
          { key: "showZodiac", type: "switch", label: "显示生肖" },
          {
            key: "showSolarTerm",
            type: "switch",
            label: "显示节气",
          },
          {
            key: "dateFormat",
            type: "text",
            label: "日期格式",
          },
          {
            key: "timedateFontSize",
            type: "number",
            label: "字号",
            min: 1,
            max: 8,
          },
        ];
      case "dailyQuote":
        return [
          {
            key: "dailyQuoteMode",
            type: "select",
            label: "语录来源",
            options: [
              option("custom", "自定义"),
              premiumOption("ai", "AI 生成", isPremiumDailyQuoteMode("ai")),
              premiumOption("remote", "远程语录", isPremiumDailyQuoteMode("remote")),
            ],
          },
          ...(state.dailyQuoteMode === "custom"
            ? [
                {
                  key: "customDailyQuoteContent",
                  type: "textarea",
                  label: "自定义内容",
                  rows: 4,
                } as MobileField,
              ]
            : state.dailyQuoteMode === "ai"
              ? [
                  {
                    key: "dailyQuoteAiPrompt",
                    type: "textarea",
                    label: "AI 生成要求",
                    description: "描述每日一句的语气和风格。",
                    rows: 4,
                    maxLength: DAILY_QUOTE_AI_PROMPT_MAX_LENGTH,
                    vipOnly: true,
                  } as MobileField,
                  {
                    key: "dailyQuoteAiUseMemory",
                    type: "switch",
                    label: "结合全局记忆",
                    description: "结合 AI 中心的全局记忆进行个性化。",
                    vipOnly: true,
                  } as MobileField,
                  {
                    key: "dailyQuoteAiInfo",
                    type: "info",
                    label: "模型与缓存",
                    description: "模型跟随 AI 中心默认模型；每日自动生成一次，可在组件内手动刷新。",
                  } as MobileField,
                ]
              : [
                {
                  key: "dailyQuoteSource",
                  type: "select",
                  label: "远程来源",
                  options: [
                    option("classic", "经典"),
                    option("celebrity", "名人名言"),
                    option("emotion", "情感语录"),
                    option("gaoxiao", "搞笑语录"),
                    option("pyq", "朋友圈语录"),
                    option("straybirdsZH", "飞鸟集（中文版）"),
                    option("straybirdsEN", "飞鸟集（英文版）"),
                    option("lovegarden", "爱情公寓语录"),
                  ],
                } as MobileField,
              ]),
          {
            key: "dailyQuoteFontSize",
            type: "number",
            label: "字号",
            min: 1,
            max: 5,
          },
          {
            key: "dailyQuoteBgSelect",
            type: "select",
            label: "背景",
            options: [option("remote", "远程图片"), option("none", "无背景")],
          },
          {
            key: "dailyQuoteRemoteBg",
            type: "text",
            label: "背景地址",
          },
        ];
      case "weather":
        return [
          { key: "cityName", type: "text", label: "城市名称" },
          { key: "cityCode", type: "text", label: "城市代码" },
          {
            key: "weatherStyle",
            type: "select",
            label: "显示样式",
            options: [
              option("default", "默认"),
              premiumOption("simple1", "简约 1", isPremiumWeatherStyle("simple1")),
              premiumOption("simple2", "简约 2", isPremiumWeatherStyle("simple2")),
            ],
          },
        ];
      case "HOT":
        return [
          {
            key: "source",
            type: "select",
            label: "热搜来源",
            options: [
              option("bilibili", "哔哩哔哩"),
              option("acfun", "A站"),
              option("weibo", "微博"),
              option("zhihu", "知乎"),
              option("douyin", "抖音"),
              option("kuaishou", "快手"),
              option("baidu", "百度热搜"),
              option("toutiao", "今日头条"),
              option("ithome", "IT之家"),
              option("sspai", "少数派"),
            ],
          },
        ];
      case "custom-text":
        return [
          {
            key: "customText",
            type: "textarea",
            label: "文字内容",
            rows: 8,
          },
        ];
      case "custom-web":
        return [
          {
            key: "url",
            type: "text",
            label: "网页地址",
            placeholder: "https://example.com",
          },
        ];
      case "custom-protyle":
        return [
          {
            key: "isRandomDoc",
            type: "switch",
            label: "随机文档",
          },
          {
            key: "customBlockId",
            type: "text",
            label: "文档或块 ID",
          },
          {
            key: "displayPreset",
            type: "select",
            label: "布局预设",
            description: "沉浸模式会隐藏顶部导航与文档标题。",
            options: [
              option("standard", "标准"),
              option("compact", "紧凑"),
              option("immersive", "沉浸"),
              option("custom", "自定义"),
            ],
          },
          {
            key: "showBreadcrumb",
            type: "switch",
            label: "显示顶部导航栏",
          },
          {
            key: "showDocumentTitle",
            type: "switch",
            label: "显示文档标题",
          },
          {
            key: "contentWidthMode",
            type: "select",
            label: "内容宽度",
            options: [option("system", "跟随思源"), option("full", "充满组件")],
          },
          {
            key: "outerPadding",
            type: "select",
            label: "组件外边距",
            options: PROTYLE_OUTER_PADDING_OPTIONS.map((value) => option(value, `${value}px`)),
          },
          {
            key: "contentPadding",
            type: "select",
            label: "正文内边距",
            options: PROTYLE_CONTENT_PADDING_OPTIONS.map((value) => option(value, value === "system" ? "跟随思源" : `${value}px`)),
          },
          {
            key: "innerCard",
            type: "switch",
            label: "内层卡片效果",
          },
        ];
      case "focus":
        return [
          {
            key: "focusStorageInfo",
            type: "info",
            label: "番茄钟统计保存在插件本地，并由所有番茄钟组件自动共享。",
          },
          {
            key: "focusImageType",
            type: "select",
            label: "专注背景",
            options: [option("remote", "远程图片"), option("none", "无背景")],
          },
          {
            key: "focusBgImage",
            type: "text",
            label: "专注背景地址",
          },
          {
            key: "breakImageType",
            type: "select",
            label: "休息背景",
            options: [option("remote", "远程图片"), option("none", "无背景")],
          },
          {
            key: "breakBgImage",
            type: "text",
            label: "休息背景地址",
          },
        ];
      case "musicPlayer":
        return [
          {
            key: "mobileMusicSourceInfo",
            type: "info",
            label: "音乐来源：NAS 音乐",
            description: "移动端无法读取桌面本地音乐文件夹；请使用 Subsonic / OpenSubsonic 服务。",
          },
          {
            key: "cloudStreamQuality",
            type: "select",
            label: "移动流媒体质量",
            options: [option("original", "原始质量"), option("320", "320 kbps"), option("192", "192 kbps（推荐）"), option("128", "128 kbps")],
          },
          { key: "autoPlay", type: "switch", label: "自动播放", description: "移动系统可能要求首次点击后才能开始音频播放。" },
        ];
      case "almanac":
        return [
          {
            key: "almanacStyle",
            type: "select",
            label: "黄历样式",
            options: [option("classic", "经典"), option("simple", "简洁")],
          },
        ];
      case "stikynot":
        return [
          {
            key: "stikynotStyle",
            type: "select",
            label: "便签样式",
            options: STIKYNOT_STYLE_PRESETS.map((preset) => option(preset.value, preset.label)),
          },
        ];
      case "News":
        return [
          {
            key: "NewsType",
            type: "select",
            label: "资讯类型",
            options: [
              option("daily-news-bulletin", "每日早报"),
              option("daily-news-bulletin-v2", "每日早报 v2"),
              option("daily-news-bulletin-v3", "国内要闻"),
              option("daily-news-bulletin-weather", "每日早报 + 天气"),
              option("daily-news-zhihu", "知乎日报"),
            ],
          },
        ];
      case "constellation":
        return [
          {
            key: "selectedConstellation",
            type: "select",
            label: "星座",
            options: CONSTELLATION_OPTIONS.map((item) => option(item.value, item.label)),
          },
          {
            key: "constellationStyle",
            type: "select",
            label: "展示样式",
            options: CONSTELLATION_STYLE_OPTIONS.map((item) => option(item.value, item.label)),
          },
        ];
      case "historyDays":
        return [
          {
            key: "historyDaysType",
            type: "select",
            label: "显示方式",
            options: [option("list", "列表"), option("img", "图片")],
          },
        ];
      case "PicCaro":
        return [
          { key: "PicFolderPath", type: "text", label: "图片文件夹路径" },
          { key: "PicAutoPlay", type: "switch", label: "自动播放" },
          {
            key: "PicInterval",
            type: "number",
            label: "切换间隔（秒）",
            min: 1,
            max: 60,
          },
          { key: "PicNavigation", type: "switch", label: "显示导航" },
          { key: "PicPagination", type: "switch", label: "显示分页" },
          {
            key: "PicEffect",
            type: "select",
            label: "切换效果",
            options: [
              option("slide", "滑动"),
              option("fade", "淡入淡出"),
              option("cube", "立方体"),
            ],
          },
          {
            key: "PicRandomSwitch",
            type: "switch",
            label: "随机切换",
          },
        ];
      case "CYBMOK":
        return [
          {
            key: "cybmokStorageInfo",
            type: "info",
            label: "功德数据保存在插件本地，并由所有木鱼组件自动共享。",
          },
          {
            key: "CMKnockSound",
            type: "select",
            label: "敲击音效",
            options: [
              option("普通", "普通"),
              option("清脆", "清脆"),
              option("低沉", "低沉"),
            ],
          },
        ];
      case "fixedAssets":
        return [
          titleField("fixedAssetsTitle", "固定资产"),
          {
            key: "fixedAssetsStorageInfo",
            type: "info",
            label: "固定资产数据保存在插件本地，并由所有固定资产组件自动共享。",
          },
          limitField("fixedAssetsListLimit"),
          {
            key: "fixedAssetsSortBy",
            type: "select",
            label: "排序方式",
            options: [
              option("updated", "按更新时间"),
              option("created", "按创建时间"),
              option("name", "按名称"),
            ],
          },
          {
            key: "fixedAssetsItemCostPeriod",
            type: "select",
            label: "费用周期",
            options: [
              option("day", "日"),
              option("week", "周"),
              option("month", "月"),
              option("quarter", "季度"),
              option("year", "年"),
            ],
          },
          {
            key: "fixedAssetsShowHourly",
            type: "switch",
            label: "显示小时费用",
          },
          {
            key: "fixedAssetsShowMonthly",
            type: "switch",
            label: "显示月费用",
          },
          {
            key: "fixedAssetsShowYearly",
            type: "switch",
            label: "显示年费用",
          },
        ];
      case "accounting":
        return [
          titleField("accountingTitle", "记账"),
          limitField("accountingHomeRecentLimit"),
          {
            key: "accountingShowBudget",
            type: "switch",
            label: "显示预算",
          },
          {
            key: "accountingShowRecentRecords",
            type: "switch",
            label: "显示最近流水",
          },
        ];
      case "enhancedDiary":
        return [
          {
            key: "enhancedDiaryInfo",
            type: "info",
            label: "增强日记使用独立工作区",
            description:
              "移动端主页只负责放置入口，详细配置请在组件内部工作区完成。",
          },
        ];
      default:
        return [
          {
            key: "fallback",
            type: "info",
            label: "该组件暂未提供移动端精简设置",
            description: "保存会保留当前配置，不会改动底层数据结构。",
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
          { label: "全部分组", value: "__all__" },
          { label: VIRTUAL_UNGROUPED_NAME, value: VIRTUAL_UNGROUPED_ID },
          ...result.groups.map((g) => ({ label: g.name, value: g.id })),
          ...staleIds.map((id: string) => ({ label: `已失效 (${id.slice(0, 8)}...)`, value: id })),
        ];
      }
    } catch (error) {
      if (version !== mobileFavGroupVersion) return;
      mobileFavGroupError = error instanceof Error ? error.message : "分组列表暂不可用";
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
      {#if isLatestDocs}{t("widget.latestDocs.settings.loading", { title })}{:else}正在读取 {title} 设置...{/if}
    </div>
  {:else}
    <div class="mobile-content-form-body">
      <section class="mobile-form-section">
        <div class="mobile-form-section-title">
          <strong>{title}</strong>
          <span>{isLatestDocs ? t("widget.latestDocs.settings.mobile") : "移动端精简设置"}</span>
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
                  <div class="mobile-notebook-empty">{isLatestDocs ? t("widget.latestDocs.settings.notebooksEmpty") : "没有读取到笔记本"}</div>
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
            {musicCloudConfigured ? "修改 NAS 音乐服务" : "配置 NAS 音乐服务"}
          </button>
          <div class="mobile-form-info">
            <strong>{musicCloudConfigured ? "NAS 音乐服务已配置" : "NAS 音乐服务尚未配置"}</strong>
            <span>电脑与手机共用同一份服务器账号和双地址配置。</span>
          </div>
        {/if}

        {#if widgetType === "favorites"}
          <section class="mobile-form-section">
            <button type="button" class="mobile-form-notify-entry fm-mobile-manager-btn" class:fm-mobile-locked={!mobileAdvancedEnabled}
              onclick={() => {
                if (!mobileAdvancedEnabled) {
                  showMessage("收藏文档管理与分组为 VIP 专属功能。已有分组和组件设置会完整保留，开通或续费后可继续使用。", 5000, "info");
                  return;
                }
                onOpenSubpage("favorites-manager");
              }}>
              <PremiumMark size={14} />
              打开收藏文档管理
            </button>
          </section>
        {/if}

        {#if widgetType === "favorites" && form.favoritesGroupingEnabled && !mobileAdvancedEnabled}
          <div class="fm-loading-hint" style="padding:8px 0;font-size:12px;color:var(--b3-theme-secondary)">已有分组设置已保留，当前按免费版平铺方式展示，开通后自动恢复。</div>
        {:else if widgetType === "favorites" && form.favoritesGroupingEnabled && mobileAdvancedEnabled}
          <section class="mobile-form-section">
            <div class="mobile-form-section-title">
              <strong>选择显示的分组</strong>
              <span>选中"全部分组"或留空表示显示全部分组。</span>
            </div>
            <div class="mobile-favorites-group-selector">
              {#if mobileFavGroupLoading}
                <div class="fm-loading-hint">分组列表加载中...</div>
              {:else if mobileFavGroupError}
                <div class="fm-loading-hint">分组列表暂不可用（{mobileFavGroupError}），已保留原选择</div>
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
            <strong>纪念日中心</strong>
            <span>统一管理日期、分类、提醒和全局显示。</span>
          </div>
          <button
            type="button"
            class="mobile-form-notify-entry"
            onclick={openCountdownCenter}>打开纪念日中心</button
          >
          <label class="mobile-form-field"
            ><span>组件样式</span><select
              value={countdownStyleChoice}
              onchange={(event) =>
                selectCountdownStyle(event.currentTarget.value)}
              ><option value="list1">列表 1</option><option value="list2"
                >列表 2</option
              ><option value="card1">卡片 1</option><option value="card2"
                >卡片 2</option
              ><option value="center">纪念日中心</option
              ></select
            ></label
          >
          {#if form.countdownDisplaySystem === "classic"}
            {#if form.countdownStyle === "card1"}<label
                class="mobile-form-field"
                ><span>卡片背景</span><select
                  bind:value={form.countdownCard1BgSelect}
                  ><option value="remote">远程图片</option><option value="local"
                    >本地图片</option
                  ></select
                ></label
              ><label class="mobile-form-field"
                ><span>远程背景地址</span><input
                  type="text"
                  bind:value={form.countdownCard1RemoteBg}
                /></label
              >{:else if form.countdownStyle === "card2"}<label
                class="mobile-form-field"
                ><span>卡片颜色</span><input
                  type="color"
                  bind:value={form.countdownCard2BgColor}
                /></label
              >{:else if form.countdownStyle === "list2"}<label
                class="mobile-form-field"
                ><span>列表颜色</span><input
                  type="color"
                  bind:value={form.countdownList2BgColor}
                /></label
              >{/if}
          {:else}<label
              class="mobile-form-field"
              ><span>纪念日中心布局</span><select
                bind:value={form.countdownView.viewMode}
                ><option value="list">列表</option><option value="compact"
                  >紧凑</option
                ><option value="cards">卡片</option><option value="timeline"
                  >时间线</option
                ></select
              ></label
            >{/if}
          <label class="mobile-form-field"
            ><span>数据范围</span><select
              bind:value={form.countdownView.scopeMode}
              ><option value="all">全部事件</option><option value="filter"
                >按筛选</option
              ><option value="selected">指定事件</option></select
            ></label
          >
          {#if form.countdownView.scopeMode === "filter"}<div
              class="mobile-countdown-filter-chips"
            >
              <strong>分类</strong>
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
              <strong>标签</strong>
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
              <strong>指定事件</strong>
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
            ><span>时间范围</span><select
              bind:value={form.countdownView.dateRange}
              ><option value="all">全部</option><option value="today"
                >今天</option
              ><option value="next7">未来 7 天</option><option value="next30"
                >未来 30 天</option
              ><option value="next90">未来 90 天</option><option
                value="thisMonth">本月</option
              ><option value="thisYear">本年</option></select
            ></label
          >
          <label class="mobile-form-field"
            ><span>排序</span><select bind:value={form.countdownView.sortBy}
              ><option value="nearest">最近</option><option value="priority"
                >优先级</option
              ><option value="manual">手动</option><option value="name"
                >名称</option
              ></select
            ></label
          >
          <label class="mobile-form-field"
            ><span>最大数量</span><input
              type="number"
              min="1"
              max="100"
              bind:value={form.countdownView.maxItems}
            /></label
          >
          {#if form.countdownDisplaySystem === "center"}<label class="mobile-form-field"
            ><span>跟随全局显示</span><span class="mobile-switch"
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
            {#each [["showWeekday", "显示星期"], ["showOriginalDate", "显示原始日期"], ["showOccurrenceDate", "显示发生日期"], ["showLunarDate", "显示农历"], ["showCategory", "显示分类"], ["showTags", "显示标签"], ["showPriority", "显示优先级"], ["showCountLabel", "显示周年/年龄"], ["showNotePreview", "显示备注"], ["showLinkedNoteAction", "显示关联笔记按钮"]] as item}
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
              ><span>日期格式</span><select
                bind:value={form.countdownView.displayOverrides.dateFormat}
                ><option value="localized">中文年月日</option><option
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
              >{widgetType === "reviewDocs" ? "复习通知" : "番茄钟通知"}</strong
            >
            <span>通知规则全局共享，不随当前组件重复保存。</span>
          </div>
          <button
            type="button"
            class="mobile-form-notify-entry"
            disabled={!mobileAdvancedEnabled || !isNotificationCenterFeatureAvailable()}
            onclick={() => openNotificationSettings(
              widgetType === "reviewDocs" ? "review-notify" : "focus-notify",
            )}
          >
            打开{widgetType === "reviewDocs" ? "复习" : "番茄钟"}通知设置
          </button>
        </section>
      {/if}
    </div>

    <div class="mobile-form-actions">
      <button type="button" class="mobile-form-cancel" onclick={onClose}>
        {isLatestDocs ? t("common.cancel") : "取消"}
      </button>
      <button type="submit" class="mobile-form-confirm" disabled={isSaving}>
        {#if isLatestDocs}
          {isSaving ? t("settings.save.working") : t("common.save")}
        {:else}
          {isSaving ? "保存中..." : "保存"}
        {/if}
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
