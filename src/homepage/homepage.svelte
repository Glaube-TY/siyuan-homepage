<script lang="ts">
    import { provideI18n, useI18n } from "@/i18n/svelteI18n";
    import { DEFAULT_HOMEPAGE_TITLE } from "./configLoader";
    import { getThemeDisplayDescription, getThemeDisplayName } from "./theme/api/displayNames";
    import { run } from 'svelte/legacy';

    import { onMount, onDestroy, tick } from "svelte";
    import { SvelteMap } from "svelte/reactivity";
    import { Menu, showMessage } from "siyuan";

    import { writable } from "svelte/store";
    import {
        getHomepageLayoutEditMenuItem,
        registerHomepageLayoutEditMenu,
        restoreHomepageLayoutOrder,
        startHomepageLayoutEdit,
    } from "./desktopLayoutEdit";
    import { canSaveLayoutFromRestoreState } from "../components/utils/widgetBlock/utils/layout-save-guard";

    import {
        saveLayout,
        saveLayoutWithResult,
        restoreLayout,
        type HomepageLayoutRuntimeOptions,
    } from "../components/utils/widgetBlock/utils/layout-handler";
    import {
        DEFAULT_WIDGET_GAP,
        DEFAULT_WIDGET_LAYOUT_NUMBER,
        loadWidgetLayoutSettings,
        loadLayoutSnapshotForContext,
        setActiveComponentSectionForCurrentDevice,
        normalizeLayoutItems,
        readCoordinatedSnapshotForContext,
        resolveEffectiveWidgetLayoutSettings,
        type RestoreLayoutResult,
    } from "../components/utils/widgetBlock/utils/layout-shared";
    import { handleLoad, type DragController } from "./topBanner/drag";
    import {
        loadStatsDataResult,
        parseDurationExpression,
        prepareHomepageStatistics,
    } from "./header/stats-loader";
    import {
        buildHomepageStatusAiCacheKey,
        generateHomepageStatusText,
        loadHomepageStatusFacts,
        type HomepageStatusAiConfig,
    } from "./header/status-ai-generator";
    import { STAT_INDEX_UPDATED_EVENT } from "@/components/tools/statisticalAPI";
    import {
        createOpenHomepageSetting,
        handleButtonClick,
        getButtonAction,
    } from "./header/quick-button";
    import {
        updateMouseEffects,
        createClickEffect,
        cleanupMouseEffects,
        type MouseEffectConfig,
    } from "./effects/mouseEffects";
    import {
        updateHomepageBackgroundImageStyle,
        cleanupHomepageBackgroundImageStyle,
    } from "./effects/backgroundImage";
    import {
        updateFallingEffects,
        cleanupFallingEffects,
    } from "./effects/fallingEffects";
    import type { FallingEffectConfig } from "./effects/fallingEffects";
    import {
        normalizeHomepageConfigData,
        planHomepageBannerImage,
        planHomepageBackgroundImage,
        homepageBannerImageCache,
        homepageBackgroundImageCache,
        resolveButtonsList,
        loadBannerDisplaySettings,
        saveBannerDisplaySettings,
        type HomepageStatusTextMode,
    } from "./configLoader";
    import { HomepageReadScope, HomepageReadScopeInvalidatedError } from "@/utils/runtime/homepageReadScope";
    import { getSurfaceLayoutPath, getSurfaceManifestPath, getSurfaceViewPath } from "./deviceView/deviceViewPaths";
    import { createDeferredAppearanceUpdater } from "@/utils/runtime/deferredAppearance";
    import { getCurrentDeviceViewContext } from "./deviceView/deviceViewContext";
    import { readWidgetInstanceDocument } from "./deviceView/widgetInstanceRepository";
    import { readDeviceViewManifest, readDeviceViewSettings } from "./deviceView/deviceViewStorage";
    import { DeviceViewAccessBlockedError } from "./deviceView/deviceViewErrors";
    import { deriveDesktopHomepageConfig, deriveDesktopHomepageSectionsFromLayout } from "./deviceView/desktopHomepageSectionModel";
    import { hasSameJsonSemantic } from "./deviceView/jsonSafe";
    import {
        HOMEPAGE_AGENT_STORAGE_CHANGED_EVENT,
        type HomepageAgentStorageChangedDetail,
    } from "./deviceView/deviceViewEvents";
    import { shouldConfirmEmptyLayout } from "./deviceView/confirmedEmptyLayout";
    import {
        DEFAULT_BACKGROUND_IMAGE_BLUR,
        DEFAULT_BACKGROUND_IMAGE_OPACITY,
        DEFAULT_BANNER_GLASS_BLUR,
        DEFAULT_BANNER_GLASS_COLOR,
        DEFAULT_BANNER_GLASS_COLOR_MODE,
        DEFAULT_BANNER_GLASS_OPACITY,
        DEFAULT_BANNER_INTEGRATED_COLOR,
        DEFAULT_QUICK_BUTTON_STYLE,
        isComponentSectionsEffective,
        normalizeComponentSections,
        normalizeComponentSectionsNavAlign,
        type BannerGlassColorMode,
        type ComponentSection,
        type ComponentSectionsNavAlign,
        type QuickButtonStyle,
    } from "./homepageSetting/config";
    import type {
        HomepageSettingFocusTarget,
        HomepageSettingSubTab,
    } from "./homepageSetting/types";
    import {
        DEFAULT_STATS_INFO_TEXT,
        DEFAULT_STATUS_AI_MAX_CHARS,
        DEFAULT_STATUS_AI_PROMPT,
        DEFAULT_STATUS_AI_STAT_KEYS,
        HOMEPAGE_STATUS_STAT_DEFINITIONS,
        normalizeHomepageStatusTextMode,
        normalizeStatusAiMaxChars,
        normalizeStatusAiModelId,
        normalizeStatusAiPrompt,
        normalizeStatusAiThinkingEnabled,
        normalizeStatusAiStatKeys,
        type HomepageStatusStatKey,
    } from "./status-text-config";
    import { assertSectionLayoutInvariants } from "@/components/utils/widgetBlock/utils/layout-section-ops";
    import { mapWithConcurrency } from "@/utils/async/mapWithConcurrency";
    import { createLatestWinsAsyncQueue } from "@/utils/async/latestWinsAsyncQueue";
    import { scheduleIdleTask } from "@/utils/runtime/idleTask";
    import { createHomepageOperationGuide } from "./onboarding/homepageOperationGuide";
    import { createRuntimePerformanceTrace } from "@/utils/performance/runtimePerformance";
    import {
        clearPreservedWidgetElementAfterAppend,
        captureHomepageWidgetDomSnapshot,
        cleanupStalePreservedWidgetEntries,
        enumerateHomepageWidgetElements,
        getDirectWidgetElements,
        isElementDirectChildOfScopedContainer,
        matchesHomepageWidgetDomSnapshot,
        restoreHomepageWidgetDomSnapshot,
        storePreservedWidgetElement,
        type HomepageWidgetDomSnapshot,
    } from "./homepage-widget-dom";

    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
    import "./style/homepage.scss"
    import "./theme/style/theme-host.scss";
    import HomepageInitialLoadOverlay from "./theme/components/HomepageInitialLoadOverlay.svelte";
    import HomepageThemeHost from "./theme/components/HomepageThemeHost.svelte";
    import HomepageThemeRegion from "./theme/components/HomepageThemeRegion.svelte";
    import CoreFooter from "./theme/components/CoreFooter.svelte";
    import { registerBuiltinHomepageThemes } from "./theme/registry/builtinThemeDiscovery";
    import {
        CLASSIC_HOMEPAGE_THEME_ID,
        homepageThemeRegistry,
    } from "./theme/registry/themeRegistry";
    import {
        createBuiltinButton,
        isHomepageContextOnlyAction,
    } from "./buttonRegistry";
    import { normalizeHomepageAppearanceConfig } from "./theme/runtime/appearanceConfig";
    import { createHomepageEntitlementSnapshot } from "./theme/runtime/entitlementResolver";
    import { resolveHomepageTheme } from "./theme/runtime/themeResolver";
    import { resolveHomepageFooterPresentation } from "./theme/runtime/footerPresentation";
    import { createHomepageActionsModel } from "./theme/runtime/homepageActionRuntime";
    import { resolveHomepageSectionNavigationActiveId } from "./theme/runtime/homepageSectionRuntime";
    import { HomepagePersistentRegionManager } from "./theme/runtime/persistentRegionManager";
    import { supportsHomepageThemeBanner } from "./theme/runtime/themeFeatures";
    import { dispatchHomepageThemeTransition } from "./theme/runtime/themeTransitionEvents";
    import { isCompactDesktopWidgetTheme } from "./theme/widgetPresentation/runtime";
    import {
        DEFAULT_HOMEPAGE_TOP_LAYOUT,
        type HomepageTopLayoutModel,
    } from "./theme/runtime/topLayout";
    import { syncHomepageWidgetPresentations } from "./theme/widgetPresentation/syncRuntime";
    import { serializeWidgetShellTokens } from "./theme/widgetPresentation/shell";
    import type {
        HomepagePersistentRegionName,
        HomepageContextRegion,
        HomepageThemeProps,
        ThemeResolution,
    } from "./theme/api/types";

    export const app = undefined;
    interface Props {
        plugin: any;
        showIcon?: any;
    }

    let { plugin, showIcon = writable(true) }: Props = $props();
    provideI18n(() => plugin);
    const { t, date, number, language } = useI18n();

    registerBuiltinHomepageThemes();

    let bannerEnabled = $state(true);
    let bannerImage = $state<HTMLImageElement>();
    let bannerHeight = $state(300);
    let bannerImgSrc = $state("");
    let reserveBannerHeight = $state(false);
    const bannerImageUpdater = createDeferredAppearanceUpdater(homepageBannerImageCache);
    const backgroundImageUpdater = createDeferredAppearanceUpdater(homepageBackgroundImageCache);
    let homepageOpenReadScope: HomepageReadScope | undefined;
    let homepageStartupSyncAbort: AbortController | undefined;
    let startDeferredHomepageImages: (() => void) | undefined;
    let bannerFallbackReason = $state<"premium_required" | undefined>(undefined);
    let bannerEmptyReason = $state<"unconfigured" | undefined>(undefined);
    const PREMIUM_BANNER_FALLBACK_HEIGHT = 100;
    const EMPTY_BANNER_HEIGHT = 96;
    let homepageTopLayout = $state<HomepageTopLayoutModel>({ ...DEFAULT_HOMEPAGE_TOP_LAYOUT });
    let quickButtonStyle = $state<QuickButtonStyle>("default");
    let bannerTitleColor = $state("#ffffff");
    let bannerStatusColor = $state("#ffffff");
    let bannerButtonColor = $state("#ffffff");
    let bannerGlassEnabled = $state(false);
    let bannerGlassColorMode = $state<BannerGlassColorMode>("theme");
    let bannerGlassColor = $state("#ffffff");
    let bannerGlassOpacity = $state(18);
    let bannerGlassBlur = $state(12);
    let backgroundImageEnabled = $state(false);
    let backgroundImageGlobalEnabled = $state(false);
    let backgroundImageSrc = $state("");
    let backgroundImageOpacity = $state(DEFAULT_BACKGROUND_IMAGE_OPACITY);
    let backgroundImageBlur = $state(DEFAULT_BACKGROUND_IMAGE_BLUR);
    let currentBlockForSettings: HTMLElement | null = null;
    const currentBlockForSettingsRef = { value: currentBlockForSettings };

    let titleIconType: "emoji" | "image" = $state("emoji");
    let tempTitleIconEmoji = $state("🏠");
    let tempTitleIconImage: string | null = $state(null);
    let pageTitle = $state(DEFAULT_HOMEPAGE_TITLE);

    let tempTitleIconStyle: string = $state("square");

    let statsInfoText = $state(DEFAULT_STATS_INFO_TEXT);
    let statusTextMode = $state<HomepageStatusTextMode>("custom");
    let statusAiPrompt = $state(DEFAULT_STATUS_AI_PROMPT);
    let statusAiMaxChars = $state(DEFAULT_STATUS_AI_MAX_CHARS);
    let statusAiProviderId = $state("");
    let statusAiModelId = $state("");
    let statusAiThinkingEnabled = $state(false);
    let statusAiStatKeys = $state<HomepageStatusStatKey[]>([...DEFAULT_STATUS_AI_STAT_KEYS]);
    type HomepageStatusAiRuntimeState =
        | "idle"
        | "disabled"
        | "no_premium"
        | "no_model"
        | "generating"
        | "success"
        | "failed"
        | "aborted";
    let statusAiRuntimeState = $state<HomepageStatusAiRuntimeState>("idle");
    let statusAiVisibleErrorMessage = $state("");
    let isRefreshingStatusText = $state(false);
    let homepageConfigLoaded = $state(false);
    type HomepageInitialLoadState = "loading" | "revealing" | "ready" | "error";
    let homepageInitialLoadState = $state<HomepageInitialLoadState>("loading");
    let homepageInitialLoadProgress = $state(4);
    let homepageInitialLoadDetail = $state("正在连接主页运行时…");
    let initialThemeRendererMounted = $state(false);
    type HomepageThemeTransitionState = Readonly<{
        requestId: number;
        themeId: string;
        themeName: string;
        firstActivation: boolean;
        startedAt: number;
        trace: ReturnType<typeof createRuntimePerformanceTrace>;
    }>;
    const warmedHomepageThemeIds = new Set<string>();
    const MIN_THEME_TRANSITION_OVERLAY_MS = 120;
    let homepageThemeTransition = $state.raw<HomepageThemeTransitionState | null>(null);
    let homepageThemeTransitionSequence = 0;
    let homepageThemeTransitionTimer: number | null = null;
    const themeTransitionOverlayActive = $derived(homepageThemeTransition?.firstActivation === true);

    let footerEnabled = $state(true);
    let footerContent = $state("");

    let mouseIcon = $state("default");
    let mouseGlobalEnabled = $state(false);
    let MouseTrailEnabled = $state(false);
    let ClickEffectEnabled = $state(false);
    let ClickEffectContent = $state("");
    let FallEffectsEnabled = false;
    let GlobalFallingEffectsEnabled = false;
    let FallingIcon = "snow";
    let FallingDensity = "medium";
    let FallingSpeed = "medium";
    let advanced = $state(false);
    let homepageAppearance = $state(normalizeHomepageAppearanceConfig(undefined));
    let themeResolution = $state.raw<ThemeResolution>(resolveHomepageTheme({
        preferredThemeId: CLASSIC_HOMEPAGE_THEME_ID,
        surface: "desktop-homepage",
        registry: homepageThemeRegistry,
        entitlement: createHomepageEntitlementSnapshot(false),
    }));
    let pendingThemeResolution: ThemeResolution | null = null;
    let pendingThemeWidgetIdentitySnapshot: Array<{
        id: string;
        element: HTMLElement;
        instance: unknown;
        sectionId: string;
        temporarilyPreserved: boolean;
        layout: Readonly<{
            gridColumn: string;
            gridRow: string;
            order: string;
        }>;
    }> | null = null;
    let persistentRegionManager: HomepagePersistentRegionManager | null = null;
    const pendingPersistentRegionHosts = new Map<HomepagePersistentRegionName, HTMLElement>();
    const pendingPersistentRegionAnchors = new Map<HomepagePersistentRegionName, HTMLElement>();

    const themeRegionFacade = {
        attach(name: HomepagePersistentRegionName, anchor: HTMLElement) {
            pendingPersistentRegionAnchors.set(name, anchor);
            persistentRegionManager?.attach(name, anchor);
        },
        detach(name: HomepagePersistentRegionName, anchor: HTMLElement) {
            if (pendingPersistentRegionAnchors.get(name) === anchor) {
                pendingPersistentRegionAnchors.delete(name);
            }
            persistentRegionManager?.detach(name, anchor);
        },
    };

    function initializePersistentRegionManager(node: HTMLElement) {
        persistentRegionManager = new HomepagePersistentRegionManager(node);
        for (const [name, host] of pendingPersistentRegionHosts) {
            persistentRegionManager.registerHost(name, host);
        }
        for (const [name, anchor] of pendingPersistentRegionAnchors) {
            persistentRegionManager.attach(name, anchor);
        }
        return {
            destroy() {
                persistentRegionManager?.destroy();
                persistentRegionManager = null;
                pendingPersistentRegionHosts.clear();
                pendingPersistentRegionAnchors.clear();
            },
        };
    }

    function registerPersistentHost(node: HTMLElement, name: HomepagePersistentRegionName) {
        pendingPersistentRegionHosts.set(name, node);
        persistentRegionManager?.registerHost(name, node);
        const anchor = pendingPersistentRegionAnchors.get(name);
        if (anchor) persistentRegionManager?.attach(name, anchor);
        return {
            destroy() {
                if (pendingPersistentRegionHosts.get(name) === node) {
                    pendingPersistentRegionHosts.delete(name);
                }
            },
        };
    }

    type ButtonItem = {
        id: number;
        label: string;
        checked: boolean;
        shortcut?: string;
        order: number;
        action?: string;
    };
    let buttonsList: ButtonItem[] = $state([]);

    let widgetLayoutNumber = $state(DEFAULT_WIDGET_LAYOUT_NUMBER);
    let widgetGap = $state(DEFAULT_WIDGET_GAP);
    let initialWidgetGridReady = $state(false);
    let componentSectionsEnabled = $state(false);
    let componentSections = $state<ComponentSection[]>(normalizeComponentSections(undefined));
    let componentSectionsNavAlign = $state<ComponentSectionsNavAlign>("left");
    let requestedComponentSectionId = $state<string | undefined>(undefined);
    let preparingComponentSectionId = $state<string | undefined>(undefined);
    let activeComponentSectionId = $state<string | undefined>(undefined);
    let navigationActiveComponentSectionId = $derived(resolveHomepageSectionNavigationActiveId({
        requestedSectionId: requestedComponentSectionId,
        activeSectionId: activeComponentSectionId,
        sectionIds: componentSections.map((section) => section.id),
    }));
    let effectiveComponentSectionsEnabled = $derived(
        isComponentSectionsEffective(
            { componentSectionsEnabled, componentSections },
            advanced,
        ),
    );
    let destroyBannerDrag: DragController | null = null;

    // 普通组件区不是分栏，使用空字符串作为内部运行时标识，不写入也不显示为导航项。
    const ROOT_COMPONENT_SECTION_ID = "";

    // 本地容器引用：避免全局 selector 在实例重叠时命中错容器
    const componentSectionContainers = new Map<string, HTMLElement>();
    type SectionRuntimeStatus = "unloaded" | "loading" | "ready" | "degraded" | "failed" | "stale";
    interface SectionRuntimeState {
        layoutRevision: number;
        sectionContentSignature: string;
        declaredWidgetIds: string[];
        expectedIds: string[];
        failedWidgetIds: string[];
        unresolvedWidgetIds: string[];
        effectiveColumns?: number;
        effectiveGap?: number;
        structuralComplete: boolean;
        status: SectionRuntimeStatus;
        reason?: string;
    }
    let sectionRuntimeStates = new SvelteMap<string, SectionRuntimeState>();
    const componentSectionRestoreInFlight = new Map<string, Promise<RestoreLayoutResult>>();
    const preservedWidgetElements = new Map<string, HTMLElement>();
    let preserveMountedWidgetsOnNextContainerDestroy = false;
    // 是否正在拖动主页组件（任意分栏/root）。Agent storage event 在拖动中只 pending，
    // 避免在用户 drag DOM 过程中执行 restore。
    let homepageLayoutDragging = false;
    let homepageLayoutSaving = false;
    let homepageLayoutEdit = $state.raw<{
        container: HTMLElement;
        sectionId: string;
        dispose: () => void;
        focusOrigin: HTMLElement | null;
    } | null>(null);
    let layoutEditDoneButton = $state<HTMLButtonElement>();

    // 每个可见容器独立运行状态
    const sectionResizeObservers = new Map<string, ResizeObserver>();
    const sectionInfrastructureContainers = new Map<string, HTMLElement>();
    let activeSectionPersistenceRequestId = 0;
    let activeSectionPersistenceTask: Promise<void> = Promise.resolve();
    const activeSectionPersistenceQueue = createLatestWinsAsyncQueue(
        async ({ sectionId, fixedContext, requestId }: {
            sectionId: string;
            fixedContext: ReturnType<typeof getCurrentDeviceViewContext>;
            requestId: number;
        }) => {
            try {
                const committedRevision = await setActiveComponentSectionForCurrentDevice(
                    plugin,
                    sectionId,
                    "desktop-homepage",
                    fixedContext,
                );
                if (
                    requestId === activeSectionPersistenceRequestId
                    && !homepageComponentDestroyed
                ) {
                    for (const [runtimeSectionId, state] of sectionRuntimeStates) {
                        if (
                            (state.status === "ready" || state.status === "degraded")
                            && state.structuralComplete
                        ) {
                            setSectionRuntimeState(runtimeSectionId, { ...state, layoutRevision: committedRevision });
                        }
                    }
                }
            } catch (error) {
                if (!homepageComponentDestroyed && requestId === activeSectionPersistenceRequestId) {
                    showMessage(t("shell.theSectionIsOpenItsActiveState"), 5000, "info");
                }
                throw error;
            }
        },
        (_current, next) => next,
    );
    let sectionWidgetLayoutNumbers = new SvelteMap<string, number>();
    let sectionWidgetGaps = new SvelteMap<string, number>();

    // 普通组件区是否有可见组件；用于在分栏开启且根区为空时折叠空白。
    let rootComponentSectionHasWidgets = $state(false);

    function getCurrentHomepageDomScope(currentContainer?: HTMLElement | null) {
        return {
            componentSectionContainers,
            preservedWidgetElements,
            currentContainer,
        };
    }

    // 分栏真实生效时不再显示普通组件区，全部组件按全局 order 渲染在活动分栏中。
    let showRootComponentSection = $derived(!effectiveComponentSectionsEnabled);

    // 普通组件区已完成恢复且没有可见组件时才折叠自身；恢复前必须保持可见，避免 ECharts 拿不到尺寸。
    let rootComponentSectionCollapsed = $derived(
        showRootComponentSection &&
        ["ready", "degraded"].includes(sectionRuntimeStates.get(ROOT_COMPONENT_SECTION_ID)?.status || "") &&
        !rootComponentSectionHasWidgets
    );

    // 初始化状态标记：确保只初始化一次
    let customContentInitialized = false;

    // CSS 变量更新：统一基础格子高度，并同步 grid 列数与间距。
    // 返回 true 表示网格参数已成功写入容器；false 表示前置条件不满足。
    function updateCustomGridMetricsForContainer(container: HTMLElement | null, layoutNumber: number, gap: number): boolean {
        if (!container) return false;
        if (!Number.isInteger(layoutNumber) || layoutNumber <= 0) return false;
        if (!Number.isFinite(gap) || gap < 0) return false;
        if (!container.isConnected) return false;
        const clientWidth = container.clientWidth;
        if (clientWidth <= 0) return false;

        const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        const savedGapPx = gap * rootFontSize;
        const comfortableDefaultGap = isCompactDesktopWidgetTheme(themeResolution.effectiveThemeId);
        const comfortableGapPx = comfortableDefaultGap && gap === DEFAULT_WIDGET_GAP
            ? Math.min(12, Math.max(10, clientWidth / 150))
            : savedGapPx;
        const gapPx = (clientWidth - comfortableGapPx * (layoutNumber - 1)) / layoutNumber >= 16
            ? comfortableGapPx
            : savedGapPx;
        const cellSize = (clientWidth - gapPx * (layoutNumber - 1)) / layoutNumber;

        if (!Number.isFinite(cellSize) || cellSize <= 0) return false;

        container.style.setProperty("--widget-cell-size", `${cellSize}px`);
        container.style.gridTemplateColumns = `repeat(${layoutNumber}, minmax(0, 1fr))`;
        container.style.gap = `${gapPx}px`;
        return true;
    }

    function countVisibleWidgetsInContainer(container: HTMLElement | null): number {
        if (!container) return 0;
        return Array.from(container.children).filter(
            (child): child is HTMLElement => child instanceof HTMLElement && child.classList.contains("widget-block"),
        ).length;
    }

    // 更新所有可见容器的网格参数；优先使用容器自身保存的列数/间距，未设置则回退到根布局值。
    function updateCustomGridMetrics(): void {
        const rootContainer = getComponentSectionContainer(ROOT_COMPONENT_SECTION_ID);
        if (rootContainer) {
            updateCustomGridMetricsForContainer(rootContainer, widgetLayoutNumber, widgetGap);
            rootComponentSectionHasWidgets = countVisibleWidgetsInContainer(rootContainer) > 0;
        } else {
            rootComponentSectionHasWidgets = false;
        }
        for (const sectionId of componentSections.map((section) => section.id)) {
            const container = getComponentSectionContainer(sectionId);
            if (!container || container.classList.contains("hidden")) continue;
            const layoutNumber = sectionWidgetLayoutNumbers.get(sectionId) ?? widgetLayoutNumber;
            const gap = sectionWidgetGaps.get(sectionId) ?? widgetGap;
            updateCustomGridMetricsForContainer(container, layoutNumber, gap);
        }
    }

    function getCurrentComponentSectionId(): string | undefined {
        return effectiveComponentSectionsEnabled ? activeComponentSectionId : ROOT_COMPONENT_SECTION_ID;
    }

    function normalizeRuntimeSectionId(sectionId: string | null | undefined): string {
        return typeof sectionId === "string" ? sectionId.trim() : "";
    }

    function setSectionRuntimeState(sectionId: string, state: SectionRuntimeState): void {
        sectionRuntimeStates.set(sectionId, {
            ...state,
            declaredWidgetIds: [...state.declaredWidgetIds],
            expectedIds: [...state.expectedIds],
            failedWidgetIds: [...state.failedWidgetIds],
            unresolvedWidgetIds: [...state.unresolvedWidgetIds],
        });
    }

    function markSectionRuntimeState(sectionId: string, status: SectionRuntimeStatus, reason?: string): void {
        const previous = sectionRuntimeStates.get(sectionId);
        setSectionRuntimeState(sectionId, {
            layoutRevision: previous?.layoutRevision ?? 0,
            sectionContentSignature: previous?.sectionContentSignature ?? "",
            declaredWidgetIds: previous?.declaredWidgetIds ?? [],
            expectedIds: previous?.expectedIds ?? [],
            failedWidgetIds: previous?.failedWidgetIds ?? [],
            unresolvedWidgetIds: previous?.unresolvedWidgetIds ?? [],
            effectiveColumns: previous?.effectiveColumns,
            effectiveGap: previous?.effectiveGap,
            structuralComplete: previous?.structuralComplete ?? false,
            status,
            ...(reason ? { reason } : {}),
        });
    }

    function clearSectionRuntimeState(sectionId: string): void {
        sectionRuntimeStates.delete(sectionId);
    }

    function haveSameOrderedIds(left: readonly string[], right: readonly string[]): boolean {
        return left.length === right.length && left.every((id, index) => id === right[index]);
    }

    function getContainerWidgetIds(container: HTMLElement): string[] {
        return Array.from(container.children)
            .filter((child): child is HTMLElement => (
                child instanceof HTMLElement && child.classList.contains("widget-block") && Boolean(child.id)
            ))
            .map((element) => element.id);
    }

    function snapshotComponentSectionsForRuntime(sections: ComponentSection[]): ComponentSection[] {
        return Array.from(sections, (section) => ({
            id: section.id,
            name: section.name,
            createdAt: section.createdAt,
            updatedAt: section.updatedAt,
        }));
    }

    function getComponentSectionContainer(sectionId: string): HTMLElement | null {
        return componentSectionContainers.get(sectionId) || null;
    }

    function activateComponentSectionContainer(sectionId: string | undefined = getCurrentComponentSectionId()): HTMLElement | null {
        const effectiveSectionId = sectionId ?? ROOT_COMPONENT_SECTION_ID;
        const container = getComponentSectionContainer(effectiveSectionId);
        if (!container) return null;
        setupContainerInfrastructure(container, effectiveSectionId);
        return container;
    }

    function registerCustomContentContainer(node: HTMLElement, sectionId: string) {
        const sectionsEnabledAtRegistration = effectiveComponentSectionsEnabled;
        componentSectionContainers.set(sectionId, node);
        const unregisterLayoutEditMenu = registerHomepageLayoutEditMenu(node, () => {
            if (!canEditHomepageSection(sectionId, node)) return undefined;
            const editing = homepageLayoutEdit?.container === node;
            return {
                icon: "iconMove",
                label: editing ? t("shell.exitLayoutEditing") : t("shell.editLayout"),
                checked: editing,
                click: () => toggleHomepageLayoutEdit(sectionId, node),
            };
        });

        return {
            destroy() {
                unregisterLayoutEditMenu();
                if (homepageLayoutEdit?.container === node) finishHomepageLayoutEdit(false);
                // 仅在“普通布局 ↔ 分栏布局”真实切换时暂存健康实例；普通配置更新和标签切换不触发。
                const shouldPreserve = (
                    !homepageComponentDestroyed
                    && (
                        preserveMountedWidgetsOnNextContainerDestroy
                        || sectionsEnabledAtRegistration !== effectiveComponentSectionsEnabled
                    )
                );
                const widgetElements = getDirectWidgetElements(node);
                const healthyElements = new Set(widgetElements.filter((element) => (
                    (element as any).__widgetBlockInstance?.hasMountedContent?.() === true
                )));
                let preservationSucceeded = false;
                let preservationFailure: string | undefined;

                try {
                    if (shouldPreserve) {
                        const scope = getCurrentHomepageDomScope(node);
                        const enumeration = enumerateHomepageWidgetElements(scope);
                        const duplicate = Array.from(enumeration.elementsById.entries())
                            .find(([, elements]) => elements.length > 1);
                        preservationFailure = enumeration.ownershipErrors[0]
                            ?? (duplicate ? `存在重复组件实例 ${duplicate[0]}` : undefined);
                        if (!preservationFailure) {
                            for (const element of healthyElements) {
                                const existing = preservedWidgetElements.get(element.id);
                                if (existing && existing !== element) {
                                    preservationFailure = `preserved Map 中已存在另一个组件实例 ${element.id}`;
                                    break;
                                }
                            }
                        }

                        if (!preservationFailure) {
                            const transactionSnapshot = captureHomepageWidgetDomSnapshot(scope);
                            const staleElements = new Set(
                                enumeration.stalePreservedEntries.map(([, element]) => element),
                            );
                            transactionSnapshot.preservedEntries = transactionSnapshot.preservedEntries
                                .filter(([, element]) => !staleElements.has(element));

                            const staleCleanup = cleanupStalePreservedWidgetEntries(
                                enumeration,
                                preservedWidgetElements,
                            );
                            if ("reason" in staleCleanup) {
                                preservationFailure = staleCleanup.reason;
                            } else {
                                for (const element of healthyElements) {
                                    const stored = storePreservedWidgetElement(
                                        element.id,
                                        element,
                                        scope,
                                    );
                                    if ("reason" in stored) {
                                        preservationFailure = stored.reason;
                                        break;
                                    }
                                }
                            }

                            if (preservationFailure) {
                                const rolledBack = restoreHomepageWidgetDomSnapshot(
                                    transactionSnapshot,
                                    scope,
                                );
                                if ("reason" in rolledBack) {
                                    preservationFailure = `${preservationFailure}；容器销毁交接回滚失败：${rolledBack.reason}`;
                                }
                            } else {
                                preservationSucceeded = true;
                            }
                        }
                    }
                } catch (error) {
                    preservationFailure = error instanceof Error ? error.message : String(error);
                } finally {
                    // Svelte action destroy 无法取消 node 拆除：未成功交接的实例必须在容器注销前显式销毁。
                    const elementsToDestroy = shouldPreserve && preservationSucceeded
                        ? widgetElements.filter((element) => !healthyElements.has(element))
                        : widgetElements;
                    for (const element of new Set(elementsToDestroy)) {
                        const preserved = preservedWidgetElements.get(element.id);
                        if (preserved === element) {
                            preservedWidgetElements.delete(element.id);
                        }
                        const instance = (element as any).__widgetBlockInstance;
                        try {
                            instance?.destroy?.();
                        } catch (error) {
                            console.warn(`[Homepage] 销毁已注销容器中的组件 ${element.id} 失败`, error);
                        }
                    }

                    const registeredContainer = componentSectionContainers.get(sectionId);
                    const ownsRegistration = registeredContainer === node;
                    if (ownsRegistration) {
                        componentSectionContainers.delete(sectionId);
                    }
                    cleanupContainerInfrastructure(sectionId, node);

                    // 若同一 section 已登记了更新的 node，旧 action 不覆盖新容器正在建立的 runtime 状态。
                    if (ownsRegistration || !registeredContainer) {
                        if (shouldPreserve && !preservationSucceeded) {
                            markSectionRuntimeState(
                                sectionId,
                                "failed",
                                preservationFailure || "容器销毁时健康组件未能安全交接",
                            );
                        } else {
                            clearSectionRuntimeState(sectionId);
                        }
                    }
                }
            },
        };
    }

    function canEditHomepageSection(sectionId: string, container: HTMLElement): boolean {
        const runtime = sectionRuntimeStates.get(sectionId);
        return !homepageComponentDestroyed && !plugin.isMobile && plugin.readOnly !== true
            && homepageInitialLoadState === "ready" && !themeTransitionOverlayActive
            && sectionId === (getCurrentComponentSectionId() ?? ROOT_COMPONENT_SECTION_ID)
            && sectionInfrastructureContainers.get(sectionId) === container
            && container.isConnected && !container.closest('[inert], [aria-hidden="true"]')
            && canSaveLayoutFromRestoreState(container.dataset.layoutRestoreState)
            && !!runtime?.structuralComplete && runtime.layoutRevision > 0
            && (runtime.status === "ready" || runtime.status === "degraded");
    }

    function handleLayoutEditEscape(event: KeyboardEvent): void {
        if (event.key !== "Escape" || event.defaultPrevented || !isHomepageRuntimeVisibleAndMountable()) return;
        const active = document.activeElement;
        if (active !== document.body && !homepageRootElement?.contains(active)) return;
        const transientLayers = document.querySelectorAll<HTMLElement>(".b3-menu:not(.fn__none), .b3-dialog--open, dialog[open], [popover]:popover-open");
        if (Array.from(transientLayers).some((layer) => layer.getClientRects().length > 0 && getComputedStyle(layer).visibility !== "hidden")) return;
        event.preventDefault();
        event.stopPropagation();
        finishHomepageLayoutEdit();
    }

    function finishHomepageLayoutEdit(restoreFocus = true): void {
        const edit = homepageLayoutEdit;
        if (!edit) return;
        homepageLayoutEdit = null;
        window.removeEventListener("keydown", handleLayoutEditEscape, true);
        edit.dispose();
        if (restoreFocus && edit.container.isConnected) {
            const focusTarget = edit.container.contains(edit.focusOrigin) ? edit.focusOrigin : edit.container;
            focusTarget?.focus({ preventScroll: true });
        }
        resumeHomepageUpdatesAfterLayoutDrag();
    }

    function toggleHomepageLayoutEdit(sectionId: string, container: HTMLElement): void {
        if (homepageLayoutEdit?.container === container) {
            finishHomepageLayoutEdit();
            return;
        }
        if (!canEditHomepageSection(sectionId, container)) return;
        finishHomepageLayoutEdit(false);
        const focusOrigin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const dispose = startHomepageLayoutEdit(container, {
            t,
            canReorder: () => !homepageLayoutSaving && !pendingExternalStorageRefresh && !externalStorageRefreshRunning
                && canEditHomepageSection(sectionId, container),
            onDragChange(dragging) {
                homepageLayoutDragging = dragging;
                if (!dragging) queueMicrotask(resumeHomepageUpdatesAfterLayoutDrag);
            },
            onAppearanceChange: () => finishHomepageLayoutEdit(false),
            saveOrder: (previousOrder) => saveHomepageLayoutEditOrder(sectionId, container, previousOrder),
        });
        homepageLayoutEdit = { container, sectionId, dispose, focusOrigin };
        window.addEventListener("keydown", handleLayoutEditEscape, true);
        void tick().then(() => {
            if (homepageLayoutEdit?.container === container) layoutEditDoneButton?.focus({ preventScroll: true });
        });
    }

    function resumeHomepageUpdatesAfterLayoutDrag(): void {
        if (homepageLayoutDragging || homepageLayoutSaving || homepageComponentDestroyed) return;
        if (pendingThemeResolution) {
            const nextResolution = pendingThemeResolution;
            pendingThemeResolution = null;
            void requestThemeResolutionActivation(nextResolution);
        }
        if (pendingExternalStorageRefresh) requestExternalStorageRefresh();
    }

    function saveHomepageLayoutEditOrder(sectionId: string, container: HTMLElement, previousOrder: readonly HTMLElement[]): void {
        homepageLayoutSaving = true;
        void enqueueSectionUiOperation(async () => {
            let saved = false;
            try {
                saved = await saveSectionLayoutAfterDrag(sectionId, container);
            } catch (error) {
                if (!homepageComponentDestroyed) {
                    showMessage(t("shell.couldNotSaveTheHomepageLayoutThe"), 5000, "error");
                    console.warn("[Homepage] 布局保存失败", error);
                }
            } finally {
                if (!saved && container.isConnected) restoreHomepageLayoutOrder(container, previousOrder);
                homepageLayoutSaving = false;
                resumeHomepageUpdatesAfterLayoutDrag();
            }
        });
    }

    async function saveSectionLayoutAfterDrag(sectionId: string, container: HTMLElement): Promise<boolean> {
        await activeSectionPersistenceTask.catch(() => undefined);
        if (homepageComponentDestroyed || !container.isConnected || pendingExternalStorageRefresh) return false;
        if (sectionInfrastructureContainers.get(sectionId) !== container) return false;

        const runtimeState = sectionRuntimeStates.get(sectionId);
        if (
            !runtimeState
            || !["ready", "degraded"].includes(runtimeState.status)
            || !runtimeState.structuralComplete
        ) {
            return false;
        }
        // 拖动保存必须绑定该 section/root 当前已渲染的 layout revision。
        const uiBaseRevision = runtimeState.layoutRevision;
        if (uiBaseRevision <= 0) return false;

        const result = await saveLayoutWithResult(plugin, container, {
            sectionsEnabled: sectionId !== ROOT_COMPONENT_SECTION_ID,
            sectionId: sectionId === ROOT_COMPONENT_SECTION_ID ? null : sectionId,
            expectedLayoutRevision: uiBaseRevision,
        });
        if (result.success) {
            // 连续拖动：更新该 section 的 runtime layoutRevision 为刚提交的 revision。
            const current = sectionRuntimeStates.get(sectionId);
            if (current && current.layoutRevision === uiBaseRevision) {
                setSectionRuntimeState(sectionId, { ...current, layoutRevision: result.layoutRevision });
            }
            return true;
        } else if (result.code === "revision_conflict") {
            // 用户与 Agent/其他窗口同时编辑：不覆盖，提示并刷新最新 storage。
            showMessage(t("shell.theHomepageChangedDuringTheDragReloading"), 5000, "info");
            updateHomepageVersion += 1;
            externalStorageRefreshGeneration += 1;
            pendingExternalStorageRefresh = true;
        } else if (result.code === "rejected") {
            showMessage(t("shell.theHomepageLayoutWasRejected", { reason: result.reason }), 5000, "error");
        }
        return false;
    }

    function setupContainerInfrastructure(container: HTMLElement, sectionId: string): void {
        cleanupContainerInfrastructure(sectionId);
        sectionInfrastructureContainers.set(sectionId, container);

        let resizeRafId = 0;
        let observedWidth: number | undefined;
        const resizeObserver = new ResizeObserver(([entry]) => {
            const width = entry.contentRect.width;
            if (observedWidth === width) return;
            observedWidth = width;
            if (resizeRafId) return;
            resizeRafId = requestAnimationFrame(() => {
                resizeRafId = 0;
                // 容器销毁后不再回调；确保仍然属于当前实例。
                if (!container.isConnected) return;
                if (sectionInfrastructureContainers.get(sectionId) !== container) return;
                const layoutNumber = sectionWidgetLayoutNumbers.get(sectionId) ?? widgetLayoutNumber;
                const gap = sectionWidgetGaps.get(sectionId) ?? widgetGap;
                updateCustomGridMetricsForContainer(container, layoutNumber, gap);
            });
        });
        resizeObserver.observe(container);
        sectionResizeObservers.set(sectionId, resizeObserver);
    }

    function cleanupContainerInfrastructure(sectionId: string, expectedContainer?: HTMLElement): void {
        if (
            expectedContainer
            && sectionInfrastructureContainers.get(sectionId) !== expectedContainer
        ) {
            return;
        }
        if (homepageLayoutEdit && sectionInfrastructureContainers.get(sectionId) === homepageLayoutEdit.container) {
            finishHomepageLayoutEdit(false);
        }
        const existingObserver = sectionResizeObservers.get(sectionId);
        if (existingObserver) {
            try {
                existingObserver.disconnect();
            } catch (error) {
                console.warn(`[Homepage] 断开分栏 ${sectionId || "root"} ResizeObserver 失败`, error);
            } finally {
                sectionResizeObservers.delete(sectionId);
            }
        }
        sectionInfrastructureContainers.delete(sectionId);
    }

    interface SectionRestoreOptions {
        force?: boolean;
        fixedContext?: ReturnType<typeof getCurrentDeviceViewContext>;
        readScope?: HomepageReadScope;
        expectedLayoutRevision?: number;
        expectedWidgetIds?: readonly string[];
        expectedDeclaredWidgetIds?: readonly string[];
        sectionContentSignature?: string;
        effectiveColumns?: number;
        effectiveGap?: number;
        identityResolved?: boolean;
        /** 已确认的合法空布局（仅 Agent explicit-storage-refresh 严格条件下传 true）。默认 false。 */
        confirmedEmptyLayout?: boolean;
    }

    async function resolveSectionRestoreOptions(
        sectionId: string,
        options: SectionRestoreOptions,
    ): Promise<SectionRestoreOptions> {
        if (sectionId === ROOT_COMPONENT_SECTION_ID || options.identityResolved === true) {
            return options;
        }
        const fixedContext = options.fixedContext
            ?? getCurrentDeviceViewContext(plugin, "desktop-homepage");
        const [snapshot, manifest] = await Promise.all([
            loadLayoutSnapshotForContext(fixedContext, { assumeReady: true, readScope: options.readScope }),
            readDeviceViewManifest(fixedContext, options.readScope),
        ]);
        if (
            options.expectedLayoutRevision !== undefined
            && options.expectedLayoutRevision !== snapshot.revision
        ) {
            throw new Error("分栏布局 revision 在身份计算前发生变化");
        }
        if (!manifest) throw new Error("当前设备视图 manifest 缺失");
        const settings = resolveEffectiveWidgetLayoutSettings(
            snapshot.layout,
            fixedContext.scopeId,
            { sectionsEnabled: true, sectionId },
        );
        const identity = computeSectionIdentity(
            sectionId,
            snapshot.layout,
            fixedContext,
            new Set(manifest.migration?.unresolvedLegacyWidgetIds ?? []),
            componentSections.map((section) => section.id),
            settings.widgetLayoutNumber,
            settings.widgetGap,
        );
        return {
            ...options,
            fixedContext,
            expectedLayoutRevision: snapshot.revision,
            expectedWidgetIds: identity.renderableWidgetIds,
            expectedDeclaredWidgetIds: identity.declaredWidgetIds,
            sectionContentSignature: identity.sectionContentSignature,
            effectiveColumns: identity.effectiveColumns,
            effectiveGap: identity.effectiveGap,
            identityResolved: true,
        };
    }

    async function ensureComponentSectionRestored(
        sectionId: string | undefined,
        options: SectionRestoreOptions = {},
    ): Promise<RestoreLayoutResult> {
        const effectiveSectionId = sectionId ?? ROOT_COMPONENT_SECTION_ID;
        let resolvedOptions: SectionRestoreOptions;
        try {
            resolvedOptions = await resolveSectionRestoreOptions(effectiveSectionId, options);
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            markSectionRuntimeState(effectiveSectionId, "failed", reason);
            return {
                status: "fatal",
                layoutRevision: options.expectedLayoutRevision ?? 0,
                expectedIds: [],
                failedWidgetIds: [],
                unresolvedWidgetIds: [],
                structuralComplete: false,
                reason,
            };
        }
        const cachedState = sectionRuntimeStates.get(effectiveSectionId);
        const cachedContainer = getComponentSectionContainer(effectiveSectionId);
        const cachedReuse = cachedState && cachedContainer
            ? canReuseSectionRuntime(
                effectiveSectionId,
                resolvedOptions.expectedWidgetIds ?? cachedState.expectedIds,
                resolvedOptions.sectionContentSignature ?? cachedState.sectionContentSignature,
                cachedContainer,
                resolvedOptions.fixedContext ?? getCurrentDeviceViewContext(plugin, "desktop-homepage"),
            )
            : SectionReuse.No;
        if (resolvedOptions.force !== true && cachedState && cachedReuse === SectionReuse.PureReuse) {
            // PureReuse 确认当前 DOM 与最新 layout 对该 section 的内容一致。
            // 其他分栏的一次保存可能只提高全局 layout revision 而不改变本分栏内容，
            // 因此必须把 runtime revision 提升到 resolve 得到的最新 revision，避免后续保存假冲突。
            // 仅当 resolvedOptions 携带了最新 revision（非 root 分栏由 resolveSectionRestoreOptions 重读得到）时才升级；
            // 未携带时（root 无参数 PureReuse）不升级，避免基于缓存校验误把真正 stale DOM 当成最新。
            const latestRevision = resolvedOptions.expectedLayoutRevision ?? cachedState.layoutRevision;
            if (
                latestRevision !== cachedState.layoutRevision
                && (cachedState.status === "ready" || cachedState.status === "degraded")
                && cachedState.structuralComplete
            ) {
                setSectionRuntimeState(effectiveSectionId, { ...cachedState, layoutRevision: latestRevision });
            }
            return {
                status: cachedState.status === "ready" ? "complete" : "degraded",
                layoutRevision: latestRevision,
                expectedIds: [...cachedState.expectedIds],
                failedWidgetIds: [...cachedState.failedWidgetIds],
                unresolvedWidgetIds: [...cachedState.unresolvedWidgetIds],
                structuralComplete: cachedState.structuralComplete,
                ...(cachedState.reason ? { reason: cachedState.reason } : {}),
            };
        }
        const inFlight = componentSectionRestoreInFlight.get(effectiveSectionId);
        if (inFlight) {
            return await inFlight;
        }

        const restorePromise = restoreComponentSectionWithRetry(effectiveSectionId, resolvedOptions);
        componentSectionRestoreInFlight.set(effectiveSectionId, restorePromise);
        try {
            return await restorePromise;
        } finally {
            if (componentSectionRestoreInFlight.get(effectiveSectionId) === restorePromise) {
                componentSectionRestoreInFlight.delete(effectiveSectionId);
            }
        }
    }

    async function restoreComponentSectionWithRetry(
        sectionId: string,
        options: SectionRestoreOptions = {},
    ): Promise<RestoreLayoutResult> {
        let resolvedOptions: SectionRestoreOptions;
        try {
            resolvedOptions = await resolveSectionRestoreOptions(sectionId, options);
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            markSectionRuntimeState(sectionId, "failed", reason);
            return {
                status: "fatal",
                layoutRevision: options.expectedLayoutRevision ?? 0,
                expectedIds: [],
                failedWidgetIds: [],
                unresolvedWidgetIds: [],
                structuralComplete: false,
                reason,
            };
        }
        options = resolvedOptions;
        const container = getComponentSectionContainer(sectionId);
        if (!container) {
            return {
                status: "fatal",
                layoutRevision: 0,
                expectedIds: [],
                failedWidgetIds: [],
                unresolvedWidgetIds: [],
                structuralComplete: false,
                reason: "分栏容器不存在",
            };
        }
        // 分区导航模式下，只 restore 当前 visible 分栏或正在切换的目标分栏；普通组件区（sectionId 为空字符串）始终需要恢复。
        if (effectiveComponentSectionsEnabled && sectionId && sectionId !== activeComponentSectionId && sectionId !== requestedComponentSectionId) {
            return {
                status: "fatal",
                layoutRevision: sectionRuntimeStates.get(sectionId)?.layoutRevision ?? 0,
                expectedIds: sectionRuntimeStates.get(sectionId)?.expectedIds ?? [],
                failedWidgetIds: sectionRuntimeStates.get(sectionId)?.failedWidgetIds ?? [],
                unresolvedWidgetIds: sectionRuntimeStates.get(sectionId)?.unresolvedWidgetIds ?? [],
                structuralComplete: false,
                reason: "目标分栏不是当前本地活动分栏",
            };
        }

        markSectionRuntimeState(sectionId, "loading");
        let result: RestoreLayoutResult;
        try {
            const isRootSection = sectionId === ROOT_COMPONENT_SECTION_ID;
            result = await restoreLayout(
                plugin,
                { value: container },
                container,
                {
                    sectionsEnabled: !isRootSection && effectiveComponentSectionsEnabled,
                    sectionId: isRootSection ? null : sectionId,
                    preservedWidgetElements,
                    componentSectionContainers,
                    readOnly: true,
                    ...(options.fixedContext ? { deviceViewContext: options.fixedContext } : {}),
                    readScope: options.readScope,
                    expectedLayoutRevision: options.expectedLayoutRevision,
                    expectedWidgetIds: options.expectedDeclaredWidgetIds ?? options.expectedWidgetIds,
                    confirmedEmptyLayout: options.confirmedEmptyLayout,
                },
            );
        } catch (error) {
            result = {
                status: "fatal",
                layoutRevision: options.expectedLayoutRevision ?? 0,
                expectedIds: [...(options.expectedWidgetIds ?? [])],
                failedWidgetIds: [],
                unresolvedWidgetIds: [],
                structuralComplete: false,
                reason: error instanceof Error ? error.message : String(error),
            };
        }
        if (result.status !== "fatal") {
            container.dataset.layoutRestoreState = result.status === "complete" ? "ready" : result.status;
        }
        setSectionRuntimeState(sectionId, {
            layoutRevision: result.layoutRevision,
            sectionContentSignature: options.sectionContentSignature ?? "",
            declaredWidgetIds: [...(options.expectedDeclaredWidgetIds ?? [
                ...result.expectedIds,
                ...result.unresolvedWidgetIds,
            ])],
            expectedIds: result.expectedIds,
            failedWidgetIds: result.failedWidgetIds,
            unresolvedWidgetIds: result.unresolvedWidgetIds,
            effectiveColumns: options.effectiveColumns,
            effectiveGap: options.effectiveGap,
            structuralComplete: result.structuralComplete,
            status: result.status === "complete"
                ? "ready"
                : result.status === "degraded"
                    ? "degraded"
                    : "failed",
            ...(result.reason ? { reason: result.reason } : {}),
        });
        return result;
    }

    function getCompleteRestoreExpectedIds(container: HTMLElement): string[] | null {
        if (!container.isConnected) return null;
        const registration = Array.from(componentSectionContainers.entries())
            .find(([, registeredContainer]) => registeredContainer === container);
        if (!registration) return null;
        const state = sectionRuntimeStates.get(registration[0]);
        if (
            !state
            || !["ready", "degraded"].includes(state.status)
            || !state.structuralComplete
            || state.failedWidgetIds.length > 0
            || (registration[0] !== ROOT_COMPONENT_SECTION_ID && !state.sectionContentSignature)
            || (state.status === "degraded" && state.unresolvedWidgetIds.length === 0)
            || (state.status === "ready" && state.unresolvedWidgetIds.length > 0)
        ) return null;
        const unresolvedSet = new Set(state.unresolvedWidgetIds);
        if (!haveSameOrderedIds(
            state.declaredWidgetIds.filter((id) => !unresolvedSet.has(id)),
            state.expectedIds,
        )) return null;
        const expectedIds = state.expectedIds;
        const actualElements = Array.from(container.children)
            .filter((child): child is HTMLElement => child instanceof HTMLElement && child.classList.contains("widget-block"));
        if (actualElements.length !== expectedIds.length) return null;
        if (!expectedIds.every((id, index) => actualElements[index]?.id === id)) return null;
        if (!actualElements.every((element) => (element as any).__widgetBlockInstance?.hasMountedContent?.())) return null;
        return expectedIds;
    }

    function getStructuralRestoreExpectedIds(container: HTMLElement): string[] | null {
        if (!container.isConnected) return null;
        if (!["ready", "degraded"].includes(container.dataset.layoutRestoreState || "")) return null;
        let expectedIds: string[];
        try {
            const parsed = JSON.parse(container.dataset.layoutExpectedWidgetIds || "");
            if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === "string" && id)) return null;
            expectedIds = parsed;
        } catch {
            return null;
        }
        return haveSameOrderedIds(getContainerWidgetIds(container), expectedIds) ? expectedIds : null;
    }

    function captureCompleteContainerSnapshot(
        container: HTMLElement | null,
    ): {
        expectedIds: string[];
        elements: HTMLElement[];
        preservedEntries: Array<[string, HTMLElement]>;
        domSnapshot: HomepageWidgetDomSnapshot;
        runtimeState: SectionRuntimeState;
    } | null {
        if (!container) return null;
        const enumeration = enumerateHomepageWidgetElements(getCurrentHomepageDomScope(container));
        if (enumeration.ownershipErrors.length > 0) return null;
        if (Array.from(enumeration.elementsById.values()).some((elements) => elements.length > 1)) return null;
        const staleCleanup = cleanupStalePreservedWidgetEntries(enumeration, preservedWidgetElements);
        if ("reason" in staleCleanup) return null;
        const expectedIds = getCompleteRestoreExpectedIds(container);
        if (expectedIds === null) return null;
        const elements = Array.from(container.children)
            .filter((child): child is HTMLElement => (
                child instanceof HTMLElement && child.classList.contains("widget-block")
            ));
        if (elements.length !== expectedIds.length) return null;
        if (!expectedIds.every((id, index) => elements[index]?.id === id)) return null;
        if (!elements.every((element) => (element as any).__widgetBlockInstance?.hasMountedContent?.())) return null;
        const sectionId = Array.from(componentSectionContainers.entries())
            .find(([, registeredContainer]) => registeredContainer === container)?.[0];
        const runtimeState = sectionId === undefined ? undefined : sectionRuntimeStates.get(sectionId);
        if (!runtimeState) return null;
        return {
            expectedIds: [...expectedIds],
            elements: [...elements],
            preservedEntries: Array.from(preservedWidgetElements.entries()),
            domSnapshot: captureHomepageWidgetDomSnapshot(getCurrentHomepageDomScope(container)),
            runtimeState: {
                ...runtimeState,
                declaredWidgetIds: [...runtimeState.declaredWidgetIds],
                expectedIds: [...runtimeState.expectedIds],
                failedWidgetIds: [...runtimeState.failedWidgetIds],
                unresolvedWidgetIds: [...runtimeState.unresolvedWidgetIds],
            },
        };
    }

    async function waitForRegisteredConnectedContainer(
        sectionId: string,
    ): Promise<HTMLElement | null> {
        const delays = [0, 0, 50];
        for (const delayMs of delays) {
            await tick();
            if (delayMs > 0) {
                await new Promise<void>((resolve) => window.setTimeout(resolve, delayMs));
            }
            const container = getComponentSectionContainer(sectionId);
            if (container?.isConnected && componentSectionContainers.get(sectionId) === container) {
                return container;
            }
        }
        return null;
    }

    async function applyComponentSectionLayoutInvalidated(
        event: CustomEvent<{ refreshRoot?: boolean; sectionIds?: string[]; forceCurrent?: boolean }>,
    ): Promise<void> {
        const detail = event.detail || {};
        const refreshRoot = detail.refreshRoot === true;
        const normalizedSectionIds = Array.isArray(detail.sectionIds)
            ? [...new Set(detail.sectionIds.map(normalizeRuntimeSectionId).filter((id) => id))]
            : [];

        // 清理受影响作用域的恢复标记；空 sectionId 不能混入 sectionIds。
        if (refreshRoot) {
            markSectionRuntimeState(ROOT_COMPONENT_SECTION_ID, "stale");
        }
        for (const sectionId of normalizedSectionIds) {
            markSectionRuntimeState(sectionId, "stale");
        }

        const shouldRestoreRoot = showRootComponentSection && (refreshRoot || !effectiveComponentSectionsEnabled);
        const shouldRestoreActiveSection =
            effectiveComponentSectionsEnabled &&
            (detail.forceCurrent === true || normalizedSectionIds.includes(activeComponentSectionId));

        if (!shouldRestoreRoot && !shouldRestoreActiveSection) {
            return;
        }

        await tick();
        if (homepageComponentDestroyed) return;

        if (shouldRestoreRoot) {
            activateComponentSectionContainer(ROOT_COMPONENT_SECTION_ID);
            await ensureComponentSectionRestored(ROOT_COMPONENT_SECTION_ID, { force: true });
            if (homepageComponentDestroyed) return;
        }

        if (shouldRestoreActiveSection) {
            activateComponentSectionContainer(activeComponentSectionId);
            await ensureComponentSectionRestored(activeComponentSectionId, { force: true });
            if (homepageComponentDestroyed) return;
        }

        await tick();
        updateCustomGridMetrics();
    }

    function handleComponentSectionLayoutInvalidated(
        event: CustomEvent<{ refreshRoot?: boolean; sectionIds?: string[]; forceCurrent?: boolean }>,
    ): void {
        void enqueueSectionUiOperation(() => applyComponentSectionLayoutInvalidated(event));
    }

    // 异步请求版本戳，用于丢弃过期结果
    let updateHomepageVersion = 0;
    let updateStatsVersion = 0;

    // ── 外部主页存储（Homepage Agent）刷新调度器 ──
    // Homepage Agent 直接写持久化 device-view/layout/widget storage，本调度器负责在
    // Homepage 实例可见时执行最新一次的 explicit-storage-refresh。
    // - pendingExternalStorageRefresh：存在待处理的外部存储变化；
    // - externalStorageRefreshRunning：正在执行外部刷新；
    // - externalStorageRefreshGeneration：每次收到新事件 +1，实现 latest-wins，
    //   使被更新的请求在下一安全检查点直接退出（不当作 error）；
    // - 多个连续写 action 合并：running 时不启动第二个，当前结束后只基于最新 storage 再刷新一次。
    let homepageRootElement: HTMLElement | undefined = $state(undefined);
    let pendingExternalStorageRefresh = false;
    let externalStorageRefreshRunning = false;
    let externalStorageRefreshGeneration = 0;
    let homepageVisibilityObserver: ResizeObserver | null = null;

    let homepageComponentDestroyed = false;
    const homepageOperationGuide = createHomepageOperationGuide(plugin, () =>
        !plugin?.isMobile
        && !homepageComponentDestroyed
        && homepageConfigLoaded
        && initialWidgetGridReady
        && homepageInitialLoadState === "ready"
        && !themeTransitionOverlayActive
        && document.visibilityState !== "hidden"
        && isHomepageRuntimeVisibleAndMountable(),
    );
    function tryOpenHomepageOperationGuide(): void {
        homepageOperationGuide.request();
    }
    let cancelDeferredHomepageEffects: (() => void) | null = null;

    function updateInitialLoadProgress(progress: number, detail: string): void {
        homepageInitialLoadProgress = Math.max(homepageInitialLoadProgress, Math.min(100, progress));
        homepageInitialLoadDetail = detail;
    }

    // 实时获取高级功能启用状态
    function getAdvancedEnabled(): boolean {
        return Boolean(plugin?.ADVANCED);
    }

    function getSafeActiveComponentSectionId(sectionId: string | null | undefined, sections = componentSections): string | undefined {
        const normalizedSections = normalizeComponentSections(sections);
        if (sectionId && normalizedSections.some((section) => section.id === sectionId)) {
            return sectionId;
        }
        return normalizedSections[0]?.id;
    }

    interface WidgetAddTargetContext {
        containerEl: HTMLElement | null;
        sectionsEnabled: boolean;
        sectionId: string | null;
        targetKind: "root" | "active-section";
    }

    /**
     * 获取“添加组件”的目标作用域。
     * 分栏真实生效且活动分栏有效时，目标为活动分栏；不得自动回退到普通组件区。
     */
    function getWidgetAddTargetContext(): WidgetAddTargetContext {
        if (
            effectiveComponentSectionsEnabled &&
            activeComponentSectionId &&
            componentSections.some((section) => section.id === activeComponentSectionId)
        ) {
            return {
                containerEl: getComponentSectionContainer(activeComponentSectionId),
                sectionsEnabled: true,
                sectionId: activeComponentSectionId,
                targetKind: "active-section",
            };
        }
        return {
            containerEl: getComponentSectionContainer(ROOT_COMPONENT_SECTION_ID),
            sectionsEnabled: false,
            sectionId: null,
            targetKind: "root",
        };
    }

    /**
     * 确认添加组件的目标容器已就绪；未就绪时先恢复对应作用域。
     * 失败返回 null，调用方应停止添加并提示用户。
     */
    async function ensureWidgetAddTargetReady(): Promise<WidgetAddTargetContext | null> {
        const context = getWidgetAddTargetContext();
        const targetSectionId = context.sectionId ?? ROOT_COMPONENT_SECTION_ID;
        const container = context.containerEl;
        if (!container || !container.isConnected) {
            if (context.targetKind === "active-section") {
                showMessage(t("shell.theTargetSectionIsStillLoadingTry"), 3000, "info");
            } else {
                showMessage(t("shell.theWidgetAreaIsStillLoadingTry"), 3000, "info");
            }
            return null;
        }
        if (
            !["ready", "degraded"].includes(sectionRuntimeStates.get(targetSectionId)?.status || "")
        ) {
            const restored = await ensureComponentSectionRestored(targetSectionId, { force: true });
            if (restored.status === "fatal") {
                showMessage(t("shell.couldNotRestoreTheWidgetAreaThe"), 3000, "info");
                return null;
            }
        }
        return context;
    }

    async function handleFirstContentCommitted(widgetId: string, options: HomepageLayoutRuntimeOptions): Promise<boolean> {
        const sectionId = options.sectionId ?? ROOT_COMPONENT_SECTION_ID;
        const container = getComponentSectionContainer(sectionId);
        if (!container) return false;

        const runtimeState = sectionRuntimeStates.get(sectionId);
        const runtimeBaseRevision = runtimeState?.layoutRevision ?? 0;
        if (runtimeBaseRevision <= 0) return false;

        const deviceViewContext = options.deviceViewContext
            ?? getCurrentDeviceViewContext(plugin, "desktop-homepage");
        const latest = await loadLayoutSnapshotForContext(deviceViewContext, { assumeReady: true });
        let expectedLayoutRevision = runtimeBaseRevision;
        if (latest.revision !== runtimeBaseRevision) {
            const profile = latest.layout.profiles?.[deviceViewContext.scopeId];
            const globalOrder = normalizeLayoutItems(profile?.order || latest.layout.order);
            const sectionWidgetIds = options.sectionsEnabled && sectionId
                ? new Set(profile?.sections?.[sectionId]?.widgetIds || [])
                : null;
            const persistedItems = globalOrder
                .filter((item) => !sectionWidgetIds || sectionWidgetIds.has(item.id))
                .map((item, index) => ({ ...item, index }));
            const currentItems = Array.from(container.children)
                .filter((child): child is HTMLElement => (
                    child instanceof HTMLElement
                    && child.classList.contains("widget-block")
                    && child.id !== widgetId
                    && child.dataset.widgetDraft !== "true"
                ))
                .map((element, index) => ({
                    id: element.id,
                    style: element.getAttribute("style"),
                    index,
                }));
            if (!hasSameJsonSemantic(persistedItems, currentItems)) return false;
            expectedLayoutRevision = latest.revision;
        }

        const result = await saveLayoutWithResult(plugin, container, {
            ...options,
            deviceViewContext,
            committedWidgetIds: [widgetId],
            expectedLayoutRevision,
        });
        if (!result.success) return false;

        const current = sectionRuntimeStates.get(sectionId);
        if (current && current.layoutRevision === runtimeBaseRevision) {
            setSectionRuntimeState(sectionId, { ...current, layoutRevision: result.layoutRevision });
        }
        return true;
    }

    async function invokeHomepageButton(item: ButtonItem): Promise<void> {
        if (getButtonAction(item) !== "addWidget") {
            handleButtonClick(item, plugin, currentBlockForSettingsRef);
            return;
        }
        const context = await ensureWidgetAddTargetReady();
        if (!context) return;
        handleButtonClick(
            item,
            plugin,
            currentBlockForSettingsRef,
            saveLayout,
            {
                containerEl: context.containerEl,
                sectionsEnabled: context.sectionsEnabled,
                sectionId: context.sectionId,
                onFirstContentCommitted: handleFirstContentCommitted,
            },
        );
    }

    const HOMEPAGE_CONTEXT_BUTTONS = {
        addWidget: createBuiltinButton("addWidget"),
        settings: createBuiltinButton("settings"),
    };
    const HOMEPAGE_TEMPLATE_BUTTON = createBuiltinButton("templateCenter");
    const HOMEPAGE_CONTEXT_REGION_SETTINGS: Record<HomepageContextRegion, {
        selector: string;
        icon: string;
        label: string;
        subTab: HomepageSettingSubTab;
        focus: HomepageSettingFocusTarget;
    }> = {
        status: {
            selector: '[data-hp-context-region="status"], .hp-status',
            icon: "iconRefresh",
            label: t("shell.statusTextSettings"),
            subTab: "title",
            focus: "status",
        },
        actions: {
            selector: '[data-hp-context-region="actions"], .hp-actions',
            icon: "iconSettings",
            label: t("shell.quickButtonSettings"),
            subTab: "button",
            focus: "buttons",
        },
        title: {
            selector: '[data-hp-context-region="title"], .hp-identity',
            icon: "iconEdit",
            label: t("shell.titleSettings"),
            subTab: "title",
            focus: "title",
        },
        banner: {
            selector: '[data-hp-context-region="banner"], .hp-banner',
            icon: "iconTheme",
            label: t("shell.bannerSettings"),
            subTab: "banner",
            focus: "banner",
        },
        footer: {
            selector: '[data-hp-context-region="footer"], .hp-core-footer',
            icon: "iconTheme",
            label: t("shell.footerSettings"),
            subTab: "styles",
            focus: "footer",
        },
    };
    const HOMEPAGE_CONTEXT_REGION_ORDER: readonly HomepageContextRegion[] = [
        "status",
        "actions",
        "title",
        "banner",
        "footer",
    ];
    const HOMEPAGE_CONTEXT_HARD_EXCLUDED_SELECTOR = [
        ".widget-block",
        ".hp-initial-load-overlay",
        ".hp-theme-transition-overlay",
        ".hp-core-parking",
    ].join(",");
    const HOMEPAGE_CONTEXT_NATIVE_SELECTOR = [
        "button",
        "a",
        "input",
        "select",
        "textarea",
        "[contenteditable='true']",
        "[role='button']",
        "[role='menu']",
        "[role='tab']",
    ].join(",");

    function resolveHomepageContextRegion(target: Element): HomepageContextRegion | null {
        for (const region of HOMEPAGE_CONTEXT_REGION_ORDER) {
            if (target.closest(HOMEPAGE_CONTEXT_REGION_SETTINGS[region].selector)) return region;
        }
        return null;
    }

    function openHomepageSettingAt(region: HomepageContextRegion): void {
        const setting = HOMEPAGE_CONTEXT_REGION_SETTINGS[region];
        createOpenHomepageSetting(plugin, {
            initialMainTab: "homepage",
            initialSubTab: setting.subTab,
            initialFocus: setting.focus,
        })();
    }

    function handleHomepageContextMenu(event: MouseEvent): void {
        const target = event.target;
        if (!(target instanceof Element) || target.closest(HOMEPAGE_CONTEXT_HARD_EXCLUDED_SELECTOR)) {
            return;
        }

        const region = resolveHomepageContextRegion(target);
        if (!region && target.closest(HOMEPAGE_CONTEXT_NATIVE_SELECTOR)) return;

        event.preventDefault();
        event.stopPropagation();

        const menu = new Menu("homepage-blank-area-context-menu");
        if (region) {
            const setting = HOMEPAGE_CONTEXT_REGION_SETTINGS[region];
            menu.addItem({
                icon: setting.icon,
                label: setting.label,
                click: () => openHomepageSettingAt(region),
            });
            menu.addSeparator();
        }
        if (target.closest(".hp-widget-workspace")) {
            const container = target.closest(".custom-content") ?? getWidgetAddTargetContext().containerEl;
            if (container) {
                const layoutEditItem = getHomepageLayoutEditMenuItem(container);
                if (layoutEditItem) menu.addItem(layoutEditItem);
            }
        }
        menu.addItem({
            icon: "iconAdd",
            label: t("shell.button.addWidget"),
            click: () => void invokeHomepageButton(HOMEPAGE_CONTEXT_BUTTONS.addWidget),
        });
        menu.addItem({
            icon: "iconSettings",
            label: t("settings.home.title"),
            click: () => void invokeHomepageButton(HOMEPAGE_CONTEXT_BUTTONS.settings),
        });
        menu.open({ x: event.clientX, y: event.clientY, isLeft: false });
    }

    function initializeHomepageContextMenu(node: HTMLElement) {
        node.addEventListener("contextmenu", handleHomepageContextMenu, true);
        return {
            destroy() {
                node.removeEventListener("contextmenu", handleHomepageContextMenu, true);
            },
        };
    }

    function applyHomepageAppearancePreference(value: unknown, advancedEnabled = advanced): void {
        homepageAppearance = normalizeHomepageAppearanceConfig(value);
        const nextResolution = resolveHomepageTheme({
            preferredThemeId: homepageAppearance.preferredThemeId,
            surface: "desktop-homepage",
            registry: homepageThemeRegistry,
            entitlement: createHomepageEntitlementSnapshot(advancedEnabled),
        });
        console.debug("[HomepageTheme] resolved", {
            preferredThemeId: nextResolution.preferredThemeId,
            effectiveThemeId: nextResolution.effectiveThemeId,
            fallbackReason: nextResolution.fallbackReason,
        });
        if (homepageLayoutDragging || homepageLayoutSaving) {
            pendingThemeResolution = nextResolution;
            return;
        }
        void requestThemeResolutionActivation(nextResolution);
    }

    const THEME_REGION_VALIDATION_MAX_RETRIES = 8;

    function resolveThemeWidgetSectionId(element: HTMLElement): string | undefined {
        const attachedSectionId = element.closest<HTMLElement>("[data-component-section-id]")?.dataset.componentSectionId;
        if (attachedSectionId !== undefined) return attachedSectionId;
        for (const [sectionId, state] of sectionRuntimeStates) {
            if (state.declaredWidgetIds.includes(element.id) || state.expectedIds.includes(element.id)) {
                return sectionId;
            }
        }
        return undefined;
    }

    function collectThemeWidgetIdentityElements(): HTMLElement[] {
        const elements: HTMLElement[] = [];
        const seen = new Set<HTMLElement>();
        for (const element of homepageRootElement?.querySelectorAll<HTMLElement>(".widget-block") ?? []) {
            if (seen.has(element)) continue;
            seen.add(element);
            elements.push(element);
        }
        // 设置热刷新时 Widget 可能暂存在 preservedWidgetElements；它们仍是原 HTMLElement/实例。
        for (const element of preservedWidgetElements.values()) {
            if (seen.has(element)) continue;
            seen.add(element);
            elements.push(element);
        }
        return elements;
    }

    async function requestThemeResolutionActivation(nextResolution: ThemeResolution): Promise<void> {
        if (nextResolution.effectiveThemeId !== themeResolution.effectiveThemeId) finishHomepageLayoutEdit(false);
        if (
            nextResolution.effectiveThemeId === themeResolution.effectiveThemeId
            || !initialThemeRendererMounted
            || homepageInitialLoadState !== "ready"
        ) {
            activateThemeResolution(nextResolution);
            return;
        }

        if (homepageThemeTransitionTimer !== null) {
            window.clearTimeout(homepageThemeTransitionTimer);
            homepageThemeTransitionTimer = null;
        }
        homepageThemeTransition?.trace.finish("superseded");

        const requestId = ++homepageThemeTransitionSequence;
        const firstActivation = !warmedHomepageThemeIds.has(nextResolution.effectiveThemeId);
        const trace = createRuntimePerformanceTrace("homepage-theme-switch");
        trace.checkpoint("start");
        const transition = Object.freeze({
            requestId,
            themeId: nextResolution.effectiveThemeId,
            themeName: nextResolution.definition.name,
            firstActivation,
            startedAt: performance.now(),
            trace,
        });
        homepageThemeTransition = transition;
        dispatchHomepageThemeTransition({
            phase: "start",
            requestId,
            themeId: transition.themeId,
            themeName: transition.themeName,
            firstActivation,
        });

        if (firstActivation) {
            // 先让遮罩完成一次实际绘制，再挂载首次使用的主题，避免主线程工作挡住点击反馈。
            await tick();
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            trace.checkpoint("overlay-painted");
            if (
                homepageComponentDestroyed
                || homepageThemeTransition?.requestId !== requestId
            ) {
                trace.finish(homepageComponentDestroyed ? "destroyed" : "superseded");
                return;
            }
        }

        activateThemeResolution(nextResolution);
        trace.checkpoint("activated");
    }

    function finishHomepageThemeTransition(
        themeId: string,
        phase: "ready" | "error" = "ready",
    ): void {
        if (phase === "ready") warmedHomepageThemeIds.add(themeId);
        const transition = homepageThemeTransition;
        if (!transition || transition.themeId !== themeId) return;

        const elapsed = performance.now() - transition.startedAt;
        const remaining = transition.firstActivation
            ? Math.max(0, MIN_THEME_TRANSITION_OVERLAY_MS - elapsed)
            : 0;
        const complete = () => {
            if (homepageThemeTransition?.requestId !== transition.requestId) return;
            homepageThemeTransition = null;
            homepageThemeTransitionTimer = null;
            transition.trace.finish(phase);
            tryOpenHomepageOperationGuide();
            dispatchHomepageThemeTransition({
                phase,
                requestId: transition.requestId,
                themeId: transition.themeId,
                themeName: transition.themeName,
                firstActivation: transition.firstActivation,
            });
        };

        if (remaining > 0) {
            homepageThemeTransitionTimer = window.setTimeout(complete, remaining);
        } else {
            complete();
        }
    }

    function activateThemeResolution(nextResolution: ThemeResolution): void {
        if (
            homepageInitialLoadState === "ready"
            && nextResolution.effectiveThemeId !== themeResolution.effectiveThemeId
            && homepageRootElement
        ) {
            pendingThemeWidgetIdentitySnapshot = collectThemeWidgetIdentityElements().map((element) => ({
                id: element.id,
                element,
                instance: (element as HTMLElement & { __widgetBlockInstance?: unknown }).__widgetBlockInstance,
                sectionId: resolveThemeWidgetSectionId(element) ?? "",
                temporarilyPreserved: preservedWidgetElements.get(element.id) === element
                    && !homepageRootElement?.contains(element),
                layout: Object.freeze({
                    gridColumn: element.style.gridColumn,
                    gridRow: element.style.gridRow,
                    order: element.style.order,
                }),
            }));
        }
        themeResolution = nextResolution;
        scheduleThemeRegionValidation();
    }

    function scheduleThemeRegionValidation(attempt = 0): void {
        const expectedThemeId = themeResolution.effectiveThemeId;
        void tick()
            .then(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
            .then(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
            .then(() => {
            if (homepageComponentDestroyed || themeResolution.effectiveThemeId !== expectedThemeId) return;
            if (!persistentRegionManager?.hasRequiredAttachments()) {
                if (attempt < THEME_REGION_VALIDATION_MAX_RETRIES) {
                    window.setTimeout(() => scheduleThemeRegionValidation(attempt + 1), 32);
                    return;
                }
                console.error(`[HomepageTheme] 主题 ${expectedThemeId} 缺少必需的 workspace/footer region`);
                finishHomepageThemeTransition(expectedThemeId, "error");
                if (expectedThemeId !== CLASSIC_HOMEPAGE_THEME_ID) {
                    const classic = homepageThemeRegistry.get(CLASSIC_HOMEPAGE_THEME_ID);
                    if (classic) {
                        themeResolution = {
                            preferredThemeId: homepageAppearance.preferredThemeId,
                            effectiveThemeId: classic.id,
                            definition: classic,
                            fallbackReason: "invalid_definition",
                        };
                        scheduleThemeRegionValidation();
                    }
                }
                return;
            }
            updateCustomGridMetrics();
            // Presentation 只更新现有 Widget DOM 的只读语义上下文；不重建实例，也不写布局。
            syncHomepageWidgetPresentations(collectThemeWidgetIdentityElements());
            if (pendingThemeWidgetIdentitySnapshot) {
                const beforeSnapshot = pendingThemeWidgetIdentitySnapshot;
                const afterElements = collectThemeWidgetIdentityElements();
                if (beforeSnapshot.length > 0 && afterElements.length === 0 && attempt < THEME_REGION_VALIDATION_MAX_RETRIES) {
                    window.setTimeout(() => scheduleThemeRegionValidation(attempt + 1), 32);
                    return;
                }
                const temporarilyPreservedWidgetIds = new Set(
                    [...preservedWidgetElements.entries()]
                        .filter(([, element]) => !homepageRootElement?.contains(element))
                        .map(([id]) => id),
                );
                const afterById = new Map<string, HTMLElement[]>();
                for (const element of afterElements) {
                    const entries = afterById.get(element.id) ?? [];
                    entries.push(element);
                    afterById.set(element.id, entries);
                }
                const failures: Array<Record<string, unknown>> = [];
                if (beforeSnapshot.length !== afterElements.length) {
                    failures.push({
                        type: "count_changed",
                        before: beforeSnapshot.length,
                        after: afterElements.length,
                    });
                }
                const expectedIds = new Set(beforeSnapshot.map((entry) => entry.id));
                const beforeOrder = beforeSnapshot.map((entry) => entry.id);
                const afterOrder = afterElements.map((entry) => entry.id);
                const beforeHadPreservedWidgets = beforeSnapshot.some((entry) => entry.temporarilyPreserved);
                if (!beforeHadPreservedWidgets && temporarilyPreservedWidgetIds.size === 0 && beforeOrder.some((id, index) => afterOrder[index] !== id)) {
                    failures.push({ type: "dom_order_changed", before: beforeOrder, after: afterOrder });
                }
                for (const before of beforeSnapshot) {
                    const matches = afterById.get(before.id) ?? [];
                    if (matches.length === 0) {
                        failures.push({ type: "widget_missing", widgetId: before.id });
                        continue;
                    }
                    if (matches.length > 1) {
                        failures.push({ type: "duplicate_widget_id", widgetId: before.id, count: matches.length });
                        continue;
                    }
                    const element = matches[0];
                    if (element !== before.element) {
                        failures.push({ type: "element_identity_changed", widgetId: before.id });
                    }
                    if ((element as HTMLElement & { __widgetBlockInstance?: unknown }).__widgetBlockInstance !== before.instance) {
                        failures.push({ type: "instance_identity_changed", widgetId: before.id });
                    }
                    const sectionId = resolveThemeWidgetSectionId(element)
                        ?? (preservedWidgetElements.get(before.id) === element ? before.sectionId : "");
                    if (sectionId !== before.sectionId) {
                        failures.push({ type: "section_changed", widgetId: before.id, before: before.sectionId, after: sectionId });
                    }
                    const layout = {
                        gridColumn: element.style.gridColumn,
                        gridRow: element.style.gridRow,
                        order: element.style.order,
                    };
                    if (layout.gridColumn !== before.layout.gridColumn || layout.gridRow !== before.layout.gridRow || layout.order !== before.layout.order) {
                        failures.push({ type: "layout_semantics_changed", widgetId: before.id, before: before.layout, after: layout });
                    }
                }
                for (const [id, elements] of afterById) {
                    if (!expectedIds.has(id)) {
                        failures.push({ type: "unexpected_widget", widgetId: id, count: elements.length });
                    }
                }
                if (failures.length > 0) {
                    console.error("[HomepageTheme] Persistent Region 身份校验失败", {
                        themeId: expectedThemeId,
                        expectedWidgetCount: beforeSnapshot.length,
                        actualWidgetCount: afterElements.length,
                        failures,
                    });
                } else {
                    console.debug("[HomepageTheme] Persistent Region 身份与布局语义保持不变", {
                        themeId: expectedThemeId,
                        widgetCount: afterElements.length,
                        temporarilyPreservedWidgetCount: temporarilyPreservedWidgetIds.size,
                    });
                }
                pendingThemeWidgetIdentitySnapshot = null;
            }
            const reflowDetail = Object.freeze({ themeId: expectedThemeId, phase: "attached" });
            for (const widget of homepageRootElement?.querySelectorAll<HTMLElement>(".widget-block") ?? []) {
                widget.dispatchEvent(new CustomEvent("homepage-theme-reflow", { detail: reflowDetail }));
            }
            window.dispatchEvent(new CustomEvent("homepage-theme-reflow", { detail: reflowDetail }));
            window.dispatchEvent(new Event("resize"));
            requestAnimationFrame(() => updateCustomGridMetrics());
            finishHomepageThemeTransition(expectedThemeId);
        });
    }

    async function waitForPersistentRegionsMountable(timeoutMs = 2000): Promise<boolean> {
        const startedAt = performance.now();
        while (!homepageComponentDestroyed && performance.now() - startedAt < timeoutMs) {
            if (persistentRegionManager?.hasRequiredAttachments()) {
                const workspaceHost = persistentRegionManager.getHost("workspace");
                const footerHost = persistentRegionManager.getHost("footer");
                if (
                    workspaceHost.isConnected
                    && workspaceHost.clientWidth > 0
                    && footerHost.isConnected
                ) {
                    return true;
                }
            }
            await tick();
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        }
        return false;
    }

    function handleThemeRendererError(error: unknown): void {
        const failedThemeId = themeResolution.effectiveThemeId;
        console.error(`[HomepageTheme] 主题 ${failedThemeId} 渲染失败`, error);
        finishHomepageThemeTransition(failedThemeId, "error");
        showMessage(t("shell.theHomepageThemeFailedToRenderSwitched"), 4000, "error");
        const classic = homepageThemeRegistry.get(CLASSIC_HOMEPAGE_THEME_ID);
        if (!classic || themeResolution.effectiveThemeId === CLASSIC_HOMEPAGE_THEME_ID) return;
        themeResolution = {
            preferredThemeId: homepageAppearance.preferredThemeId,
            effectiveThemeId: classic.id,
            definition: classic,
            fallbackReason: "invalid_definition",
        };
        scheduleThemeRegionValidation();
    }

    // 恢复当前可见组件区：分栏模式下只恢复活动分栏，普通模式下只恢复普通组件区。
    async function restoreVisibleComponentSections(): Promise<void> {
        if (homepageComponentDestroyed) return;
        if (showRootComponentSection) {
            const rootContainer = activateComponentSectionContainer(ROOT_COMPONENT_SECTION_ID);
            if (rootContainer) {
                await ensureComponentSectionRestored(ROOT_COMPONENT_SECTION_ID);
            }
        }
        if (homepageComponentDestroyed) return;
        if (effectiveComponentSectionsEnabled && activeComponentSectionId) {
            const sectionContainer = activateComponentSectionContainer(activeComponentSectionId);
            if (sectionContainer) {
                await ensureComponentSectionRestored(activeComponentSectionId);
            }
        }
        if (homepageComponentDestroyed) return;
        updateCustomGridMetrics();
    }

    function waitForContainerMountable(container: HTMLElement, timeoutMs = 1000): Promise<boolean> {
        return new Promise((resolve) => {
            const isMountable = () => {
                const style = getComputedStyle(container);
                const isPreparingPanel = container.classList.contains("section-preparing");
                return (
                    container.isConnected
                    && container.clientWidth > 0
                    && style.display !== "none"
                    // 准备面板允许 visibility:hidden，仍可测量 clientWidth 进行结构对账。
                    && (style.visibility !== "hidden" || isPreparingPanel)
                    // 容器必须由当前 Homepage 实例注册。
                    && componentSectionContainers.get(
                        container.dataset.componentSectionId || "",
                    ) === container
                );
            };
            if (isMountable()) {
                resolve(true);
                return;
            }
            const observer = new ResizeObserver(() => {
                if (isMountable()) {
                    cleanup();
                    resolve(true);
                }
            });
            let rafId = 0;
            let timer = 0;
            const cleanup = () => {
                observer.disconnect();
                if (rafId) cancelAnimationFrame(rafId);
                if (timer) window.clearTimeout(timer);
            };
            observer.observe(container);
            rafId = requestAnimationFrame(() => {
                if (isMountable()) {
                    cleanup();
                    resolve(true);
                }
            });
            timer = window.setTimeout(() => {
                cleanup();
                resolve(isMountable());
            }, timeoutMs);
        });
    }

    let sectionUiQueue: Promise<void> = Promise.resolve();

    function enqueueSectionUiOperation<T>(operation: () => Promise<T>): Promise<T> {
        const result = sectionUiQueue.then(operation, operation);
        sectionUiQueue = result.then(() => undefined, () => undefined);
        return result;
    }

    function getValidatedSectionExpectedIds(
        layout: Awaited<ReturnType<typeof loadLayoutSnapshotForContext>>["layout"],
        context: ReturnType<typeof getCurrentDeviceViewContext>,
        sectionId: string,
        validSectionIds: string[],
    ): string[] {
        const profile = layout.profiles?.[context.scopeId];
        const sections = profile?.sections || {};
        if (!validSectionIds.includes(sectionId) || !sections[sectionId]) {
            throw new Error("目标分栏不存在于最新布局");
        }
        const globalOrder = normalizeLayoutItems(profile?.order || layout.order);
        assertSectionLayoutInvariants(globalOrder, sections, validSectionIds, { requireAllAssigned: true });
        const expectedIds = [...sections[sectionId].widgetIds];
        if (new Set(expectedIds).size !== expectedIds.length) {
            throw new Error("目标分栏包含重复组件 ID");
        }
        return expectedIds;
    }

    /** 分栏复用决策。 */
    const SectionReuse = {
        No: 0,
        PureReuse: 1,
        TargetedRetry: 2,
    } as const;
    type SectionReuse = typeof SectionReuse[keyof typeof SectionReuse];

    interface SectionIdentity {
        /** 分栏声明的全部成员 ID（含 unresolved）。 */
        declaredWidgetIds: string[];
        /** 当前分栏中属于 manifest unresolved 的 ID。 */
        unresolvedWidgetIds: string[];
        /** 可渲染的组件 ID（declared 减去 unresolved）。 */
        renderableWidgetIds: string[];
        /** 分栏内容签名：含 declared IDs、样式、有效 columns/gap、section 存在状态及 unresolved 集合。 */
        sectionContentSignature: string;
        effectiveColumns: number | undefined;
        effectiveGap: number | undefined;
    }

    /** 统一计算分栏运行身份：初始加载与点击切换必须共用此函数。 */
    function computeSectionIdentity(
        sectionId: string,
        layout: Awaited<ReturnType<typeof loadLayoutSnapshotForContext>>["layout"],
        context: ReturnType<typeof getCurrentDeviceViewContext>,
        unresolvedLegacyWidgetIds: ReadonlySet<string>,
        validSectionIds: string[],
        effectiveColumns: number | undefined,
        effectiveGap: number | undefined,
    ): SectionIdentity {
        const declaredWidgetIds = getValidatedSectionExpectedIds(layout, context, sectionId, validSectionIds);
        const unresolvedWidgetIds = declaredWidgetIds.filter((id) => unresolvedLegacyWidgetIds.has(id));
        const renderableWidgetIds = declaredWidgetIds.filter((id) => !unresolvedLegacyWidgetIds.has(id));
        const sectionContentSignature = computeSectionContentSignature(
            declaredWidgetIds,
            layout,
            context.scopeId,
            sectionId,
            effectiveColumns,
            effectiveGap,
            unresolvedWidgetIds,
        );
        return {
            declaredWidgetIds,
            unresolvedWidgetIds,
            renderableWidgetIds,
            sectionContentSignature,
            effectiveColumns,
            effectiveGap,
        };
    }

    function computeSectionContentSignature(
        expectedIds: readonly string[],
        layout: Awaited<ReturnType<typeof loadLayoutSnapshotForContext>>["layout"],
        deviceId: string,
        sectionId: string,
        colOrNumber: number | undefined,
        colOrGap: number | undefined,
        unresolvedIds?: readonly string[],
    ): string {
        const profile = layout.profiles?.[deviceId];
        const sectionData = profile?.sections?.[sectionId];
        if (!profile || !sectionData) {
            throw new Error(`分栏 ${sectionId} 缺少严格签名所需的 profile/section`);
        }
        const effectiveColumns = colOrNumber ?? sectionData.widgetLayoutNumber;
        const effectiveGap = colOrGap ?? sectionData.widgetGap;
        if (!Number.isFinite(effectiveColumns) || !Number.isFinite(effectiveGap)) {
            throw new Error(`分栏 ${sectionId} 缺少严格签名所需的 columns/gap`);
        }
        const globalOrder = normalizeLayoutItems(profile.order || layout.order);
        const itemById = new Map(globalOrder.map((item) => [item.id, item] as const));
        const unresolvedSet = new Set(unresolvedIds ?? []);
        const styles = expectedIds
            .filter((id) => !unresolvedSet.has(id))
            .map((id) => {
                const item = itemById.get(id);
                if (!item) throw new Error(`分栏 ${sectionId} 的可渲染组件 ${id} 缺少布局样式`);
                return { id, style: item.style };
            });
        return JSON.stringify({
            ids: [...expectedIds],
            styles,
            col: effectiveColumns,
            gap: effectiveGap,
            exists: true,
            unresolved: [...unresolvedSet].sort(),
        });
    }

    /**
     * 判断分栏是否可复用运行时，区分三种状态：
     * - PureReuse: ready 无 failed；或 degraded 仅有 unresolved（failedWidgetIds 为空）。
     * - TargetedRetry: degraded 且存在实际 failed IDs，只重建失败组件。
     * - No: 结构不匹配或签名变化，必须完整 restore。
     */
    function canReuseSectionRuntime(
        sectionId: string,
        expectedIds: readonly string[],
        sectionContentSignature: string,
        container: HTMLElement,
        _context: ReturnType<typeof getCurrentDeviceViewContext>,
    ): SectionReuse {
        const state = sectionRuntimeStates.get(sectionId);
        if (
            !state
            || !state.structuralComplete
            || state.sectionContentSignature !== sectionContentSignature
            || !haveSameOrderedIds(state.expectedIds, expectedIds)
        ) {
            return SectionReuse.No;
        }
        const scopedDom = enumerateHomepageWidgetElements(getCurrentHomepageDomScope(container));
        if (scopedDom.ownershipErrors.length > 0) return SectionReuse.No;
        const staleCleanup = cleanupStalePreservedWidgetEntries(scopedDom, preservedWidgetElements);
        if ("reason" in staleCleanup) return SectionReuse.No;
        if (Array.from(scopedDom.elementsById.values()).some((elements) => elements.length > 1)) {
            return SectionReuse.No;
        }
        const hasUnhealthyRenderable = expectedIds.some((widgetId) => {
            const targetMatches = getDirectWidgetElements(container)
                .filter((element) => element.id === widgetId);
            const runtimeMatches = scopedDom.elementsById.get(widgetId) ?? [];
            if (
                targetMatches.length !== 1
                || runtimeMatches.length !== 1
                || runtimeMatches[0] !== targetMatches[0]
            ) {
                return true;
            }
            const instance = (targetMatches[0] as any).__widgetBlockInstance;
            return !instance || instance.hasMountedContent?.() !== true;
        });
        if (hasUnhealthyRenderable) {
            return SectionReuse.TargetedRetry;
        }
        if (!haveSameOrderedIds(getContainerWidgetIds(container), expectedIds)) {
            return SectionReuse.No;
        }
        if (
            state.status === "ready"
            && state.failedWidgetIds.length === 0
            && state.unresolvedWidgetIds.length === 0
        ) {
            return SectionReuse.PureReuse;
        }
        // Degraded 且仅有 unresolved → 直接复用，不重新 mount 健康组件。
        if (
            state.status === "degraded"
            && state.failedWidgetIds.length === 0
            && state.unresolvedWidgetIds.length > 0
        ) {
            return SectionReuse.PureReuse;
        }
        // Degraded 且存在实际 failed IDs → 只重试失败组件。
        if (state.status === "degraded" && state.failedWidgetIds.length > 0) {
            return SectionReuse.TargetedRetry;
        }
        return SectionReuse.No;
    }

    async function switchComponentSectionTransaction(sectionId: string): Promise<void> {
        const sectionTrace = createRuntimePerformanceTrace("homepage-section-switch");
        sectionTrace.checkpoint("start");
        if (!effectiveComponentSectionsEnabled || homepageComponentDestroyed) {
            sectionTrace.finish("skipped");
            return;
        }
        const targetSectionId = getSafeActiveComponentSectionId(sectionId);
        if (!targetSectionId) {
            sectionTrace.finish("skipped");
            return;
        }

        // 立即设置请求状态，导航按钮显示正在切换。
        requestedComponentSectionId = targetSectionId;

        const previousVisibleSectionId = activeComponentSectionId;
        const fixedContext = getCurrentDeviceViewContext(plugin, "desktop-homepage");

        // 阶段 1：固定 context，读取目标 layout、manifest 和分栏身份。
        let snapshot: Awaited<ReturnType<typeof loadLayoutSnapshotForContext>>;
        let sectionIdentity: SectionIdentity;
        try {
            const [loadedSnapshot, manifest] = await Promise.all([
                loadLayoutSnapshotForContext(fixedContext, { assumeReady: true }),
                readDeviceViewManifest(fixedContext),
            ]);
            snapshot = loadedSnapshot;
            if (!manifest) throw new Error("当前设备视图 manifest 缺失");
            const unresolvedLegacyWidgetIds = new Set(manifest.migration?.unresolvedLegacyWidgetIds ?? []);
            const effectiveSettings = resolveEffectiveWidgetLayoutSettings(
                snapshot.layout,
                fixedContext.scopeId,
                { sectionsEnabled: true, sectionId: targetSectionId },
            );
            const validSectionIds = componentSections.map((section) => section.id);
            sectionIdentity = computeSectionIdentity(
                targetSectionId,
                snapshot.layout,
                fixedContext,
                unresolvedLegacyWidgetIds,
                validSectionIds,
                effectiveSettings.widgetLayoutNumber,
                effectiveSettings.widgetGap,
            );
            sectionTrace.checkpoint("storage-identity-ready");
        } catch (error) {
            failPreparing("分栏结构不可用", previousVisibleSectionId, error);
            sectionTrace.finish("error");
            return;
        }

        const targetContainer = getComponentSectionContainer(targetSectionId);
        if (!targetContainer) {
            failPreparing(undefined, previousVisibleSectionId);
            sectionTrace.finish("error");
            return;
        }

        // 阶段 2：判断复用决策。
        // 使用 renderableWidgetIds 比较 DOM 与 runtime state。
        const reuseDecision = canReuseSectionRuntime(
            targetSectionId,
            sectionIdentity.renderableWidgetIds,
            sectionIdentity.sectionContentSignature,
            targetContainer,
            fixedContext,
        );
        if (reuseDecision === SectionReuse.PureReuse) {
            // PureReuse 确认目标分栏 DOM 与最新 layout 的 section 内容一致；
            sectionTrace.checkpoint("runtime-ready");
            await switchVisibleComponentSection(targetSectionId, fixedContext, snapshot.revision);
            sectionTrace.checkpoint("visible");
            sectionTrace.finish("visible");
            return;
        }

        // 阶段 3：TargetedRetry — degraded 且有实际 failed IDs，只重建失败组件。
        if (reuseDecision === SectionReuse.TargetedRetry) {
            // 进入准备状态：目标面板可测量但不可见。
            preparingComponentSectionId = targetSectionId;
            await tick();
            if (homepageComponentDestroyed) {
                failPreparing(undefined, previousVisibleSectionId);
                sectionTrace.finish("destroyed");
                return;
            }
            const prepContainer = getComponentSectionContainer(targetSectionId);
            if (!prepContainer) {
                failPreparing(undefined, previousVisibleSectionId);
                sectionTrace.finish("error");
                return;
            }
            const prepMountable = await waitForContainerMountable(prepContainer);
            if (homepageComponentDestroyed) {
                failPreparing(undefined, previousVisibleSectionId);
                sectionTrace.finish("destroyed");
                return;
            }
            if (!prepMountable) {
                failPreparing("目标分栏容器宽度暂不可用", previousVisibleSectionId);
                sectionTrace.finish("error");
                return;
            }

            activateComponentSectionContainer(targetSectionId);
            if (
                sectionIdentity.effectiveColumns === undefined
                || sectionIdentity.effectiveGap === undefined
            ) {
                failPreparing("分栏布局设置不可读", previousVisibleSectionId);
                sectionTrace.finish("error");
                return;
            }
            sectionWidgetLayoutNumbers.set(targetSectionId, sectionIdentity.effectiveColumns);
            sectionWidgetGaps.set(targetSectionId, sectionIdentity.effectiveGap);
            updateCustomGridMetricsForContainer(
                prepContainer,
                sectionIdentity.effectiveColumns,
                sectionIdentity.effectiveGap,
            );
            const restored = await ensureComponentSectionRestored(targetSectionId, {
                force: true,
                fixedContext,
                expectedLayoutRevision: snapshot.revision,
                expectedWidgetIds: sectionIdentity.renderableWidgetIds,
                expectedDeclaredWidgetIds: sectionIdentity.declaredWidgetIds,
                sectionContentSignature: sectionIdentity.sectionContentSignature,
                effectiveColumns: sectionIdentity.effectiveColumns,
                effectiveGap: sectionIdentity.effectiveGap,
                identityResolved: true,
            });
            if (homepageComponentDestroyed) {
                failPreparing(undefined, previousVisibleSectionId);
                sectionTrace.finish("destroyed");
                return;
            }
            if (restored.status === "fatal") {
                failPreparing("分栏恢复失败", previousVisibleSectionId, restored.reason);
                sectionTrace.finish("error");
                return;
            }
            sectionTrace.checkpoint("runtime-ready");
            await switchVisibleComponentSection(targetSectionId, fixedContext, snapshot.revision);
            sectionTrace.checkpoint("visible");
            sectionTrace.finish("visible");
            return;
        }

        // 阶段 4：目标未加载或 stale/failed，在不可见准备面板中完成结构对账。
        // 设置 preparing 后模板会使用 section-preparing 类（visibility:hidden, position:absolute, 有宽度）。
        preparingComponentSectionId = targetSectionId;
        await tick();
        if (homepageComponentDestroyed) {
            failPreparing(undefined, previousVisibleSectionId);
            sectionTrace.finish("destroyed");
            return;
        }

        // 重新从 container map 取得已进入准备状态的容器。
        const prepContainer = getComponentSectionContainer(targetSectionId);
        if (!prepContainer) {
            failPreparing(undefined, previousVisibleSectionId);
            sectionTrace.finish("error");
            return;
        }

        const mountable = await waitForContainerMountable(prepContainer);
        if (homepageComponentDestroyed) {
            failPreparing(undefined, previousVisibleSectionId);
            sectionTrace.finish("destroyed");
            return;
        }
        if (!mountable) {
            failPreparing("目标分栏容器宽度暂不可用", previousVisibleSectionId);
            sectionTrace.finish("error");
            return;
        }

        activateComponentSectionContainer(targetSectionId);
        if (
            sectionIdentity.effectiveColumns === undefined
            || sectionIdentity.effectiveGap === undefined
        ) {
            failPreparing("分栏布局设置不可读", previousVisibleSectionId);
            sectionTrace.finish("error");
            return;
        }
        sectionWidgetLayoutNumbers.set(targetSectionId, sectionIdentity.effectiveColumns);
        sectionWidgetGaps.set(targetSectionId, sectionIdentity.effectiveGap);
        updateCustomGridMetricsForContainer(
            prepContainer,
            sectionIdentity.effectiveColumns,
            sectionIdentity.effectiveGap,
        );

        const restored = await ensureComponentSectionRestored(targetSectionId, {
            force: true,
            fixedContext,
            expectedLayoutRevision: snapshot.revision,
            expectedWidgetIds: sectionIdentity.renderableWidgetIds,
            expectedDeclaredWidgetIds: sectionIdentity.declaredWidgetIds,
            sectionContentSignature: sectionIdentity.sectionContentSignature,
            effectiveColumns: sectionIdentity.effectiveColumns,
            effectiveGap: sectionIdentity.effectiveGap,
            identityResolved: true,
        });
        if (homepageComponentDestroyed) {
            failPreparing(undefined, previousVisibleSectionId);
            sectionTrace.finish("destroyed");
            return;
        }
        if (restored.status === "fatal") {
            failPreparing(
                restored.failureKind === "widget-read" ? "组件配置读取失败，分栏未就绪" : "分栏恢复失败",
                previousVisibleSectionId,
                restored.failureKind !== "widget-read" ? restored.reason : undefined,
            );
            // widget-read 失败不再保留 preparing 面板；目标面板重新进入 hidden。
            markSectionRuntimeState(targetSectionId, "stale", restored.reason);
            sectionTrace.finish("error");
            return;
        }
        // complete 或 degraded 均视为目标可显示。
        sectionTrace.checkpoint("runtime-ready");
        await switchVisibleComponentSection(targetSectionId, fixedContext, snapshot.revision);
        sectionTrace.checkpoint("visible");
        sectionTrace.finish("visible");
    }

    function failPreparing(
        message: string | undefined,
        previousVisibleSectionId: string | undefined,
        error?: unknown,
    ): void {
        preparingComponentSectionId = undefined;
        requestedComponentSectionId = previousVisibleSectionId ?? activeComponentSectionId;
        if (message) {
            showMessage(
                `${message}${error instanceof Error ? `：${error.message}` : error ? `：${String(error)}` : ""}`,
                5000,
                "error",
            );
        }
    }

    async function switchVisibleComponentSection(
        targetSectionId: string,
        fixedContext: ReturnType<typeof getCurrentDeviceViewContext>,
        _layoutRevision: number,
    ): Promise<void> {
        const previousVisibleSectionId = showRootComponentSection
            ? ROOT_COMPONENT_SECTION_ID
            : (activeComponentSectionId || ROOT_COMPONENT_SECTION_ID);
        preparingComponentSectionId = undefined;
        requestedComponentSectionId = targetSectionId;
        activeComponentSectionId = targetSectionId;
        await tick();
        if (homepageComponentDestroyed) return;
        updateCustomGridMetrics();
        activateComponentSectionContainer(targetSectionId);
        if (previousVisibleSectionId !== targetSectionId) {
            cleanupContainerInfrastructure(previousVisibleSectionId);
        }
        const requestId = ++activeSectionPersistenceRequestId;
        const persistenceTask = activeSectionPersistenceQueue.enqueue({
            sectionId: targetSectionId,
            fixedContext,
            requestId,
        });
        activeSectionPersistenceTask = persistenceTask.catch(() => undefined);
        void persistenceTask.catch(() => undefined);
    }

    async function handleComponentSectionSwitch(sectionId: string): Promise<void> {
        if (homepageLayoutEdit && homepageLayoutEdit.sectionId !== sectionId) finishHomepageLayoutEdit(false);
        await enqueueSectionUiOperation(() => switchComponentSectionTransaction(sectionId));
    }

    interface WidgetSectionMovedEventDetail {
        widgetId: string;
        fromSectionId?: string | null;
        toSectionId: string;
        layoutRevision?: number;
        sourceElement?: HTMLElement | null;
        handled: boolean;
        complete: (result: { success: boolean; error?: string }) => void;
    }

    function reorderExistingSectionElements(container: HTMLElement, expectedIds: readonly string[]): void {
        for (const widgetId of expectedIds) {
            const matches = getDirectWidgetElements(container)
                .filter((element) => element.id === widgetId);
            if (matches.length !== 1) continue;
            container.appendChild(matches[0]);
            const cleared = clearPreservedWidgetElementAfterAppend(matches[0], preservedWidgetElements);
            if ("reason" in cleared) throw new Error(cleared.reason);
        }
    }

    function updateSectionRuntimeAfterMove(
        sectionId: string,
        layoutRevision: number,
        identity: SectionIdentity,
    ): void {
        const container = getComponentSectionContainer(sectionId);
        const previous = sectionRuntimeStates.get(sectionId);
        if (!container || !previous || previous.status === "unloaded") {
            setSectionRuntimeState(sectionId, {
                layoutRevision,
                sectionContentSignature: identity.sectionContentSignature,
                declaredWidgetIds: identity.declaredWidgetIds,
                expectedIds: identity.renderableWidgetIds,
                failedWidgetIds: [],
                unresolvedWidgetIds: identity.unresolvedWidgetIds,
                effectiveColumns: identity.effectiveColumns,
                effectiveGap: identity.effectiveGap,
                structuralComplete: false,
                status: "stale",
            });
            return;
        }
        const actualIds = getContainerWidgetIds(container);
        const scoped = enumerateHomepageWidgetElements(getCurrentHomepageDomScope(container));
        const failedWidgetIds = identity.renderableWidgetIds.filter((widgetId) => {
            const matches = scoped.elementsById.get(widgetId) ?? [];
            return (
                matches.length !== 1
                || matches[0].parentElement !== container
                || (matches[0] as any).__widgetBlockInstance?.hasMountedContent?.() !== true
            );
        });
        const structuralComplete = (
            scoped.ownershipErrors.length === 0
            && !Array.from(scoped.elementsById.values()).some((elements) => elements.length > 1)
            && haveSameOrderedIds(actualIds, identity.renderableWidgetIds)
        );
        setSectionRuntimeState(sectionId, {
            layoutRevision,
            sectionContentSignature: identity.sectionContentSignature,
            declaredWidgetIds: identity.declaredWidgetIds,
            expectedIds: identity.renderableWidgetIds,
            failedWidgetIds,
            unresolvedWidgetIds: identity.unresolvedWidgetIds,
            effectiveColumns: identity.effectiveColumns,
            effectiveGap: identity.effectiveGap,
            structuralComplete,
            status: structuralComplete
                ? (failedWidgetIds.length === 0 && identity.unresolvedWidgetIds.length === 0 ? "ready" : "degraded")
                : "stale",
        });
    }

    function haveSameSectionIdentity(left: SectionIdentity, right: SectionIdentity): boolean {
        return (
            left.sectionContentSignature === right.sectionContentSignature
            && haveSameOrderedIds(left.declaredWidgetIds, right.declaredWidgetIds)
            && haveSameOrderedIds(left.renderableWidgetIds, right.renderableWidgetIds)
            && haveSameOrderedIds(left.unresolvedWidgetIds, right.unresolvedWidgetIds)
            && left.effectiveColumns === right.effectiveColumns
            && left.effectiveGap === right.effectiveGap
        );
    }

    async function applyWidgetSectionMoved(detail: WidgetSectionMovedEventDetail): Promise<void> {
        if (homepageComponentDestroyed) throw new Error("主页实例已销毁");
        const fromSectionId = normalizeRuntimeSectionId(detail.fromSectionId);
        const toSectionId = normalizeRuntimeSectionId(detail.toSectionId);
        const sourceContainer = fromSectionId ? getComponentSectionContainer(fromSectionId) : null;
        if (!detail.sourceElement || !sourceContainer) {
            throw new Error("迁移事件缺少当前实例的来源元素或来源分栏");
        }
        const sourceMatches = getDirectWidgetElements(sourceContainer)
            .filter((element) => element.id === detail.widgetId);
        if (sourceMatches.length === 0) throw new Error("来源分栏中不存在迁移组件");
        if (sourceMatches.length > 1) throw new Error("来源分栏中存在重复组件实例");
        if (sourceMatches[0] !== detail.sourceElement) {
            throw new Error("迁移来源元素不属于当前主页实例");
        }
        const fixedContext = getCurrentDeviceViewContext(plugin, "desktop-homepage");
        const snapshot = await loadLayoutSnapshotForContext(fixedContext, { assumeReady: true });
        if (detail.layoutRevision !== snapshot.revision) {
            throw new Error("迁移后的布局 revision 已变化");
        }
        const validSectionIds = componentSections.map((section) => section.id);
        const manifest = await readDeviceViewManifest(fixedContext);
        if (!manifest) throw new Error("迁移后的设备视图 manifest 缺失");
        const unresolvedLegacyWidgetIds = new Set(manifest.migration?.unresolvedLegacyWidgetIds ?? []);
        const targetSettings = resolveEffectiveWidgetLayoutSettings(
            snapshot.layout,
            fixedContext.scopeId,
            { sectionsEnabled: true, sectionId: toSectionId },
        );
        const targetIdentity = computeSectionIdentity(
            toSectionId,
            snapshot.layout,
            fixedContext,
            unresolvedLegacyWidgetIds,
            validSectionIds,
            targetSettings.widgetLayoutNumber,
            targetSettings.widgetGap,
        );
        const sourceIdentity = fromSectionId
            ? (() => {
                const settings = resolveEffectiveWidgetLayoutSettings(
                    snapshot.layout,
                    fixedContext.scopeId,
                    { sectionsEnabled: true, sectionId: fromSectionId },
                );
                return computeSectionIdentity(
                    fromSectionId,
                    snapshot.layout,
                    fixedContext,
                    unresolvedLegacyWidgetIds,
                    validSectionIds,
                    settings.widgetLayoutNumber,
                    settings.widgetGap,
                );
            })()
            : null;
        if (
            !targetIdentity.declaredWidgetIds.includes(detail.widgetId)
            || sourceIdentity?.declaredWidgetIds.includes(detail.widgetId)
        ) {
            throw new Error("迁移后的来源/目标成员关系不成立");
        }
        const profile = snapshot.layout.profiles?.[fixedContext.scopeId];
        const ownerCount = Object.values(profile?.sections || {})
            .filter((section) => section.widgetIds.includes(detail.widgetId)).length;
        if (ownerCount !== 1) {
            throw new Error("迁移后的组件不属于唯一目标分栏");
        }
        const verifyMoveDataSnapshot = async (): Promise<void> => {
            const latestSnapshot = await loadLayoutSnapshotForContext(fixedContext, { assumeReady: true });
            if (latestSnapshot.revision !== snapshot.revision) {
                throw new Error("迁移提交期间布局 revision 已变化");
            }
            const latestManifest = await readDeviceViewManifest(fixedContext);
            if (!latestManifest) throw new Error("迁移提交期间设备视图 manifest 缺失");
            const latestUnresolved = new Set(latestManifest.migration?.unresolvedLegacyWidgetIds ?? []);
            const latestValidSectionIds = componentSections.map((section) => section.id);
            if (!haveSameOrderedIds(latestValidSectionIds, validSectionIds)) {
                throw new Error("迁移提交期间分栏列表已变化");
            }
            const latestTargetSettings = resolveEffectiveWidgetLayoutSettings(
                latestSnapshot.layout,
                fixedContext.scopeId,
                { sectionsEnabled: true, sectionId: toSectionId },
            );
            const latestTargetIdentity = computeSectionIdentity(
                toSectionId,
                latestSnapshot.layout,
                fixedContext,
                latestUnresolved,
                latestValidSectionIds,
                latestTargetSettings.widgetLayoutNumber,
                latestTargetSettings.widgetGap,
            );
            const latestSourceIdentity = fromSectionId
                ? (() => {
                    const settings = resolveEffectiveWidgetLayoutSettings(
                        latestSnapshot.layout,
                        fixedContext.scopeId,
                        { sectionsEnabled: true, sectionId: fromSectionId },
                    );
                    return computeSectionIdentity(
                        fromSectionId,
                        latestSnapshot.layout,
                        fixedContext,
                        latestUnresolved,
                        latestValidSectionIds,
                        settings.widgetLayoutNumber,
                        settings.widgetGap,
                    );
                })()
                : null;
            if (
                !haveSameSectionIdentity(latestTargetIdentity, targetIdentity)
                || Boolean(latestSourceIdentity) !== Boolean(sourceIdentity)
                || (
                    latestSourceIdentity
                    && sourceIdentity
                    && !haveSameSectionIdentity(latestSourceIdentity, sourceIdentity)
                )
            ) {
                throw new Error("迁移提交期间来源或目标分栏身份已变化");
            }
            if (
                !latestTargetIdentity.declaredWidgetIds.includes(detail.widgetId)
                || latestSourceIdentity?.declaredWidgetIds.includes(detail.widgetId)
            ) {
                throw new Error("迁移提交期间来源/目标成员关系已变化");
            }
            const latestProfile = latestSnapshot.layout.profiles?.[fixedContext.scopeId];
            const latestOwnerCount = Object.values(latestProfile?.sections || {})
                .filter((section) => section.widgetIds.includes(detail.widgetId)).length;
            if (latestOwnerCount !== 1) {
                throw new Error("迁移提交期间组件唯一归属已变化");
            }
        };

        const scopedDom = enumerateHomepageWidgetElements(getCurrentHomepageDomScope());
        if (scopedDom.ownershipErrors.length > 0) throw new Error(scopedDom.ownershipErrors[0]);
        const staleCleanup = cleanupStalePreservedWidgetEntries(scopedDom, preservedWidgetElements);
        if ("reason" in staleCleanup) throw new Error(staleCleanup.reason);
        const moveDomSnapshot = captureHomepageWidgetDomSnapshot(getCurrentHomepageDomScope());
        const candidates = scopedDom.elementsById.get(detail.widgetId) ?? [];
        if (candidates.length > 1) {
            throw new Error("页面中存在重复组件实例");
        }
        if (candidates.length !== 1 || candidates[0] !== detail.sourceElement) {
            throw new Error("迁移来源实例在当前主页中已变化");
        }

        const healthyElement = candidates[0] && (candidates[0] as any).__widgetBlockInstance?.hasMountedContent?.()
            ? candidates[0]
            : null;
        if (homepageComponentDestroyed) throw new Error("主页实例已销毁");
        if (healthyElement) {
            const targetContainer = getComponentSectionContainer(toSectionId);
            if (!targetContainer) throw new Error("目标分栏容器不存在");
            const instance = (healthyElement as any).__widgetBlockInstance;
            if (
                typeof instance?.getRuntimeOptionsSnapshot !== "function"
                || typeof instance?.updateRuntimeOptions !== "function"
            ) {
                throw new Error("迁移组件不支持严格运行时选项事务");
            }
            const previousRuntimeOptions = instance.getRuntimeOptionsSnapshot();
            let runtimeOptionsUpdated = false;
            try {
                if (!matchesHomepageWidgetDomSnapshot(moveDomSnapshot, getCurrentHomepageDomScope())) {
                    throw new Error("迁移提交前 DOM 已变化");
                }
                await verifyMoveDataSnapshot();
                if (!matchesHomepageWidgetDomSnapshot(moveDomSnapshot, getCurrentHomepageDomScope())) {
                    throw new Error("迁移数据复核期间 DOM 已变化");
                }
                targetContainer.appendChild(healthyElement);
                const cleared = clearPreservedWidgetElementAfterAppend(healthyElement, preservedWidgetElements);
                if ("reason" in cleared) throw new Error(cleared.reason);
                await instance.updateRuntimeOptions({
                    sectionsEnabled: true,
                    sectionId: toSectionId,
                    deviceViewContext: fixedContext,
                    componentSectionContainers,
                    preservedWidgetElements,
                });
                runtimeOptionsUpdated = true;
                reorderExistingSectionElements(targetContainer, targetIdentity.renderableWidgetIds);
                const sourceContainer = fromSectionId ? getComponentSectionContainer(fromSectionId) : null;
                if (sourceContainer && sourceIdentity) {
                    reorderExistingSectionElements(sourceContainer, sourceIdentity.renderableWidgetIds);
                }
                await verifyMoveDataSnapshot();
                const committedDom = enumerateHomepageWidgetElements(getCurrentHomepageDomScope());
                const committedDuplicate = Array.from(committedDom.elementsById.entries())
                    .find(([, elements]) => elements.length > 1);
                if (
                    committedDom.ownershipErrors.length > 0
                    || committedDuplicate
                    || healthyElement.parentElement !== targetContainer
                    || instance.hasMountedContent?.() !== true
                    || !haveSameOrderedIds(
                        getContainerWidgetIds(targetContainer),
                        targetIdentity.renderableWidgetIds,
                    )
                    || (
                        sourceContainer
                        && sourceIdentity
                        && !haveSameOrderedIds(
                            getContainerWidgetIds(sourceContainer),
                            sourceIdentity.renderableWidgetIds,
                        )
                    )
                ) {
                    throw new Error("迁移提交后的 DOM 身份或成员关系不完整");
                }
                updateSectionRuntimeAfterMove(toSectionId, snapshot.revision, targetIdentity);
                if (fromSectionId && sourceIdentity) {
                    updateSectionRuntimeAfterMove(fromSectionId, snapshot.revision, sourceIdentity);
                }
            } catch (error) {
                let runtimeRollbackReason: string | undefined;
                if (runtimeOptionsUpdated) {
                    try {
                        await instance.updateRuntimeOptions(previousRuntimeOptions);
                    } catch (runtimeRollbackError) {
                        runtimeRollbackReason = runtimeRollbackError instanceof Error
                            ? runtimeRollbackError.message
                            : String(runtimeRollbackError);
                    }
                }
                const rolledBack = restoreHomepageWidgetDomSnapshot(
                    moveDomSnapshot,
                    getCurrentHomepageDomScope(),
                );
                const reason = error instanceof Error ? error.message : String(error);
                const rollbackReasons = [
                    "reason" in rolledBack ? `DOM 回滚失败：${rolledBack.reason}` : "",
                    runtimeRollbackReason ? `运行时选项回滚失败：${runtimeRollbackReason}` : "",
                ].filter(Boolean);
                throw new Error(
                    rollbackReasons.length > 0 ? `${reason}；${rollbackReasons.join("；")}` : reason,
                );
            }
            return;
        }

        markSectionRuntimeState(toSectionId, "stale", "迁移组件实例未在当前主页中健康挂载");
        if (fromSectionId && sourceIdentity) {
            updateSectionRuntimeAfterMove(fromSectionId, snapshot.revision, sourceIdentity);
        }
    }

    function handleWidgetSectionMoved(event: CustomEvent<WidgetSectionMovedEventDetail>): void {
        const detail = event.detail;
        if (
            detail?.handled
            || !detail?.widgetId
            || !detail.toSectionId
            || !detail.sourceElement
            || typeof detail.complete !== "function"
        ) return;
        const fromSectionId = normalizeRuntimeSectionId(detail.fromSectionId);
        const sourceContainer = fromSectionId ? getComponentSectionContainer(fromSectionId) : null;
        if (!sourceContainer) return;
        const sourceMatches = getDirectWidgetElements(sourceContainer)
            .filter((element) => element.id === detail.widgetId);
        if (sourceMatches.length !== 1 || sourceMatches[0] !== detail.sourceElement) return;
        if (!isElementDirectChildOfScopedContainer(
            detail.sourceElement,
            getCurrentHomepageDomScope(),
        )) return;
        detail.handled = true;
        void enqueueSectionUiOperation(() => applyWidgetSectionMoved(detail))
            .then(() => detail.complete({ success: true }))
            .catch((error) => {
                const fromSectionId = normalizeRuntimeSectionId(detail.fromSectionId);
                const toSectionId = normalizeRuntimeSectionId(detail.toSectionId);
                if (fromSectionId) markSectionRuntimeState(fromSectionId, "stale");
                if (toSectionId) markSectionRuntimeState(toSectionId, "stale");
                detail.complete({
                    success: false,
                    error: error instanceof Error ? error.message : String(error),
                });
            });
    }

    function getMouseEffectConfig(): MouseEffectConfig {
        return {
            advanced: getAdvancedEnabled(),
            mouseIcon,
            mouseGlobalEnabled,
            ClickEffectEnabled,
            ClickEffectContent,
            MouseTrailEnabled,
        };
    }

    function applyMouseEffectsConfig(): void {
        updateMouseEffects(getMouseEffectConfig(), homepageRootElement);
    }

    // 点击特效包装函数
    function handleClickEffect(e: MouseEvent) {
        createClickEffect(e, getMouseEffectConfig());
    }

    // 飘落特效配置
    function getFallingConfig(): FallingEffectConfig {
        return {
            advanced: getAdvancedEnabled(),
            FallEffectsEnabled,
            GlobalFallingEffectsEnabled,
            FallingIcon,
            FallingDensity,
            FallingSpeed,
        };
    }

    function applyBackgroundImageStyle(): void {
        updateHomepageBackgroundImageStyle({
            advanced: getAdvancedEnabled(),
            backgroundImageEnabled,
            backgroundImageGlobalEnabled,
            backgroundImageSrc,
            backgroundImageOpacity,
            backgroundImageBlur,
        });
    }

    // 横幅拖拽配置选项（设备级存储）
    const bannerDragOptions = {
        onLoadPosition: async () => {
            const settings = await loadBannerDisplaySettings(plugin);
            return { scrollTop: settings.scrollTop };
        },
        onSavePosition: async (position) => {
            await saveBannerDisplaySettings(plugin, { scrollTop: position.scrollTop });
        },
    };

    // 初始化横幅拖拽（带清理闭环）
    function initBannerDrag() {
        destroyBannerDrag?.destroy();
        destroyBannerDrag = null;
        if (!bannerImage || bannerFallbackReason) return;
        destroyBannerDrag = handleLoad(plugin, bannerImage, bannerDragOptions) ?? null;
    }

    // 具名函数用于 window load 监听器
    const onWindowLoad = () => {
        initBannerDrag();
    };

    // 启动飘落特效
    function startFallingEffects(): void {
        updateFallingEffects(getFallingConfig(), homepageRootElement);
    }

    // 会员验证成功后重新加载配置
    async function handleAdvancedReady() {
        if (homepageInitialLoadState !== "ready") return;
        await enqueueSectionUiOperation(async () => {
            try {
                invalidateStatusAiCache();
                await updateHomepage("config-refresh");
                await updateDisplayedStatsInfoText();
                await tick();
                await restoreVisibleComponentSections();

                startFallingEffects();
                applyMouseEffectsConfig();
            } catch (error) {
                console.error("[Homepage] 会员状态刷新失败，已保留或回滚到上一次健康主页", error);
            }
        });
    }

    // 会员状态不可用时重新加载配置
    async function handleAdvancedUnavailable() {
        abortStatusAiRequest();
        if (homepageInitialLoadState !== "ready") return;
        await enqueueSectionUiOperation(async () => {
            try {
                invalidateStatusAiCache();
                await updateHomepage("config-refresh");
                await updateDisplayedStatsInfoText();
                await tick();
                await restoreVisibleComponentSections();

                cleanupFallingEffects();
                applyMouseEffectsConfig();
            } catch (error) {
                console.error("[Homepage] 会员状态刷新失败，已保留或回滚到上一次健康主页", error);
            }
        });
    }

    // 处理主页设置保存事件 - 本地热应用配置
    async function handleHomepageSettingsSaved(event?: Event) {
        const detail = (event as CustomEvent<{ appearanceOnly?: boolean }> | undefined)?.detail;
        if (detail?.appearanceOnly) {
            try {
                const context = getCurrentDeviceViewContext(plugin, "desktop-homepage");
                const view = await readDeviceViewSettings(context);
                if (!view) throw new Error("当前桌面主页 view.json 缺失");
                const config = normalizeHomepageConfigData(view.config);
                applyHomepageAppearancePreference(config.homepageAppearance, getAdvancedEnabled());
            } catch (error) {
                console.error("[HomepageTheme] 外观配置热更新失败，保留当前有效主题", error);
            }
            return;
        }
        await enqueueSectionUiOperation(async () => {
            try {
                invalidateStatusAiCache();
                await updateHomepage("config-refresh");
                await updateDisplayedStatsInfoText();
                await tick();
                await restoreVisibleComponentSections();
                startFallingEffects();
                applyMouseEffectsConfig();
            } catch (error) {
                console.error("[Homepage] 设置热刷新失败，已保留或回滚到上一次健康主页", error);
            }
        });
    }

    function handleHomepageThemePreview(event: Event): void {
        const appearance = (event as CustomEvent<{ homepageAppearance?: unknown }>).detail?.homepageAppearance;
        if (appearance) applyHomepageAppearancePreference(appearance, getAdvancedEnabled());
    }

    /**
     * 判断 Homepage 当前是否真正可做 DOM 热恢复。
     * 思源内部切换标签页时整个 document 仍可能可见，因此不能依赖 document.visibilitychange；
     * 直接检查最外层 .homepage-container 是否连接、可测量且有实际布局。
     * 后台隐藏 tab：clientWidth/Height 为 0、无 client rects，应视为“暂时不可进行 DOM 热恢复”，
     * 而不是“主页恢复失败”。
     */
    function isHomepageRuntimeVisibleAndMountable(): boolean {
        const root = homepageRootElement;
        if (!root || !root.isConnected) return false;
        if (root.clientWidth <= 0 || root.clientHeight <= 0) return false;
        if (root.getClientRects().length === 0) return false;
        const style = getComputedStyle(root);
        if (style.display === "none" || style.visibility === "hidden") return false;
        return true;
    }

    /** 请求执行一次外部存储刷新。隐藏/未连接/正在拖动时不调度（拖动结束后或 ResizeObserver 可见后触发）。 */
    function requestExternalStorageRefresh(): void {
        if (homepageComponentDestroyed) return;
        if (!homepageRootElement || !homepageRootElement.isConnected) return;
        if (externalStorageRefreshRunning) return;
        if (homepageLayoutDragging || homepageLayoutSaving) return;
        if (!isHomepageRuntimeVisibleAndMountable()) return;
        requestAnimationFrame(() => {
            if (homepageComponentDestroyed) return;
            if (!pendingExternalStorageRefresh) return;
            if (externalStorageRefreshRunning) return;
            if (homepageLayoutDragging || homepageLayoutSaving) return;
            void runExternalStorageRefresh();
        });
    }

    /** 执行一次基于最新持久化 storage 的 explicit-storage-refresh。 */
    async function runExternalStorageRefresh(): Promise<void> {
        if (externalStorageRefreshRunning || homepageComponentDestroyed) return;
        externalStorageRefreshRunning = true;
        const refreshGeneration = externalStorageRefreshGeneration;
        try {
            if (!isHomepageRuntimeVisibleAndMountable()) {
                // 后台隐藏：保留 pending，等待 ResizeObserver 在切回可见后再次触发。
                return;
            }
            await enqueueSectionUiOperation(async () => {
                if (homepageComponentDestroyed || refreshGeneration !== externalStorageRefreshGeneration) return;
                try {
                    await updateHomepage("explicit-storage-refresh");
                    if (homepageComponentDestroyed || refreshGeneration !== externalStorageRefreshGeneration) return;
                    await updateDisplayedStatsInfoText();
                    await tick();
                    if (homepageComponentDestroyed || refreshGeneration !== externalStorageRefreshGeneration) return;
                    await restoreVisibleComponentSections();
                    if (homepageComponentDestroyed || refreshGeneration !== externalStorageRefreshGeneration) return;
                    applyMouseEffectsConfig();
                    if (homepageComponentDestroyed || refreshGeneration !== externalStorageRefreshGeneration) return;
                    pendingExternalStorageRefresh = false;
                } catch (error) {
                    // 只有“可见主页真正恢复异常”才报错；被新 generation 取代时静默退出。
                    if (homepageComponentDestroyed || refreshGeneration !== externalStorageRefreshGeneration) return;
                    console.error("[Homepage] 外部主页存储刷新失败，已保留或回滚到上一次健康主页", error);
                }
            });
        } finally {
            externalStorageRefreshRunning = false;
            if (!homepageComponentDestroyed && pendingExternalStorageRefresh) {
                requestExternalStorageRefresh();
            }
        }
    }

    /**
     * 收到 Homepage Agent 的外部 storage changed 事件。
     * 桌面 Homepage 只处理 desktop-homepage 的 storage 变化；Agent 修改 mobile-homepage
     * 时立即忽略，避免移动主页写入触发桌面主页刷新。
     * latest-wins：立即让任何在途的旧主页更新失效；标记 pending 并调度一次最新刷新。
     */
    function handleAgentStorageChanged(event: Event): void {
        const detail = (event as CustomEvent<HomepageAgentStorageChangedDetail>).detail;
        if (!detail || detail.surface !== "desktop-homepage") return;
        updateHomepageVersion += 1;
        externalStorageRefreshGeneration += 1;
        pendingExternalStorageRefresh = true;
        requestExternalStorageRefresh();
    }

    /** 用 ResizeObserver 观察根元素，Homepage 从隐藏（clientWidth 0）变为可见时自动刷新。 */
    function setupHomepageVisibilityObserver(): void {
        teardownHomepageVisibilityObserver();
        const root = homepageRootElement;
        if (!root) return;
        homepageVisibilityObserver = new ResizeObserver(() => {
            tryOpenHomepageOperationGuide();
            if (!isHomepageRuntimeVisibleAndMountable()) finishHomepageLayoutEdit(false);
            else if (pendingExternalStorageRefresh) requestExternalStorageRefresh();
        });
        homepageVisibilityObserver.observe(root);
        document.addEventListener("visibilitychange", tryOpenHomepageOperationGuide);
    }

    function teardownHomepageVisibilityObserver(): void {
        document.removeEventListener("visibilitychange", tryOpenHomepageOperationGuide);
        if (homepageVisibilityObserver) {
            try {
                homepageVisibilityObserver.disconnect();
            } catch {
                // 忽略断开错误
            }
            homepageVisibilityObserver = null;
        }
    }

    // 初始化主页组件区布局（ResizeObserver、restoreLayout）
    async function initCustomContentLayout(readScope?: HomepageReadScope): Promise<void> {
        if (homepageComponentDestroyed) return;
        await tick();
        if (homepageComponentDestroyed) return;
        if (customContentInitialized) {
            return;
        }
        customContentInitialized = true;

        // 普通模式下恢复普通组件区。
        if (showRootComponentSection) {
            activateComponentSectionContainer(ROOT_COMPONENT_SECTION_ID);
            const rootContainer = getComponentSectionContainer(ROOT_COMPONENT_SECTION_ID);
            if (!rootContainer) return;
            await ensureComponentSectionRestored(ROOT_COMPONENT_SECTION_ID, { readScope });
            if (homepageComponentDestroyed) return;
        }

        // 分栏模式下恢复当前活动用户分栏。
        if (effectiveComponentSectionsEnabled && activeComponentSectionId) {
            activateComponentSectionContainer(activeComponentSectionId);
            const sectionContainer = getComponentSectionContainer(activeComponentSectionId);
            if (sectionContainer) {
                await ensureComponentSectionRestored(activeComponentSectionId, { readScope });
            }
        }
        if (homepageComponentDestroyed) return;

        await tick();
        if (homepageComponentDestroyed) return;
        // 初始加载完成后同步 requested 状态。
        if (effectiveComponentSectionsEnabled && !requestedComponentSectionId) {
            requestedComponentSectionId = activeComponentSectionId;
        }
        updateCustomGridMetrics();

    }

    async function refreshCustomContentLayoutFromTemplate() {
        if (homepageComponentDestroyed) return;

        try {
            if (showRootComponentSection) {
                activateComponentSectionContainer(ROOT_COMPONENT_SECTION_ID);
                const rootContainer = getComponentSectionContainer(ROOT_COMPONENT_SECTION_ID);
                if (!rootContainer) return;
                const rootLayoutSettings = await loadWidgetLayoutSettings(plugin, { sectionsEnabled: false, sectionId: null });
                if (homepageComponentDestroyed) return;
                widgetLayoutNumber = rootLayoutSettings.widgetLayoutNumber;
                widgetGap = rootLayoutSettings.widgetGap;
                await ensureComponentSectionRestored(ROOT_COMPONENT_SECTION_ID, { force: true });
                if (homepageComponentDestroyed) return;
            }

            if (effectiveComponentSectionsEnabled && activeComponentSectionId) {
                activateComponentSectionContainer(activeComponentSectionId);
                const sectionContainer = getComponentSectionContainer(activeComponentSectionId);
                if (sectionContainer) {
                    const sectionLayoutSettings = await loadWidgetLayoutSettings(plugin, {
                        sectionsEnabled: true,
                        sectionId: activeComponentSectionId,
                    });
                    if (homepageComponentDestroyed) return;
                    sectionWidgetLayoutNumbers.set(activeComponentSectionId, sectionLayoutSettings.widgetLayoutNumber);
                    sectionWidgetGaps.set(activeComponentSectionId, sectionLayoutSettings.widgetGap);
                    await ensureComponentSectionRestored(activeComponentSectionId, { force: true });
                    if (homepageComponentDestroyed) return;
                }
            }

            await tick();
            if (homepageComponentDestroyed) return;
            updateCustomGridMetrics();
        } catch {
            // 模板应用后刷新组件区失败，保持现有组件。
        }
    }

    async function handleTemplateLayoutChanged() {
        await enqueueSectionUiOperation(refreshCustomContentLayoutFromTemplate);
    }

    async function revealInitializedHomepage(): Promise<void> {
        homepageInitialLoadState = "revealing";
        initialThemeRendererMounted = true;
        await tick();
        if (homepageComponentDestroyed) return;

        const regionsReady = await waitForPersistentRegionsMountable();
        if (!regionsReady) {
            throw new Error("真实主页主题区域尚未完成挂载，拒绝提前显示主页");
        }

        scheduleThemeRegionValidation();
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        if (homepageComponentDestroyed) return;

        updateCustomGridMetrics();
        await tick();
        if (!homepageComponentDestroyed) {
            warmedHomepageThemeIds.add(themeResolution.effectiveThemeId);
            homepageInitialLoadState = "ready";
        }
    }

    function handleHomepageTabBeforeDestroy(): void {
        homepageComponentDestroyed = true;
        homepageStartupSyncAbort?.abort();
        finishHomepageLayoutEdit(false);
        homepageOpenReadScope?.close();
        bannerImageUpdater.cancel();
        backgroundImageUpdater.cancel();
        homepageOperationGuide.destroy();
        cancelDeferredHomepageEffects?.();
        cancelDeferredHomepageEffects = null;
        if (homepageThemeTransitionTimer !== null) {
            window.clearTimeout(homepageThemeTransitionTimer);
            homepageThemeTransitionTimer = null;
        }
        abortStatusAiRequest();
        cleanupFallingEffects();
        cleanupMouseEffects();
    }

    onMount(async () => {
        homepageComponentDestroyed = false;
        const startupTrace = createRuntimePerformanceTrace("homepage-startup");
        let readScope = new HomepageReadScope(plugin);
        homepageOpenReadScope = readScope;
        const startupAbort = new AbortController();
        homepageStartupSyncAbort = startupAbort;
        try {
        // 先添加事件监听器，确保不会错过 VIP 状态变化事件
        window.addEventListener("homepage-advanced-ready", handleAdvancedReady);
        window.addEventListener("homepage-advanced-unavailable", handleAdvancedUnavailable);
        window.addEventListener("homepage-settings-saved", handleHomepageSettingsSaved);
        window.addEventListener("homepage-theme-preview", handleHomepageThemePreview);
        window.addEventListener(HOMEPAGE_AGENT_STORAGE_CHANGED_EVENT, handleAgentStorageChanged as EventListener);
        window.addEventListener("siyuan-homepage:tab-before-destroy", handleHomepageTabBeforeDestroy);
        window.addEventListener(STAT_INDEX_UPDATED_EVENT, handleStatIndexUpdated);
        window.addEventListener("homepage-template-layout-changed", handleTemplateLayoutChanged);
        window.addEventListener(
            "homepage-component-section-layout-invalidated",
            handleComponentSectionLayoutInvalidated as EventListener,
        );
        window.addEventListener(
            "homepage-widget-section-moved",
            handleWidgetSectionMoved as EventListener,
        );

        // 首屏主题解析必须等待会员能力完成一次确定性判定，避免先回退 Classic、随后再闪回 VIP 主题。
        updateInitialLoadProgress(12, "正在确认主题能力…");
        await plugin?.waitForHomepageEntitlementReady?.();
        if (homepageComponentDestroyed) return;
        startupTrace.checkpoint("entitlement-ready");
        updateInitialLoadProgress(20, "正在准备主页容器…");

        // 不在冷启动阶段写入空布局：存储暂不可用时，空读不能覆盖用户已有布局。

        // 加载配置并恢复首个可见分栏；两者与后续切换共用同一 UI 队列。
        await enqueueSectionUiOperation(async () => {
            const regionsReady = await waitForPersistentRegionsMountable();
            if (!regionsReady) {
                throw new Error("主页主题必需区域尚未完成挂载，已停止初始布局恢复");
            }
            startupTrace.checkpoint("persistent-regions-ready");
            updateInitialLoadProgress(30, "正在读取配置与组件数据…");
            try {
                await updateHomepage("initial-load", readScope);
            } catch (error) {
                if (!(error instanceof HomepageReadScopeInvalidatedError) || startupAbort.signal.aborted) throw error;
                readScope.close();
                if (!await plugin.waitForHomepageStartupSync(startupAbort.signal) || startupAbort.signal.aborted) throw error;
                readScope = new HomepageReadScope(plugin);
                homepageOpenReadScope = readScope;
                startupTrace.checkpoint("invalidated-snapshot-restarted");
                await updateHomepage("initial-load", readScope);
            }
            if (homepageComponentDestroyed) return;
            startupTrace.checkpoint("homepage-data-ready");
            updateInitialLoadProgress(68, "正在恢复当前分区…");
            await tick();
            if (homepageComponentDestroyed) return;
            await initCustomContentLayout(readScope);
            if (homepageComponentDestroyed) return;
            startupTrace.checkpoint("visible-section-restored");
            updateInitialLoadProgress(84, "正在校准组件网格…");

            // 首次恢复后的最终校准：等待滚动条和容器宽度稳定后执行一次精确网格计算。
            await tick();
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            if (homepageComponentDestroyed) return;
            const visibleSectionId = showRootComponentSection
                ? ROOT_COMPONENT_SECTION_ID
                : (activeComponentSectionId || ROOT_COMPONENT_SECTION_ID);
            const visibleContainer = getComponentSectionContainer(visibleSectionId);
            if (visibleContainer) {
                activateComponentSectionContainer(visibleSectionId);
                const layoutNumber = visibleSectionId === ROOT_COMPONENT_SECTION_ID
                    ? widgetLayoutNumber
                    : (sectionWidgetLayoutNumbers.get(visibleSectionId) ?? widgetLayoutNumber);
                const gap = visibleSectionId === ROOT_COMPONENT_SECTION_ID
                    ? widgetGap
                    : (sectionWidgetGaps.get(visibleSectionId) ?? widgetGap);
                const gridApplied = updateCustomGridMetricsForContainer(visibleContainer, layoutNumber, gap);
                if (gridApplied) {
                    initialWidgetGridReady = true;
                }
            }
        });
        if (homepageComponentDestroyed) return;
        if (!initialWidgetGridReady) {
            throw new Error("主页组件网格尚未完成首轮校准，拒绝提前显示主页");
        }

        startupTrace.checkpoint("widget-grid-ready");
        updateInitialLoadProgress(94, "正在完成主题绘制…");
        await revealInitializedHomepage();
        if (homepageComponentDestroyed) return;
        startDeferredHomepageImages?.();
        startDeferredHomepageImages = undefined;
        updateInitialLoadProgress(100, "主页已就绪");
        startupTrace.finish("homepage-visible");

        // 建立外部存储刷新调度器的可见性观察：Homepage 隐藏期间收到 Agent 写入时保留 pending，
        // 切回可见（clientWidth 从 0 变 > 0）后自动执行一次最新刷新。
        setupHomepageVisibilityObserver();
        tryOpenHomepageOperationGuide();

        // 注意：此时不立即记录已应用签名，因为后续 restoreLayout 可能还会写盘
        // 签名基线将在 restoreLayout 完成后统一记录

        // 不再启动前台同步轮询，避免切换软件/放后台/可见性变化时误刷新主页

        await tick();
        if (homepageComponentDestroyed) return;

        // 页面加载完成后初始化拖拽
        if (document.readyState === "complete") {
            initBannerDrag();
        } else {
            window.addEventListener("load", onWindowLoad);
        }

        // 配置加载完成后初始化特效和事件监听
        document.addEventListener("click", handleClickEffect);

        // 视觉特效不影响主页可用性，避免与首屏绘制争抢主线程。
        cancelDeferredHomepageEffects = scheduleIdleTask(() => {
            cancelDeferredHomepageEffects = null;
            if (homepageComponentDestroyed || homepageInitialLoadState !== "ready") return;
            startFallingEffects();
            applyMouseEffectsConfig();
            startupTrace.checkpoint("deferred-effects-ready");
        }, { timeout: 900 });
        } catch (error) {
            bannerImageUpdater.cancel();
            backgroundImageUpdater.cancel();
            startDeferredHomepageImages = undefined;
            console.error("[Homepage] 初始主页恢复失败", error);
            startupTrace.finish("failed");
            if (!homepageComponentDestroyed) {
                homepageInitialLoadState = "error";
                if (error instanceof DeviceViewAccessBlockedError) {
                    homepageInitialLoadDetail = error.safeMessage;
                } else {
                    homepageInitialLoadDetail = "主页初始化失败，请刷新页面重试。如问题持续，请检查设备视图数据目录。";
                }
            }
        } finally {
            readScope.close();
            if (homepageOpenReadScope === readScope) homepageOpenReadScope = undefined;
            if (homepageStartupSyncAbort === startupAbort) homepageStartupSyncAbort = undefined;
        }
    });

    onDestroy(() => {
        homepageComponentDestroyed = true;
        finishHomepageLayoutEdit(false);
        homepageStartupSyncAbort?.abort();
        homepageOpenReadScope?.close();
        bannerImageUpdater.cancel();
        backgroundImageUpdater.cancel();
        startDeferredHomepageImages = undefined;
        homepageOperationGuide.destroy();
        homepageThemeTransition?.trace.finish("destroyed");
        activeSectionPersistenceRequestId += 1;
        cancelDeferredHomepageEffects?.();
        cancelDeferredHomepageEffects = null;

        for (const observer of sectionResizeObservers.values()) {
            try {
                observer.disconnect();
            } catch {
                // 忽略断开错误
            }
        }
        sectionResizeObservers.clear();
        sectionInfrastructureContainers.clear();

        if (destroyBannerDrag) {
            destroyBannerDrag.destroy();
            destroyBannerDrag = null;
        }
        cleanupFallingEffects();
        window.removeEventListener("load", onWindowLoad);
        window.removeEventListener(
            "homepage-advanced-ready",
            handleAdvancedReady,
        );
        window.removeEventListener(
            "homepage-advanced-unavailable",
            handleAdvancedUnavailable,
        );
        window.removeEventListener("homepage-settings-saved", handleHomepageSettingsSaved);
        window.removeEventListener("homepage-theme-preview", handleHomepageThemePreview);
        window.removeEventListener(HOMEPAGE_AGENT_STORAGE_CHANGED_EVENT, handleAgentStorageChanged as EventListener);
        window.removeEventListener("siyuan-homepage:tab-before-destroy", handleHomepageTabBeforeDestroy);
        teardownHomepageVisibilityObserver();
        window.removeEventListener(STAT_INDEX_UPDATED_EVENT, handleStatIndexUpdated);
        window.removeEventListener("homepage-template-layout-changed", handleTemplateLayoutChanged);
        window.removeEventListener(
            "homepage-component-section-layout-invalidated",
            handleComponentSectionLayoutInvalidated as EventListener,
        );
        window.removeEventListener(
            "homepage-widget-section-moved",
            handleWidgetSectionMoved as EventListener,
        );
        document.removeEventListener("click", handleClickEffect);
        cleanupMouseEffects();
        cleanupHomepageBackgroundImageStyle();
        abortStatusAiRequest();

        // 仅销毁当前实例登记的直接子组件和 preserved 元素；同一 HTMLElement 只销毁一次。
        const widgetElementsToDestroy = new Set(
            enumerateHomepageWidgetElements(getCurrentHomepageDomScope()).elements,
        );
        widgetElementsToDestroy.forEach((element) => {
            const instance = (element as any).__widgetBlockInstance;
            try {
                instance?.destroy?.();
            } catch {
                // 忽略销毁错误
            }
        });
        preservedWidgetElements.clear();
        componentSectionContainers.clear();
        sectionRuntimeStates.clear();
        componentSectionRestoreInFlight.clear();
    });

    // 监听 widgetLayoutNumber / widgetGap 变化，更新格子尺寸。
    // 仅在真实布局设置已解析且初始网格准备完成后才应用；默认值阶段不污染可见容器。
    $effect(() => {
        widgetLayoutNumber;
        widgetGap;
        themeResolution.effectiveThemeId;
        if (!homepageConfigLoaded || !initialWidgetGridReady) return;
        tick().then(() => {
            if (homepageComponentDestroyed) return;
            updateCustomGridMetrics();
        });
    });

    // 光标样式监听
    run(() => {
        applyMouseEffectsConfig();
    });

    run(() => {
        applyBackgroundImageStyle();
    });

    type HomepageUpdateMode = "initial-load" | "config-refresh" | "explicit-storage-refresh";

    // 更新加载主页配置
    async function updateHomepage(mode: HomepageUpdateMode, readScope?: HomepageReadScope) {
        if (!readScope) homepageOpenReadScope?.invalidate();
        const currentVersion = ++updateHomepageVersion;
        bannerImageUpdater.cancel();
        backgroundImageUpdater.cancel();
        startDeferredHomepageImages = undefined;
        const previousStatusAiConfigSignature = getStatusAiConfigSignature();
        const context = getCurrentDeviceViewContext(plugin, "desktop-homepage");
        const coordinated = await readCoordinatedSnapshotForContext(context, readScope);
        const config = normalizeHomepageConfigData(
            deriveDesktopHomepageConfig(coordinated.layout.layout, coordinated.view.config, context.scopeId),
        );
        const nextAdvanced = getAdvancedEnabled();
        const nextComponentSections = deriveDesktopHomepageSectionsFromLayout(coordinated.layout.layout, context.scopeId);
        const nextEffectiveSectionsEnabled = isComponentSectionsEffective(
            {
                componentSectionsEnabled: config.componentSectionsEnabled,
                componentSections: nextComponentSections,
            },
            nextAdvanced,
        );
        const profile = coordinated.layout.layout.profiles?.[context.scopeId];
        const storedActiveSectionId = profile?.activeSectionId;
        const localActiveStillValid = Boolean(
            activeComponentSectionId
            && nextComponentSections.some((section) => section.id === activeComponentSectionId),
        );
        const nextActiveSectionId = (
            mode === "config-refresh" && localActiveStillValid
                ? activeComponentSectionId
                : getSafeActiveComponentSectionId(storedActiveSectionId, nextComponentSections)
        );
        const rootLayoutSettings = resolveEffectiveWidgetLayoutSettings(
            coordinated.layout.layout,
            context.scopeId,
            { sectionsEnabled: false, sectionId: null },
        );
        const nextSectionLayoutSettings = nextEffectiveSectionsEnabled && nextActiveSectionId
            ? resolveEffectiveWidgetLayoutSettings(
                coordinated.layout.layout,
                context.scopeId,
                { sectionsEnabled: true, sectionId: nextActiveSectionId },
            )
            : null;
        const globalOrder = normalizeLayoutItems(profile?.order || coordinated.layout.layout.order);

        // 读取 manifest 获取分栏级 unresolved 列表，只对可渲染的 ID 执行双重稳定读取。
        const manifest = await readDeviceViewManifest(context, readScope);
        if (!manifest) throw new Error("当前桌面主页 manifest 缺失，无法刷新主页");
        const unresolvedLegacyWidgetIds = new Set(manifest.migration?.unresolvedLegacyWidgetIds ?? []);
        const initialSectionIdentity = nextEffectiveSectionsEnabled && nextActiveSectionId
            ? computeSectionIdentity(
                nextActiveSectionId,
                coordinated.layout.layout,
                context,
                unresolvedLegacyWidgetIds,
                nextComponentSections.map((section) => section.id),
                nextSectionLayoutSettings?.widgetLayoutNumber,
                nextSectionLayoutSettings?.widgetGap,
            )
            : null;
        const targetWidgetIds = initialSectionIdentity?.declaredWidgetIds
            ?? globalOrder.map((item) => item.id);
        if (!initialSectionIdentity && new Set(targetWidgetIds).size !== targetWidgetIds.length) {
            throw new Error("当前主页目标组件列表包含重复实例 ID");
        }
        const targetRenderableWidgetIds = initialSectionIdentity?.renderableWidgetIds
            ?? targetWidgetIds.filter((id) => !unresolvedLegacyWidgetIds.has(id));
        const currentSectionUnresolvedWidgetIds = initialSectionIdentity?.unresolvedWidgetIds
            ?? targetWidgetIds.filter((id) => unresolvedLegacyWidgetIds.has(id));

        // UI 切换前完成所有目标组件的严格读取，并复核协调快照与组件 revision/语义均未变化。
        // 只读取缺失或实际不健康的 renderable IDs；健康实例既不重读配置，也不重新 mount。
        const currentDom = enumerateHomepageWidgetElements(getCurrentHomepageDomScope());
        if (currentDom.ownershipErrors.length > 0) throw new Error(currentDom.ownershipErrors[0]);
        const duplicateCurrentWidget = Array.from(currentDom.elementsById.entries())
            .find(([, elements]) => elements.length > 1);
        if (duplicateCurrentWidget) {
            throw new Error(`当前主页存在重复组件实例 ${duplicateCurrentWidget[0]}`);
        }
        const staleCleanup = cleanupStalePreservedWidgetEntries(currentDom, preservedWidgetElements);
        if ("reason" in staleCleanup) throw new Error(staleCleanup.reason);
        const widgetIdsNeedingRead = targetRenderableWidgetIds.filter((widgetId) => {
            const matches = currentDom.elementsById.get(widgetId) ?? [];
            return (
                matches.length !== 1
                || (matches[0] as any).__widgetBlockInstance?.hasMountedContent?.() !== true
            );
        });
        const initialWidgetDocuments = new Map<string, Awaited<ReturnType<typeof readWidgetInstanceDocument>>>();
        const initialReadResults = await mapWithConcurrency(widgetIdsNeedingRead, 4, async (widgetId) => {
            const document = await readWidgetInstanceDocument(context, widgetId, readScope);
            if (!document) throw new Error(`主页组件 ${widgetId} 配置明确缺失，拒绝切换当前健康主页`);
            return [widgetId, document] as const;
        });
        for (const [widgetId, document] of initialReadResults) {
            initialWidgetDocuments.set(widgetId, document);
        }
        readScope?.assertCurrent();
        readScope?.forget(getSurfaceLayoutPath(context));
        readScope?.forget(getSurfaceViewPath(context));
        readScope?.forget(getSurfaceManifestPath(context));
        const [coordinatedRecheck, manifestRecheck] = await Promise.all([
            readCoordinatedSnapshotForContext(context, readScope),
            readScope ? readDeviceViewManifest(context, readScope) : Promise.resolve(manifest),
        ]);
        if (
            coordinatedRecheck.layout.revision !== coordinated.layout.revision
            || !hasSameJsonSemantic(coordinatedRecheck.layout.layout, coordinated.layout.layout)
            || !hasSameJsonSemantic(manifestRecheck, manifest)
            || coordinatedRecheck.view?.revision !== coordinated.view.revision
            || !hasSameJsonSemantic(coordinatedRecheck.view?.config, coordinated.view.config)
        ) {
            throw new Error("主页协调快照在 UI 切换前发生变化，已保留当前健康主页");
        }
        if (!readScope) await mapWithConcurrency(Array.from(initialWidgetDocuments), 4, async ([widgetId, initialDocument]) => {
            const currentDocument = await readWidgetInstanceDocument(context, widgetId);
            if (
                !currentDocument
                || !initialDocument
                || currentDocument.revision !== initialDocument.revision
                || !hasSameJsonSemantic(currentDocument.config, initialDocument.config)
            ) {
                throw new Error(`主页组件 ${widgetId} 在 UI 切换前发生变化，已保留当前健康主页`);
            }
        });

        readScope?.assertCurrent();

        // 丢弃过期请求结果
        if (currentVersion !== updateHomepageVersion) return;

        const previousRuntimeState = {
            advanced,
            componentSectionsEnabled,
            componentSections: snapshotComponentSectionsForRuntime(componentSections),
            componentSectionsNavAlign,
            activeComponentSectionId,
            requestedComponentSectionId,
            preparingComponentSectionId,
            widgetLayoutNumber,
            widgetGap,
            sectionWidgetLayoutNumbers: new SvelteMap(Array.from(sectionWidgetLayoutNumbers.entries())),
            sectionWidgetGaps: new SvelteMap(Array.from(sectionWidgetGaps.entries())),
            sectionRuntimeStates: new SvelteMap(Array.from(sectionRuntimeStates.entries()).map(
                ([sectionId, state]) => [sectionId, {
                    ...state,
                    declaredWidgetIds: [...state.declaredWidgetIds],
                    expectedIds: [...state.expectedIds],
                    failedWidgetIds: [...state.failedWidgetIds],
                    unresolvedWidgetIds: [...state.unresolvedWidgetIds],
                }],
            )),
        };
        const previousVisibleSectionId = showRootComponentSection
            ? ROOT_COMPONENT_SECTION_ID
            : (activeComponentSectionId || ROOT_COMPONENT_SECTION_ID);
        const previousContainer = getComponentSectionContainer(previousVisibleSectionId);
        const previousCompleteSnapshot = captureCompleteContainerSnapshot(previousContainer);

        try {
            preserveMountedWidgetsOnNextContainerDestroy = true;
            // 保存切换前状态用于 config-refresh 规则判断。
            const previousActive = activeComponentSectionId;
            const previousRequested = requestedComponentSectionId;
            const wasSwitching = String(requestedComponentSectionId ?? "") !== String(activeComponentSectionId ?? "");
            advanced = nextAdvanced;
            applyHomepageAppearancePreference(config.homepageAppearance, nextAdvanced);
            componentSectionsEnabled = config.componentSectionsEnabled;
            componentSections = nextComponentSections;
            componentSectionsNavAlign = normalizeComponentSectionsNavAlign(config.componentSectionsNavAlign);
            activeComponentSectionId = nextActiveSectionId;
            if (mode === "initial-load") {
                // 冷启动已经解析出真实活动分区时立即同步导航状态；
                // 不依赖后续组件恢复或横幅等非分区配置流程才能显示当前态。
                requestedComponentSectionId = nextActiveSectionId;
                preparingComponentSectionId = undefined;
            }
            // config-refresh 规则：
            // 1. requested 已不在新分栏集合 → 回退到 nextActive。
            // 2. 没有进行中切换 → 同步 nextActive。
            // 3. 有效的用户切换目标不得被覆盖。
            if (mode !== "initial-load") {
                const validIds = new Set(nextComponentSections.map((s) => s.id));
                if (previousRequested && !validIds.has(previousRequested)) {
                    requestedComponentSectionId = nextActiveSectionId;
                    preparingComponentSectionId = undefined;
                } else if (!wasSwitching && previousActive === previousRequested) {
                    requestedComponentSectionId = nextActiveSectionId;
                }
            }
            widgetLayoutNumber = rootLayoutSettings.widgetLayoutNumber;
            widgetGap = rootLayoutSettings.widgetGap;
            if (mode === "initial-load") {
                sectionWidgetLayoutNumbers = new SvelteMap();
                sectionWidgetGaps = new SvelteMap();
                sectionRuntimeStates = new SvelteMap();
            }
            const validSectionIdSet = new Set(nextComponentSections.map((section) => section.id));
            for (const sectionId of [...sectionRuntimeStates.keys()]) {
                if (sectionId && !validSectionIdSet.has(sectionId)) sectionRuntimeStates.delete(sectionId);
            }
            for (const sectionId of [...sectionWidgetLayoutNumbers.keys()]) {
                if (!validSectionIdSet.has(sectionId)) sectionWidgetLayoutNumbers.delete(sectionId);
            }
            for (const sectionId of [...sectionWidgetGaps.keys()]) {
                if (!validSectionIdSet.has(sectionId)) sectionWidgetGaps.delete(sectionId);
            }
            if (nextSectionLayoutSettings && nextActiveSectionId) {
                sectionWidgetLayoutNumbers.set(nextActiveSectionId, nextSectionLayoutSettings.widgetLayoutNumber);
                sectionWidgetGaps.set(nextActiveSectionId, nextSectionLayoutSettings.widgetGap);
            }
            await tick();
            preserveMountedWidgetsOnNextContainerDestroy = false;
            if (currentVersion !== updateHomepageVersion) return;

            const targetSectionId = nextEffectiveSectionsEnabled && nextActiveSectionId
                ? nextActiveSectionId
                : ROOT_COMPONENT_SECTION_ID;
            const targetContainer = getComponentSectionContainer(targetSectionId);
            if (!targetContainer) throw new Error("目标主页组件容器尚未建立");

            // 初始恢复前保证目标容器基础设施和精确网格已提交。
            // 无条件调用 activate 确保 ResizeObserver 已建立，不依赖 ?? 短路。
            activateComponentSectionContainer(targetSectionId);
            const mountable = await waitForContainerMountable(targetContainer);
            if (homepageComponentDestroyed || currentVersion !== updateHomepageVersion) return;
            if (!mountable) throw new Error("目标主页组件容器宽度暂不可用");

            const targetEffectiveColumns = initialSectionIdentity?.effectiveColumns ?? rootLayoutSettings.widgetLayoutNumber;
            const targetEffectiveGap = initialSectionIdentity?.effectiveGap ?? rootLayoutSettings.widgetGap;
            sectionWidgetLayoutNumbers.set(targetSectionId, targetEffectiveColumns);
            sectionWidgetGaps.set(targetSectionId, targetEffectiveGap);
            const gridApplied = updateCustomGridMetricsForContainer(
                targetContainer,
                targetEffectiveColumns,
                targetEffectiveGap,
            );
            if (!gridApplied) throw new Error("目标主页组件容器网格参数应用失败");

            // 只有满足全部严格条件时才允许“已确认的合法空布局”清空：
            // - 仅 explicit-storage-refresh（Agent 外部写入已事务提交并写后验证）；
            // - 真实 targetWidgetIds / targetRenderableWidgetIds 均为空；
            // - manifest unresolved 当前也不要求渲染任何组件；
            // - 上方已通过布局一致性校验，且 coordinated recheck 与第一次读取完全一致。
            // initial-load / config-refresh 一律为 false，普通分栏切换保持现有 empty section 逻辑。
            const confirmedEmptyLayout = shouldConfirmEmptyLayout({
                mode,
                targetWidgetCount: targetWidgetIds.length,
                targetRenderableWidgetCount: targetRenderableWidgetIds.length,
                currentSectionUnresolvedWidgetCount: currentSectionUnresolvedWidgetIds.length,
            });

            const restored = await restoreComponentSectionWithRetry(targetSectionId, {
                force: true,
                fixedContext: context,
                readScope,
                expectedLayoutRevision: coordinated.layout.revision,
                expectedWidgetIds: targetRenderableWidgetIds,
                expectedDeclaredWidgetIds: targetWidgetIds,
                sectionContentSignature: initialSectionIdentity?.sectionContentSignature ?? "",
                effectiveColumns: initialSectionIdentity?.effectiveColumns ?? rootLayoutSettings.widgetLayoutNumber,
                effectiveGap: initialSectionIdentity?.effectiveGap ?? rootLayoutSettings.widgetGap,
                identityResolved: initialSectionIdentity !== null,
                confirmedEmptyLayout,
            });
            // 恢复验证：任何 renderable 组件缺失或顺序错误都视为恢复失败。
            // 仅存在明确 manifest unresolved 历史组件时允许 degraded。
            const restoredIds = getStructuralRestoreExpectedIds(targetContainer);
            const restoredRenderableIds = (restoredIds ?? []).filter((id) => !unresolvedLegacyWidgetIds.has(id));
            const renderableStructureComplete = (
                restored.status !== "fatal"
                && restoredIds !== null
                && restoredRenderableIds.length === targetRenderableWidgetIds.length
                && targetRenderableWidgetIds.every((id, index) => restoredRenderableIds[index] === id)
            );
            if (!renderableStructureComplete) {
                if (restored.failureKind === "read-snapshot-invalidated") throw new HomepageReadScopeInvalidatedError();
                throw new Error("目标主页组件未完整恢复");
            }
            // renderable 结构完整 + 仅存在 unresolved → degraded，不标记 stale。
            if (currentSectionUnresolvedWidgetIds.length > 0 && restored.failedWidgetIds.length === 0) {
                // 保持现有 runtime 状态的 degraded 标记；后续切回可直接复用健康结构。
            }
        } catch (error) {
            preserveMountedWidgetsOnNextContainerDestroy = true;
            advanced = previousRuntimeState.advanced;
            componentSectionsEnabled = previousRuntimeState.componentSectionsEnabled;
            componentSections = previousRuntimeState.componentSections;
            componentSectionsNavAlign = previousRuntimeState.componentSectionsNavAlign;
            activeComponentSectionId = previousRuntimeState.activeComponentSectionId;
            requestedComponentSectionId = previousRuntimeState.requestedComponentSectionId;
            preparingComponentSectionId = previousRuntimeState.preparingComponentSectionId;
            widgetLayoutNumber = previousRuntimeState.widgetLayoutNumber;
            widgetGap = previousRuntimeState.widgetGap;
            sectionWidgetLayoutNumbers = previousRuntimeState.sectionWidgetLayoutNumbers;
            sectionWidgetGaps = previousRuntimeState.sectionWidgetGaps;
            sectionRuntimeStates = previousRuntimeState.sectionRuntimeStates;
            try {
                const rollbackContainer = await waitForRegisteredConnectedContainer(previousVisibleSectionId);
                if (!rollbackContainer || !previousCompleteSnapshot) {
                    if (rollbackContainer) {
                        rollbackContainer.dataset.layoutRestoreState = "incomplete";
                        markSectionRuntimeState(previousVisibleSectionId, "failed");
                    }
                    throw new Error("上一次主页不是可确认的完整基线，无法宣称回滚成功");
                }

                const rolledBack = restoreHomepageWidgetDomSnapshot(
                    previousCompleteSnapshot.domSnapshot,
                    getCurrentHomepageDomScope(rollbackContainer),
                );
                if ("reason" in rolledBack) throw new Error(rolledBack.reason);
                rollbackContainer.dataset.layoutExpectedWidgetIds = JSON.stringify(previousCompleteSnapshot.expectedIds);
                rollbackContainer.dataset.layoutUnresolvedWidgetIds = JSON.stringify(
                    previousCompleteSnapshot.runtimeState.unresolvedWidgetIds,
                );
                rollbackContainer.dataset.layoutRestoreState = previousCompleteSnapshot.runtimeState.status;
                setSectionRuntimeState(previousVisibleSectionId, previousCompleteSnapshot.runtimeState);
                setupContainerInfrastructure(rollbackContainer, previousVisibleSectionId);
                updateCustomGridMetricsForContainer(
                    rollbackContainer,
                    previousVisibleSectionId === ROOT_COMPONENT_SECTION_ID
                        ? previousRuntimeState.widgetLayoutNumber
                        : (previousRuntimeState.sectionWidgetLayoutNumbers.get(previousVisibleSectionId)
                            ?? previousRuntimeState.widgetLayoutNumber),
                    previousVisibleSectionId === ROOT_COMPONENT_SECTION_ID
                        ? previousRuntimeState.widgetGap
                        : (previousRuntimeState.sectionWidgetGaps.get(previousVisibleSectionId)
                            ?? previousRuntimeState.widgetGap),
                );
            } catch (rollbackError) {
                console.warn("[Homepage] 主页恢复回滚未完整完成，已保留可用组件元素", rollbackError);
                const fallbackContainer = getComponentSectionContainer(previousVisibleSectionId);
                if (fallbackContainer?.isConnected && previousCompleteSnapshot) {
                    const fallbackSafe = previousCompleteSnapshot.elements.every((element) => {
                        const preserved = preservedWidgetElements.get(element.id);
                        const sameIdChildren = getDirectWidgetElements(fallbackContainer)
                            .filter((child) => child.id === element.id);
                        return (
                            (preserved === undefined || preserved === element)
                            && sameIdChildren.every((child) => child === element)
                            && (element as any).__widgetBlockInstance?.hasMountedContent?.() === true
                        );
                    });
                    if (fallbackSafe) {
                        for (const element of previousCompleteSnapshot.elements) {
                            fallbackContainer.appendChild(element);
                            const cleared = clearPreservedWidgetElementAfterAppend(element, preservedWidgetElements);
                            if ("reason" in cleared) break;
                        }
                    }
                    fallbackContainer.dataset.layoutRestoreState = "failed";
                    markSectionRuntimeState(previousVisibleSectionId, "failed");
                }
                if (
                    error instanceof HomepageReadScopeInvalidatedError
                    && (previousCompleteSnapshot || (fallbackContainer && getContainerWidgetIds(fallbackContainer).length > 0))
                ) throw rollbackError;
            } finally {
                preserveMountedWidgetsOnNextContainerDestroy = false;
            }
            throw error;
        } finally {
            preserveMountedWidgetsOnNextContainerDestroy = false;
        }
        if (currentVersion !== updateHomepageVersion) return;

        // 配置状态与主题展示能力分离，避免隐藏 Banner 的主题污染用户开关。
        bannerEnabled = config.bannerEnabled;

        showIcon.set(config.showIcon);
        // 标题区域配置
        tempTitleIconEmoji = config.TitleIconEmoji;
        tempTitleIconImage = config.TitleIconImage;
        titleIconType = config.titleIconType;
        pageTitle = config.customTitle;
        homepageTopLayout = advanced ? config.homepageTopLayout : { ...DEFAULT_HOMEPAGE_TOP_LAYOUT };
        quickButtonStyle = advanced ? config.quickButtonStyle : DEFAULT_QUICK_BUTTON_STYLE;
        bannerTitleColor = advanced ? config.bannerTitleColor : DEFAULT_BANNER_INTEGRATED_COLOR;
        bannerStatusColor = advanced ? config.bannerStatusColor : DEFAULT_BANNER_INTEGRATED_COLOR;
        bannerButtonColor = advanced ? config.bannerButtonColor : DEFAULT_BANNER_INTEGRATED_COLOR;
        bannerGlassEnabled = advanced && config.bannerGlassEnabled;
        bannerGlassColorMode = advanced ? config.bannerGlassColorMode : DEFAULT_BANNER_GLASS_COLOR_MODE;
        bannerGlassColor = advanced ? config.bannerGlassColor : DEFAULT_BANNER_GLASS_COLOR;
        bannerGlassOpacity = advanced ? config.bannerGlassOpacity : DEFAULT_BANNER_GLASS_OPACITY;
        bannerGlassBlur = advanced ? config.bannerGlassBlur : DEFAULT_BANNER_GLASS_BLUR;
        tempTitleIconStyle = config.tempTitleIconStyle;

        statsInfoText = config.statsInfoText;
        statusTextMode = normalizeHomepageStatusTextMode(config.statusTextMode);
        statusAiPrompt = normalizeStatusAiPrompt(config.statusAiPrompt);
        statusAiMaxChars = normalizeStatusAiMaxChars(config.statusAiMaxChars);
        statusAiProviderId = normalizeStatusAiModelId(config.statusAiProviderId);
        statusAiModelId = normalizeStatusAiModelId(config.statusAiModelId);
        statusAiThinkingEnabled = normalizeStatusAiThinkingEnabled(config.statusAiThinkingEnabled);
        statusAiStatKeys = normalizeStatusAiStatKeys(config.statusAiStatKeys);
        if (previousStatusAiConfigSignature !== getStatusAiConfigSignature()) {
            invalidateStatusAiCache();
        }
        homepageConfigLoaded = true;

        // 页脚配置
        footerEnabled = config.footerEnabled;
        footerContent = config.footerContent;

        // 鼠标特效配置
        mouseIcon = config.mouseIcon;
        MouseTrailEnabled = config.MouseTrailEnabled;
        mouseGlobalEnabled = config.mouseGlobalEnabled;
        ClickEffectEnabled = config.ClickEffectEnabled;
        ClickEffectContent = config.ClickEffectContent;
        FallEffectsEnabled = config.FallEffectsEnabled;
        GlobalFallingEffectsEnabled = config.GlobalFallingEffectsEnabled;
        FallingIcon = config.FallingIcon;
        FallingDensity = config.FallingDensity;
        FallingSpeed = config.FallingSpeed;
        backgroundImageEnabled = advanced && config.backgroundImageEnabled;
        backgroundImageGlobalEnabled = advanced && config.backgroundImageGlobalEnabled;
        backgroundImageOpacity = advanced ? config.backgroundImageOpacity : DEFAULT_BACKGROUND_IMAGE_OPACITY;
        backgroundImageBlur = advanced ? config.backgroundImageBlur : DEFAULT_BACKGROUND_IMAGE_BLUR;

        // 按钮列表
        buttonsList = resolveButtonsList(config);

        if (homepageComponentDestroyed || currentVersion !== updateHomepageVersion) return;
        bannerHeight = config.bannerHeight;
        const bannerPlan = planHomepageBannerImage(config, getAdvancedEnabled());
        reserveBannerHeight = bannerPlan.reserveHeight;
        const startBanner = bannerImageUpdater.prepare(bannerPlan, (result) => {
            bannerImgSrc = result.bannerImgSrc;
            bannerFallbackReason = result.fallbackReason;
            bannerEmptyReason = result.emptyReason;
        });
        const startBackground = backgroundImageUpdater.prepare(
            planHomepageBackgroundImage(config, getAdvancedEnabled()),
            (result) => { backgroundImageSrc = result.backgroundImageSrc; },
        );
        startDeferredHomepageImages = () => {
            startBanner();
            startBackground();
        };
        if (homepageInitialLoadState === "ready") {
            startDeferredHomepageImages();
            startDeferredHomepageImages = undefined;
        }
    }

    // 格式化状态语言，将变量替换为统计信息（异步处理）
    let formattedStatsInfoText = $state("");
    let statusAiCacheKey = "";
    let statusAiCachedText = "";
    let statusAiAbortController: AbortController | null = null;

    function setStatusAiRuntimeState(state: HomepageStatusAiRuntimeState, _message = ""): void {
        statusAiRuntimeState = state;
    }

    function getHomepageStatusAiFailureText(reason: "not_premium" | "no_model" | "model_error" | "empty_output" | "aborted" | "unknown"): string {
        if (reason === "not_premium") return t("shell.status.requiresPremium");
        if (reason === "no_model") return t("shell.status.noModel");
        if (reason === "aborted") return t("shell.status.cancelled");
        if (reason === "empty_output") return t("shell.status.empty");
        return t("shell.status.modelFailed");
    }

    function setVisibleStatusTextError(message: string): void {
        statusAiVisibleErrorMessage = message;
        formattedStatsInfoText = message;
    }

    function getStatusAiConfigSignature(): string {
        return JSON.stringify(getHomepageStatusAiConfig());
    }

    function invalidateStatusAiCache(): void {
        statusAiCacheKey = "";
        statusAiCachedText = "";
        abortStatusAiRequest();
    }

    async function formatCustomStatsInfoText(template: string): Promise<string> {
        if (!template) return "";

        const localizedDefault = language === "en" && template === DEFAULT_STATS_INFO_TEXT;
        let result = localizedDefault ? t("shell.status.default") : template;

        // 这两种写法仍存在于当前版本已保存的主页配置中，先统一到现行统计键再加载数据。
        result = result
            .replace(/\{\{notesCount\}\}/g, "{{blocksCount}}")
            .replace(/\{\{DocsCount\}\}/g, "{{docsCount}}");

        const requested = HOMEPAGE_STATUS_STAT_DEFINITIONS.filter((item) => result.includes(`{{${item.key}}}`));
        const values = await Promise.all(requested.map(async (item) => [item.key, await loadStatsDataResult(item.key, plugin)] as const));
        for (const [key, value] of values) {
            let display = t("shell.status.noData");
            if (value.status === "ok" && value.value !== null) {
                display = localizedDefault && typeof value.value === "number" ? number(value.value) : String(value.value);
                if (localizedDefault && key === "startDate") {
                    const parts = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/.exec(display);
                    if (parts) display = date(new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])), { dateStyle: "medium" });
                }
            }
            result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), () => display);
        }

        // 处理 $...$ 表达式（异步）
        const durationRegex = /\$\$(.*?)\$\$/g;
        let match;
        const matches = [];
        while ((match = durationRegex.exec(result)) !== null) {
            matches.push({ full: match[0], expr: match[1].trim() });
        }

        for (const { full, expr } of matches) {
            const replacement =
                (await parseDurationExpression(expr, plugin)) || "";
            result = result.replace(full, replacement);
        }

        return result;
    }

    function getHomepageStatusAiConfig(): HomepageStatusAiConfig {
        return {
            prompt: statusAiPrompt,
            maxChars: statusAiMaxChars,
            providerId: statusAiProviderId,
            modelId: statusAiModelId,
            thinkingEnabled: statusAiThinkingEnabled,
            statKeys: statusAiStatKeys,
        };
    }

    function abortStatusAiRequest(): void {
        if (statusAiAbortController) {
            statusAiAbortController.abort();
            statusAiAbortController = null;
        }
    }

    async function updateDisplayedStatsInfoText(options: { forceRefresh?: boolean } = {}) {
        const currentVersion = ++updateStatsVersion;
        abortStatusAiRequest();

        if (options.forceRefresh) {
            statusAiCacheKey = "";
            statusAiCachedText = "";
        }

        if (statusTextMode === "ai" && !advanced) {
            setStatusAiRuntimeState("no_premium");
            setVisibleStatusTextError(getHomepageStatusAiFailureText("not_premium"));
            return;
        }

        await prepareHomepageStatistics(plugin);

        if (statusTextMode !== "ai") {
            setStatusAiRuntimeState("disabled");
            statusAiVisibleErrorMessage = "";
            const customText = await formatCustomStatsInfoText(statsInfoText);
            if (currentVersion !== updateStatsVersion) return;
            formattedStatsInfoText = customText;
            return;
        }

        statusAiVisibleErrorMessage = "";
        formattedStatsInfoText = t("shell.status.loading");
        setStatusAiRuntimeState("generating");

        if (!advanced) {
            setStatusAiRuntimeState("no_premium");
            setVisibleStatusTextError(getHomepageStatusAiFailureText("not_premium"));
            return;
        }

        const aiConfig = getHomepageStatusAiConfig();
        if (!aiConfig.providerId || !aiConfig.modelId) {
            setStatusAiRuntimeState("no_model");
            setVisibleStatusTextError(getHomepageStatusAiFailureText("no_model"));
            return;
        }

        const abortController = new AbortController();
        statusAiAbortController = abortController;

        try {
            const facts = await loadHomepageStatusFacts(plugin, aiConfig.statKeys);
            if (currentVersion !== updateStatsVersion || abortController.signal.aborted) {
                return;
            }

            const cacheKey = buildHomepageStatusAiCacheKey(aiConfig, facts);
            if (!options.forceRefresh && cacheKey === statusAiCacheKey && statusAiCachedText) {
                formattedStatsInfoText = statusAiCachedText;
                setStatusAiRuntimeState("success", "命中缓存");
                return;
            }

            const result = await generateHomepageStatusText({
                plugin,
                config: aiConfig,
                facts,
                abortSignal: abortController.signal,
            });

            if (currentVersion !== updateStatsVersion || abortController.signal.aborted) {
                return;
            }

            if (result.ok === false) {
                const reason = result.reason;
                if (reason === "aborted") {
                    setStatusAiRuntimeState("aborted");
                    setVisibleStatusTextError(getHomepageStatusAiFailureText("aborted"));
                } else {
                    setStatusAiRuntimeState(reason === "no_model" ? "no_model" : reason === "not_premium" ? "no_premium" : "failed");
                    setVisibleStatusTextError(getHomepageStatusAiFailureText(reason));
                }
                return;
            }

            statusAiCacheKey = result.cacheKey;
            statusAiCachedText = result.text;
            formattedStatsInfoText = result.text;
            setStatusAiRuntimeState("success");
        } catch {
            if (!abortController.signal.aborted) {
                setStatusAiRuntimeState("failed");
                setVisibleStatusTextError(getHomepageStatusAiFailureText("unknown"));
            }
        } finally {
            if (statusAiAbortController === abortController) {
                statusAiAbortController = null;
            }
        }
    }

    async function refreshStatusText(): Promise<void> {
        if (isRefreshingStatusText) return;

        isRefreshingStatusText = true;
        try {
            invalidateStatusAiCache();
            await updateDisplayedStatsInfoText({ forceRefresh: true });
        } finally {
            isRefreshingStatusText = false;
        }
    }

    function handleStatIndexUpdated(): void {
        if (!homepageConfigLoaded || isRefreshingStatusText) return;
        invalidateStatusAiCache();
        void updateDisplayedStatsInfoText({ forceRefresh: statusTextMode === "ai" });
    }

    // 当状态语相关配置变化时更新显示文本
    run(() => {
        statsInfoText;
        statusTextMode;
        statusAiPrompt;
        statusAiMaxChars;
        statusAiProviderId;
        statusAiModelId;
        statusAiThinkingEnabled;
        statusAiStatKeys;
        advanced;
        homepageConfigLoaded;
        if (!homepageConfigLoaded) return;
        updateDisplayedStatsInfoText();
    });

    const homepageFooterModel = $derived(resolveHomepageFooterPresentation({
        advanced,
        footerEnabled,
        footerContent,
    }));
    const readyComponentWorkspace = $derived.by(() => {
        const sectionId = getCurrentComponentSectionId();
        const state = sectionId === undefined ? undefined : sectionRuntimeStates.get(sectionId);
        return initialWidgetGridReady && preparingComponentSectionId === undefined
            && state?.status === "ready" && state.structuralComplete;
    });
    const homepageQuickActionButtons = $derived(buttonsList.filter(
        (item) => !isHomepageContextOnlyAction(getButtonAction(item)),
    ));
    const homepageActionsModel = $derived(createHomepageActionsModel(
        homepageQuickActionButtons,
        (button) => invokeHomepageButton(button),
        t,
    ));
    const homepageSectionsModel = $derived({
        enabled: effectiveComponentSectionsEnabled,
        items: componentSections.map((section) => Object.freeze({
            id: section.id,
            name: section.name,
            active: section.id === navigationActiveComponentSectionId,
        })),
        navAlign: componentSectionsNavAlign,
        select: (sectionId: string) => handleComponentSectionSwitch(sectionId),
    });

    function setThemeBannerImageElement(element: HTMLImageElement | undefined): void {
        bannerImage = element;
        if (element) {
            requestAnimationFrame(() => initBannerDrag());
        } else {
            destroyBannerDrag?.destroy();
            destroyBannerDrag = null;
        }
    }

    async function resetThemeBannerPosition(): Promise<void> {
        destroyBannerDrag?.setPosition(0);
        await saveBannerDisplaySettings(plugin, { scrollTop: 0 });
    }

    const effectiveThemeAppearanceSettings = $derived(Object.freeze({
        ...homepageAppearance.themeSettings[themeResolution.effectiveThemeId],
    }));

    const showThemeBanner = $derived(supportsHomepageThemeBanner(themeResolution.definition) && bannerEnabled);
    const isBannerIntegrated = $derived(showThemeBanner && reserveBannerHeight && homepageTopLayout.bannerContent === "all");
    const displayedBannerHeight = $derived(
        bannerFallbackReason === "premium_required"
            ? PREMIUM_BANNER_FALLBACK_HEIGHT
            : reserveBannerHeight ? bannerHeight : EMPTY_BANNER_HEIGHT
    );

    const homepageThemeProps = $derived.by((): HomepageThemeProps => ({
        theme: Object.freeze({
            id: themeResolution.definition.id,
            name: getThemeDisplayName(themeResolution.definition, t),
            description: getThemeDisplayDescription(themeResolution.definition, t),
            version: themeResolution.definition.version,
            author: themeResolution.definition.author,
            access: themeResolution.definition.access,
            preview: themeResolution.definition.preview,
        }),
        identity: Object.freeze({
            title: pageTitle === DEFAULT_HOMEPAGE_TITLE ? t("shell.title.default") : pageTitle,
            showIcon: Boolean($showIcon),
            icon: Object.freeze({
                type: titleIconType,
                emoji: tempTitleIconEmoji,
                imageSrc: tempTitleIconImage ?? undefined,
                style: (tempTitleIconStyle === "round" || tempTitleIconStyle === "circle") ? tempTitleIconStyle : "square",
            }),
        }),
        banner: Object.freeze({
            enabled: showThemeBanner,
            imageSrc: bannerImgSrc,
            fallbackReason: bannerFallbackReason,
            emptyReason: bannerEmptyReason,
            height: displayedBannerHeight,
            integrated: isBannerIntegrated,
            glassEnabled: bannerGlassEnabled,
            glassColorMode: bannerGlassColorMode,
            glassColor: bannerGlassColor,
            glassOpacity: bannerGlassOpacity,
            glassBlur: bannerGlassBlur,
            setImageElement: setThemeBannerImageElement,
            resetPosition: resetThemeBannerPosition,
        }),
        status: Object.freeze({
            text: formattedStatsInfoText,
            mode: statusTextMode === "ai" ? "ai" : "custom",
            runtimeState: statusAiRuntimeState,
            refreshing: isRefreshingStatusText,
            errorMessage: statusAiVisibleErrorMessage || undefined,
            refresh: refreshStatusText,
        }),
        actions: homepageActionsModel,
        sections: homepageSectionsModel,
        footer: homepageFooterModel,
        regions: themeRegionFacade,
        appearance: Object.freeze({
            preferredThemeId: themeResolution.preferredThemeId,
            effectiveThemeId: themeResolution.effectiveThemeId,
            fallbackReason: themeResolution.fallbackReason,
            settings: effectiveThemeAppearanceSettings,
        }),
        topLayout: Object.freeze({
            ...homepageTopLayout,
            bannerContent: isBannerIntegrated ? "all" : "none",
        }),
    }));
    const homepageWidgetShell = $derived(themeResolution.definition.widgetPresentation?.shell);
    const homepageWidgetShellStyle = $derived(serializeWidgetShellTokens(homepageWidgetShell));

</script>

<div
    class="homepage-container"
    data-hp-theme={themeResolution.effectiveThemeId}
    data-hp-compact-widgets={isCompactDesktopWidgetTheme(themeResolution.effectiveThemeId) ? "" : undefined}
    data-hp-initial-state={homepageInitialLoadState}
    data-hp-theme-transition={homepageThemeTransition?.themeId}
    data-hp-widget-appearance-policy={themeResolution.definition.features?.widgetAppearance ?? "user-configurable"}
    data-hp-widget-shell={homepageWidgetShell?.id}
    data-hp-quick-button-style={quickButtonStyle}
    style={homepageWidgetShellStyle}
    style:--homepage-banner-title-color={bannerTitleColor}
    style:--homepage-banner-status-color={bannerStatusColor}
    style:--homepage-banner-button-color={bannerButtonColor}
    style:--hp-top-standalone-action-ink={bannerButtonColor.toLowerCase() === DEFAULT_BANNER_INTEGRATED_COLOR ? undefined : bannerButtonColor}
    aria-busy={homepageInitialLoadState === "loading" || homepageInitialLoadState === "revealing" || homepageThemeTransition !== null}
    bind:this={homepageRootElement}
    use:initializeHomepageContextMenu
    class:background-image-active={backgroundImageEnabled && backgroundImageSrc && advanced}
>
    <div class="hp-core-parking" use:initializePersistentRegionManager aria-hidden="true">
        <div class="hp-persistent-workspace" use:registerPersistentHost={"workspace"}>
            <div class="hp-widget-workspace component-section-area" class:initial-widget-grid-preparing={!initialWidgetGridReady}>
                {#if homepageLayoutEdit}
                    <div class="hp-layout-edit-bar" aria-label={t("shell.editLayoutMode")} role="group">
                        <span role="status">{t("shell.editLayoutDragAnyWidgetToReorder")}</span>
                        <button type="button" bind:this={layoutEditDoneButton}
                            title={t("shell.finishEditingEsc")} onclick={() => finishHomepageLayoutEdit()}>{t("shell.finishEditing")}</button>
                    </div>
                {/if}
                {#if showRootComponentSection}
                    <div
                        use:registerCustomContentContainer={ROOT_COMPONENT_SECTION_ID}
                        class="custom-content"
                        class:root-empty={rootComponentSectionCollapsed}
                        data-component-section-id={ROOT_COMPONENT_SECTION_ID}
                        role="region"
                        aria-label={t("shell.widgetArea")}
                        tabindex="-1"
                    ></div>
                {/if}
                {#if effectiveComponentSectionsEnabled && componentSections.length >= 1}
                    <div class="component-section-panels">
                        {#each componentSections as section (section.id)}
                            {@const isActive = section.id === activeComponentSectionId}
                            {@const isPreparing = !isActive && section.id === preparingComponentSectionId}
                            <div
                                use:registerCustomContentContainer={section.id}
                                class="custom-content component-section-panel"
                                class:section-preparing={isPreparing}
                                class:hidden={!isActive && !isPreparing}
                                data-component-section-id={section.id}
                                role="region"
                                aria-label={t("shell.widgetsIn", { section: section.name })}
                                aria-hidden={!isActive}
                                tabindex="-1"
                            ></div>
                        {/each}
                        {#if preparingComponentSectionId !== undefined}
                            <HomepageInitialLoadOverlay
                                mode="section"
                                sectionName={componentSections.find((section) => section.id === preparingComponentSectionId)?.name ?? ""}
                            />
                        {/if}
                    </div>
                {/if}
                {#if readyComponentWorkspace}
                    <section class="homepage-workspace-empty" aria-label={t("shell.emptyWidgetArea")}>
                        <p>{t("shell.noWidgetsYet")}</p>
                        <div class="homepage-workspace-empty__actions">
                            <button type="button" class="homepage-workspace-empty__add"
                                onclick={() => void invokeHomepageButton(HOMEPAGE_CONTEXT_BUTTONS.addWidget)}>
                                <SiyuanIcon name="create" size={16} />
                                {t("shell.button.addWidget")}
                            </button>
                            <button type="button" onclick={() => void invokeHomepageButton(HOMEPAGE_TEMPLATE_BUTTON)}>
                                {t("shell.button.templateCenter")}
                                <PremiumMark />
                            </button>
                        </div>
                    </section>
                {/if}
            </div>
        </div>
        <div class="hp-persistent-footer" use:registerPersistentHost={"footer"}>
            <CoreFooter model={homepageFooterModel} />
        </div>
    </div>

    {#if !initialThemeRendererMounted}
        <div class="hp-initial-region-stage" aria-hidden="true" inert>
            <HomepageThemeRegion name="workspace" regions={themeRegionFacade} />
            <HomepageThemeRegion name="footer" regions={themeRegionFacade} />
        </div>
    {/if}

    {#if initialThemeRendererMounted}
        <div
            class="hp-initial-theme-content"
            class:hp-initial-theme-content--ready={homepageInitialLoadState === "ready"}
            aria-hidden={homepageInitialLoadState !== "ready" || themeTransitionOverlayActive}
            inert={homepageInitialLoadState !== "ready" || themeTransitionOverlayActive}
        >
            <HomepageThemeHost
                definition={themeResolution.definition}
                themeProps={homepageThemeProps}
                onRendererError={handleThemeRendererError}
            />
        </div>
    {/if}

    {#if homepageInitialLoadState !== "ready"}
        <HomepageInitialLoadOverlay
            failed={homepageInitialLoadState === "error"}
            progress={homepageInitialLoadProgress}
            detail={homepageInitialLoadDetail}
        />
    {/if}

    {#if themeTransitionOverlayActive && homepageThemeTransition}
        <HomepageInitialLoadOverlay mode="theme" themeName={homepageThemeTransition.themeName} />
    {/if}

    <!-- 飘落背景层 -->
    <div class="shp-falling-container" aria-hidden="true"></div>
</div>
