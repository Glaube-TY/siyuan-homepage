import { getHomepageReadScope, type HomepageReadScope } from "@/utils/runtime/homepageReadScope";
import { getImage } from "@/components/tools/getImage";
import { isElectronRuntime } from "@/components/tools/runtimeEnv";
import { scheduleIdleTask } from "@/utils/runtime/idleTask";
import { canDisplayHomepageImage, type DeferredAppearance } from "@/utils/runtime/deferredAppearance";
import {
    BingDailyImageMetadataUnavailableError,
    resolveBingDailyImage,
} from "./banner/bingDailyImage";
import { getCurrentDeviceViewContext } from "./deviceView/deviceViewContext";
import { ensureCurrentDeviceViewReady } from "./deviceView/deviceViewReadiness";
import { deriveDesktopHomepageConfig } from "./deviceView/desktopHomepageSectionModel";
import { readDeviceViewLayout, readDeviceViewSettings, updateDeviceViewSettings } from "./deviceView/deviceViewStorage";
import {
    DeviceViewAccessBlockedError,
    DeviceViewTemporarilyIncompleteError,
} from "./deviceView/deviceViewErrors";
import type { DeviceViewSurface } from "./deviceView/deviceViewTypes";
import {
    DEFAULT_BANNER_INTEGRATED_COLOR,
    DEFAULT_BANNER_GLASS_BLUR,
    DEFAULT_BANNER_GLASS_COLOR,
    DEFAULT_BANNER_GLASS_COLOR_MODE,
    DEFAULT_BANNER_GLASS_OPACITY,
    DEFAULT_QUICK_BUTTON_STYLE,
    DEFAULT_BACKGROUND_IMAGE_BLUR,
    DEFAULT_BACKGROUND_IMAGE_OPACITY,
    DEFAULT_BACKGROUND_IMAGE_TYPE,
    normalizeBannerGlassBlur,
    normalizeBannerGlassColor,
    normalizeBannerGlassColorMode,
    normalizeBannerGlassOpacity,
    normalizeBannerIntegratedColor,
    normalizeBackgroundImageBlur,
    normalizeBackgroundImageOpacity,
    normalizeBackgroundImageType,
    normalizeComponentSections,
    normalizeComponentSectionsNavAlign,
    normalizeQuickButtonStyle,
    type BackgroundImageType,
    type BannerGlassColorMode,
    type ComponentSection,
    type ComponentSectionsNavAlign,
    type QuickButtonStyle,
} from "./homepageSetting/config";
import { createDefaultButtons, normalizeButtonsList as normalizeButtonsListFromRegistry, type HomepageButtonItem } from "./buttonRegistry";
import {
    DEFAULT_STATS_INFO_TEXT,
    DEFAULT_STATUS_AI_MAX_CHARS,
    DEFAULT_STATUS_AI_PROMPT,
    DEFAULT_STATUS_AI_STAT_KEYS,
    normalizeHomepageStatusTextMode,
    normalizeStatsInfoText,
    normalizeStatusAiMaxChars,
    normalizeStatusAiModelId,
    normalizeStatusAiPrompt,
    normalizeStatusAiThinkingEnabled,
    normalizeStatusAiStatKeys,
    type HomepageStatusStatKey,
    type HomepageStatusTextMode,
} from "./status-text-config";
import {
    mergeHomepageSharedSettings,
    pickHomepageSharedSettings,
    readHomepageSharedSettingsSnapshot,
} from "./sharedSettings/homepageSharedSettings";
import { cloneJsonSafe } from "./deviceView/jsonSafe";
import { createLatestWinsAsyncQueue, type LatestWinsAsyncQueue } from "@/utils/async/latestWinsAsyncQueue";
import {
    normalizeHomepageAppearanceConfig,
    type HomepageAppearanceConfig,
} from "./theme/runtime/appearanceConfig";
import {
    DEFAULT_HOMEPAGE_TOP_LAYOUT,
    normalizeHomepageTopLayout,
    type HomepageTopLayoutModel,
} from "./theme/runtime/topLayout";

const bannerDisplaySaveCoalescers = new Map<string, LatestWinsAsyncQueue<BannerDisplaySettingsPartial>>();

export type { HomepageButtonItem } from "./buttonRegistry";
export type { HomepageStatusTextMode } from "./status-text-config";

export type TitleIconType = "emoji" | "image";
export type TitleIconStyle = "square" | "round" | "circle";
export type BannerGlobalType = "custom" | "bing";
export type FallingDensity = "low" | "medium" | "high";
export type FallingSpeed = "low" | "medium" | "high";

export interface HomepageConfig {
    homepageAppearance: HomepageAppearanceConfig;
    bannerEnabled: boolean;
    bannerGlobalType: BannerGlobalType;
    bannerLocalData: string;
    bannerRemoteUrl: string;
    bingApiType: string;
    showIcon: boolean;
    TitleIconEmoji: string;
    TitleIconImage: string | null;
    titleIconType: TitleIconType;
    customTitle: string;
    homepageTopLayout: HomepageTopLayoutModel;
    quickButtonStyle: QuickButtonStyle;
    bannerTitleColor: string;
    bannerStatusColor: string;
    bannerButtonColor: string;
    bannerGlassEnabled: boolean;
    bannerGlassColorMode: BannerGlassColorMode;
    bannerGlassColor: string;
    bannerGlassOpacity: number;
    bannerGlassBlur: number;
    tempTitleIconStyle: TitleIconStyle;
    statsInfoText: string;
    statusTextMode: HomepageStatusTextMode;
    statusAiPrompt: string;
    statusAiMaxChars: number;
    statusAiProviderId: string;
    statusAiModelId: string;
    statusAiThinkingEnabled: boolean;
    statusAiStatKeys: HomepageStatusStatKey[];
    footerEnabled: boolean;
    footerContent: string;
    mouseIcon: string;
    MouseTrailEnabled: boolean;
    mouseGlobalEnabled: boolean;
    ClickEffectEnabled: boolean;
    ClickEffectContent: string;
    backgroundImageEnabled: boolean;
    backgroundImageGlobalEnabled: boolean;
    backgroundImageType: BackgroundImageType;
    backgroundImageLocalData: string | null;
    backgroundImageRemoteUrl: string;
    backgroundImageOpacity: number;
    backgroundImageBlur: number;
    FallEffectsEnabled: boolean;
    GlobalFallingEffectsEnabled: boolean;
    FallingIcon: string;
    FallingDensity: FallingDensity;
    FallingSpeed: FallingSpeed;
    bannerHeight: number;
    bannerType?: string;
    buttonsList: HomepageButtonItem[];
    componentSectionsEnabled: boolean;
    componentSections: ComponentSection[];
    componentSectionsNavAlign: ComponentSectionsNavAlign;
}

export interface StrictHomepageConfigRead {
    data: Record<string, unknown>;
    fileExists: boolean;
}

/**
 * 用于任何可能继续写盘的初始化流程。只有“文件明确不存在”才返回空配置；
 * 文件存在但为空、损坏或暂时不可读时一律抛错，调用方不得据此保存默认值。
 */
export async function loadHomepageConfigDataStrict(
    plugin: any,
    surface: DeviceViewSurface = "desktop-homepage",
    readScope?: HomepageReadScope,
): Promise<StrictHomepageConfigRead> {
    const context = getCurrentDeviceViewContext(plugin, surface);
    try {
        await ensureCurrentDeviceViewReady(context, readScope);
    } catch (error) {
        if (error instanceof DeviceViewAccessBlockedError) {
            throw error;
        }
        throw error;
    }
    const viewPromise = readDeviceViewSettings(context, readScope);
    const layoutPromise = surface === "desktop-homepage"
        ? readDeviceViewLayout(context, { readScope })
        : Promise.resolve(null);
    let settings: Awaited<ReturnType<typeof readDeviceViewSettings>>;
    try {
        settings = await viewPromise;
    } catch (error) {
        await layoutPromise.catch(() => null);
        if (error instanceof DeviceViewAccessBlockedError) {
            throw error;
        }
        throw new DeviceViewTemporarilyIncompleteError({
            deviceId: context.scopeId,
            surface: context.surface,
            missingType: "view",
        });
    }
    if (!settings) {
        await layoutPromise.catch(() => null);
        throw new DeviceViewTemporarilyIncompleteError({
            deviceId: context.scopeId,
            surface: context.surface,
            missingType: "view",
        });
    }
    const mergedConfigPromise = mergeHomepageSharedSettings(
        plugin,
        settings.config,
    ).catch((error) => {
        // 共享能力配置异常不能阻断整个设备主页；保留当前 surface 的只读回退，
        // 但不得据此覆盖或重建损坏的共享文件。
        console.warn("[Homepage] 共享主页设置暂时不可读，本轮回退到当前设备视图配置:", error);
        return settings.config;
    });
    let [mergedConfig, layout] = await Promise.all([mergedConfigPromise, layoutPromise]);
    if (surface === "desktop-homepage") {
        if (!layout) {
            throw new DeviceViewTemporarilyIncompleteError({
                deviceId: context.scopeId,
                surface: context.surface,
                missingType: "layout",
            });
        }
        mergedConfig = deriveDesktopHomepageConfig(layout, mergedConfig, context.scopeId);
    }
    return {
        data: mergedConfig,
        fileExists: true,
    };
}

/** 只读取 Quick Notes、选择 AI 等共享能力需要的配置，不加载完整主页配置。 */
export async function loadHomepageSharedCapabilityConfig(
    plugin: any,
    surface: DeviceViewSurface = "desktop-homepage",
): Promise<Record<string, unknown>> {
    const context = getCurrentDeviceViewContext(plugin, surface);
    const readScope = getHomepageReadScope(plugin);
    await ensureCurrentDeviceViewReady(context, readScope);
    const viewPromise = readDeviceViewSettings(context, readScope);
    const sharedPromise = readHomepageSharedSettingsSnapshot(plugin);
    const [view, shared] = await Promise.all([viewPromise, sharedPromise]);
    if (!view) {
        throw new DeviceViewTemporarilyIncompleteError({
            deviceId: context.scopeId,
            surface: context.surface,
            missingType: "view",
        });
    }
    return cloneJsonSafe({
        ...cloneJsonSafe(view.config, "设备视图主页设置"),
        ...(shared ? pickHomepageSharedSettings(shared.config) : {}),
    }, "共享能力主页设置");
}

export interface BannerImageResult {
    bannerImgSrc: string;
    remoteBannerImageData: string;
    fallbackReason?: "premium_required";
    emptyReason?: "unconfigured";
}

export interface BackgroundImageResult {
    backgroundImageSrc: string;
    remoteBackgroundImageData: string;
}

export const defaultButtonsList = createDefaultButtons();

const VALID_TITLE_ICON_TYPES: TitleIconType[] = ["emoji", "image"];
const VALID_TITLE_ICON_STYLES: TitleIconStyle[] = ["square", "round", "circle"];
const VALID_BANNER_GLOBAL_TYPES: BannerGlobalType[] = ["custom", "bing"];
const VALID_FALLING_DENSITIES: FallingDensity[] = ["low", "medium", "high"];
const VALID_FALLING_SPEEDS: FallingSpeed[] = ["low", "medium", "high"];
const MIN_BANNER_SCROLL_TOP = -10000;
const MAX_BANNER_SCROLL_TOP = 10000;

const DEFAULT_HOMEPAGE_CONFIG: HomepageConfig = {
    homepageAppearance: normalizeHomepageAppearanceConfig(undefined),
    bannerEnabled: true,
    bannerGlobalType: "custom",
    bannerLocalData: "",
    bannerRemoteUrl: "",
    bingApiType: "POD_UHD",
    showIcon: true,
    TitleIconEmoji: "",
    TitleIconImage: null,
    titleIconType: "emoji",
    customTitle: "思源笔记首页",
    homepageTopLayout: { ...DEFAULT_HOMEPAGE_TOP_LAYOUT },
    quickButtonStyle: DEFAULT_QUICK_BUTTON_STYLE,
    bannerTitleColor: DEFAULT_BANNER_INTEGRATED_COLOR,
    bannerStatusColor: DEFAULT_BANNER_INTEGRATED_COLOR,
    bannerButtonColor: DEFAULT_BANNER_INTEGRATED_COLOR,
    bannerGlassEnabled: false,
    bannerGlassColorMode: DEFAULT_BANNER_GLASS_COLOR_MODE,
    bannerGlassColor: DEFAULT_BANNER_GLASS_COLOR,
    bannerGlassOpacity: DEFAULT_BANNER_GLASS_OPACITY,
    bannerGlassBlur: DEFAULT_BANNER_GLASS_BLUR,
    tempTitleIconStyle: "square",
    statsInfoText: DEFAULT_STATS_INFO_TEXT,
    statusTextMode: "custom",
    statusAiPrompt: DEFAULT_STATUS_AI_PROMPT,
    statusAiMaxChars: DEFAULT_STATUS_AI_MAX_CHARS,
    statusAiProviderId: "",
    statusAiModelId: "",
    statusAiThinkingEnabled: false,
    statusAiStatKeys: [...DEFAULT_STATUS_AI_STAT_KEYS],
    footerEnabled: true,
    footerContent: "",
    mouseIcon: "default",
    MouseTrailEnabled: false,
    mouseGlobalEnabled: true,
    ClickEffectEnabled: false,
    ClickEffectContent: "",
    backgroundImageEnabled: false,
    backgroundImageGlobalEnabled: false,
    backgroundImageType: DEFAULT_BACKGROUND_IMAGE_TYPE,
    backgroundImageLocalData: null,
    backgroundImageRemoteUrl: "",
    backgroundImageOpacity: DEFAULT_BACKGROUND_IMAGE_OPACITY,
    backgroundImageBlur: DEFAULT_BACKGROUND_IMAGE_BLUR,
    FallEffectsEnabled: false,
    GlobalFallingEffectsEnabled: false,
    FallingIcon: "snow",
    FallingDensity: "medium",
    FallingSpeed: "medium",
    bannerHeight: 300,
    buttonsList: createDefaultButtons(),
    componentSectionsEnabled: false,
    componentSections: normalizeComponentSections(undefined),
    componentSectionsNavAlign: "left",
};

function normalizeNumber(value: unknown, defaultValue: number, min?: number, max?: number): number {
    const num = Number(value);
    if (!Number.isFinite(num)) return defaultValue;
    let result = num;
    if (min !== undefined && result < min) result = min;
    if (max !== undefined && result > max) result = max;
    return result;
}

function normalizeString(value: unknown, defaultValue: string): string {
    return typeof value === "string" ? value : defaultValue;
}

function normalizeStringOrNull(value: unknown): string | null {
    return typeof value === "string" ? value : null;
}

function normalizeEnum<T extends string>(value: unknown, validValues: T[], defaultValue: T): T {
    if (typeof value === "string" && (validValues as string[]).includes(value)) {
        return value as T;
    }
    return defaultValue;
}

function normalizeButtonsList(rawList: unknown): HomepageButtonItem[] {
    return normalizeButtonsListFromRegistry(rawList);
}

export function normalizeHomepageConfigData(config: any): HomepageConfig {
    return {
        homepageAppearance: normalizeHomepageAppearanceConfig(config.homepageAppearance),
        bannerEnabled: config.bannerEnabled !== false,
        bannerGlobalType: normalizeEnum(config.bannerGlobalType, VALID_BANNER_GLOBAL_TYPES, DEFAULT_HOMEPAGE_CONFIG.bannerGlobalType),
        bannerLocalData: normalizeString(config.bannerLocalData, DEFAULT_HOMEPAGE_CONFIG.bannerLocalData),
        bannerRemoteUrl: normalizeString(config.bannerRemoteUrl, DEFAULT_HOMEPAGE_CONFIG.bannerRemoteUrl),
        bingApiType: normalizeString(config.bingApiType, DEFAULT_HOMEPAGE_CONFIG.bingApiType),
        showIcon: config.showIcon !== false,
        TitleIconEmoji: normalizeString(config.TitleIconEmoji, DEFAULT_HOMEPAGE_CONFIG.TitleIconEmoji),
        TitleIconImage: normalizeStringOrNull(config.TitleIconImage),
        titleIconType: normalizeEnum(config.titleIconType, VALID_TITLE_ICON_TYPES, DEFAULT_HOMEPAGE_CONFIG.titleIconType),
        customTitle: normalizeString(config.customTitle, DEFAULT_HOMEPAGE_CONFIG.customTitle),
        homepageTopLayout: normalizeHomepageTopLayout({
            ...config.homepageTopLayout,
            align: config.homepageTopLayout?.align ?? config.homepageTitleAlign,
        }, config.bannerTitleIntegrated === true),
        quickButtonStyle: normalizeQuickButtonStyle(config.quickButtonStyle),
        bannerTitleColor: normalizeBannerIntegratedColor(config.bannerTitleColor),
        bannerStatusColor: normalizeBannerIntegratedColor(config.bannerStatusColor),
        bannerButtonColor: normalizeBannerIntegratedColor(config.bannerButtonColor),
        bannerGlassEnabled: config.bannerGlassEnabled === true,
        bannerGlassColorMode: normalizeBannerGlassColorMode(config.bannerGlassColorMode),
        bannerGlassColor: normalizeBannerGlassColor(config.bannerGlassColor),
        bannerGlassOpacity: normalizeBannerGlassOpacity(config.bannerGlassOpacity),
        bannerGlassBlur: normalizeBannerGlassBlur(config.bannerGlassBlur),
        tempTitleIconStyle: normalizeEnum(config.tempTitleIconStyle, VALID_TITLE_ICON_STYLES, DEFAULT_HOMEPAGE_CONFIG.tempTitleIconStyle),
        statsInfoText: normalizeStatsInfoText(config.statsInfoText),
        statusTextMode: normalizeHomepageStatusTextMode(config.statusTextMode),
        statusAiPrompt: normalizeStatusAiPrompt(config.statusAiPrompt),
        statusAiMaxChars: normalizeStatusAiMaxChars(config.statusAiMaxChars),
        statusAiProviderId: normalizeStatusAiModelId(config.statusAiProviderId),
        statusAiModelId: normalizeStatusAiModelId(config.statusAiModelId),
        statusAiThinkingEnabled: normalizeStatusAiThinkingEnabled(config.statusAiThinkingEnabled),
        statusAiStatKeys: normalizeStatusAiStatKeys(config.statusAiStatKeys),
        footerEnabled: config.footerEnabled ?? DEFAULT_HOMEPAGE_CONFIG.footerEnabled,
        footerContent: normalizeString(config.footerContent, DEFAULT_HOMEPAGE_CONFIG.footerContent),
        mouseIcon: normalizeString(config.mouseIcon, DEFAULT_HOMEPAGE_CONFIG.mouseIcon),
        MouseTrailEnabled: config.MouseTrailEnabled ?? DEFAULT_HOMEPAGE_CONFIG.MouseTrailEnabled,
        mouseGlobalEnabled: config.mouseGlobalEnabled ?? DEFAULT_HOMEPAGE_CONFIG.mouseGlobalEnabled,
        ClickEffectEnabled: config.ClickEffectEnabled ?? DEFAULT_HOMEPAGE_CONFIG.ClickEffectEnabled,
        ClickEffectContent: normalizeString(config.ClickEffectContent, DEFAULT_HOMEPAGE_CONFIG.ClickEffectContent),
        backgroundImageEnabled: config.backgroundImageEnabled === true,
        backgroundImageGlobalEnabled: config.backgroundImageGlobalEnabled === true,
        backgroundImageType: normalizeBackgroundImageType(config.backgroundImageType),
        backgroundImageLocalData: normalizeStringOrNull(config.backgroundImageLocalData),
        backgroundImageRemoteUrl: normalizeString(config.backgroundImageRemoteUrl, DEFAULT_HOMEPAGE_CONFIG.backgroundImageRemoteUrl),
        backgroundImageOpacity: normalizeBackgroundImageOpacity(config.backgroundImageOpacity),
        backgroundImageBlur: normalizeBackgroundImageBlur(config.backgroundImageBlur),
        FallEffectsEnabled: config.FallEffectsEnabled ?? DEFAULT_HOMEPAGE_CONFIG.FallEffectsEnabled,
        GlobalFallingEffectsEnabled: config.GlobalFallingEffectsEnabled ?? DEFAULT_HOMEPAGE_CONFIG.GlobalFallingEffectsEnabled,
        FallingIcon: normalizeString(config.FallingIcon, DEFAULT_HOMEPAGE_CONFIG.FallingIcon),
        FallingDensity: normalizeEnum(config.FallingDensity, VALID_FALLING_DENSITIES, DEFAULT_HOMEPAGE_CONFIG.FallingDensity),
        FallingSpeed: normalizeEnum(config.FallingSpeed, VALID_FALLING_SPEEDS, DEFAULT_HOMEPAGE_CONFIG.FallingSpeed),
        bannerHeight: normalizeNumber(config.bannerHeight, DEFAULT_HOMEPAGE_CONFIG.bannerHeight, 50, 1000),
        bannerType: config.bannerType ? normalizeString(config.bannerType, "") : undefined,
        buttonsList: normalizeButtonsList(config.buttonsList),
        componentSectionsEnabled: config.componentSectionsEnabled === true,
        componentSections: normalizeComponentSections(config.componentSections),
        componentSectionsNavAlign: normalizeComponentSectionsNavAlign(config.componentSectionsNavAlign),
    };
}

export async function loadHomepageConfig(plugin: any): Promise<HomepageConfig> {
    let config: any = {};
    try {
        config = (await loadHomepageConfigDataStrict(plugin, "desktop-homepage", getHomepageReadScope(plugin))).data;
    } catch (error) {
        // 展示层可以使用内存默认值，但该回退对象绝不能进入任何保存流程。
        console.warn("[Homepage] 主页配置暂时不可读，本轮仅使用内存默认值:", error);
    }

    // 注意：widgetLayoutNumber/widgetGap 已从本配置移除
    // 列数和间距由当前设备 desktop-homepage/layout.json 提供。

    return normalizeHomepageConfigData(config);
}

export interface BannerDisplaySettings {
    bannerHeight: number;
    scrollTop: number;
    source: string;
    deviceId?: string;
}

export async function loadBannerDisplaySettings(plugin: any): Promise<BannerDisplaySettings> {
    let config: Record<string, any> = {};
    const context = getCurrentDeviceViewContext(plugin, "desktop-homepage");
    const readScope = getHomepageReadScope(plugin);
    try {
        await ensureCurrentDeviceViewReady(context, readScope);
        const settings = await readDeviceViewSettings(context, readScope);
        if (!settings) throw new Error("当前设备 desktop-homepage 的 view.json 缺失");
        config = settings.config;
    } catch (error) {
        console.warn("[Homepage] 横幅设备配置暂时不可读，本轮仅使用展示默认值:", error);
    }
    const globalBannerHeight = normalizeNumber(config.bannerHeight, 300, 50, 1000);

    return {
        bannerHeight: globalBannerHeight,
        scrollTop: normalizeNumber(config.bannerScrollTop, 0, MIN_BANNER_SCROLL_TOP, MAX_BANNER_SCROLL_TOP),
        source: `device view (${context.scopeId})`,
        deviceId: context.scopeId,
    };
}

export interface BannerDisplaySettingsPartial {
    bannerHeight?: number;
    scrollTop?: number;
}

function mergeBannerDisplaySettings(
    current: BannerDisplaySettingsPartial,
    next: BannerDisplaySettingsPartial,
): BannerDisplaySettingsPartial {
    return { ...current, ...next };
}

function scheduleBannerDisplaySaveDrain(task: () => void): void {
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            scheduleIdleTask(task, { timeout: 300 });
        });
    });
}

async function persistBannerDisplaySettings(
    context: ReturnType<typeof getCurrentDeviceViewContext>,
    partialSettings: BannerDisplaySettingsPartial,
): Promise<void> {
    await ensureCurrentDeviceViewReady(context);
    await updateDeviceViewSettings(context, (config) => ({
        ...config,
        ...(partialSettings.bannerHeight !== undefined ? {
            bannerHeight: normalizeNumber(partialSettings.bannerHeight, 300, 50, 1000),
        } : {}),
        ...(partialSettings.scrollTop !== undefined ? {
            bannerScrollTop: normalizeNumber(partialSettings.scrollTop, 0, MIN_BANNER_SCROLL_TOP, MAX_BANNER_SCROLL_TOP),
        } : {}),
    }));
}

export async function saveBannerDisplaySettings(
    plugin: any,
    partialSettings: BannerDisplaySettingsPartial
): Promise<void> {
    const context = getCurrentDeviceViewContext(plugin, "desktop-homepage");
    const queueKey = [context.physicalDeviceId, context.scopeId, context.surface].join("\u0000");
    let queue = bannerDisplaySaveCoalescers.get(queueKey);
    if (!queue) {
        queue = createLatestWinsAsyncQueue(
            (latestSettings) => persistBannerDisplaySettings(context, latestSettings),
            mergeBannerDisplaySettings,
            { scheduleDrain: scheduleBannerDisplaySaveDrain },
        );
        bannerDisplaySaveCoalescers.set(queueKey, queue);
    }
    await queue.enqueue(partialSettings);
}

async function resolveBannerImage(
    config: HomepageConfig,
    advanced: boolean,
    signal: AbortSignal,
): Promise<BannerImageResult> {
    let bannerImgSrc = "";
    let remoteBannerImageData = "";

    if (!config.bannerEnabled) {
        return { bannerImgSrc, remoteBannerImageData };
    }

    if (config.bannerGlobalType === "custom") {
        const localImageData = typeof config.bannerLocalData === "string" ? config.bannerLocalData : "";
        const remoteImageUrl = typeof config.bannerRemoteUrl === "string" ? config.bannerRemoteUrl : "";
        const hasLocalImage = Boolean(localImageData.trim());
        const hasRemoteUrl = Boolean(remoteImageUrl.trim());

        if (config.bannerType === "local") {
            if (!hasLocalImage) {
                return { bannerImgSrc, remoteBannerImageData, emptyReason: "unconfigured" };
            }
            bannerImgSrc = localImageData;
        } else if (config.bannerType === "remote") {
            if (!hasRemoteUrl) {
                return { bannerImgSrc, remoteBannerImageData, emptyReason: "unconfigured" };
            }
            remoteBannerImageData = await getImage(remoteImageUrl, signal);
            bannerImgSrc = remoteBannerImageData || remoteImageUrl;
        } else if (!hasLocalImage && !hasRemoteUrl) {
            return { bannerImgSrc, remoteBannerImageData, emptyReason: "unconfigured" };
        }
    } else if (config.bannerGlobalType === "bing") {
        if (!advanced) {
            return { bannerImgSrc, remoteBannerImageData, fallbackReason: "premium_required" };
        }
        const legacyBingUrlMap: Record<string, string> = {
            ECY1: "https://www.dmoe.cc/random.php",
            RAND1: "https://api.btstu.cn/sjbz/api.php",
        };
        const legacyBingImageUrl = legacyBingUrlMap[config.bingApiType];
        if (legacyBingImageUrl) {
            remoteBannerImageData = await getImage(legacyBingImageUrl, signal);
            bannerImgSrc = remoteBannerImageData || legacyBingImageUrl;
        } else {
            try {
                const bingImage = await resolveBingDailyImage(config.bingApiType, { signal });
                if (bingImage) {
                    signal.throwIfAborted();
                    remoteBannerImageData = await getImage(bingImage.imageUrl, signal);
                    signal.throwIfAborted();
                    if (
                        !isElectronRuntime()
                        && bingImage.fallbackImageUrl
                        && remoteBannerImageData === bingImage.imageUrl
                    ) {
                        remoteBannerImageData = await getImage(bingImage.fallbackImageUrl, signal);
                    }
                    bannerImgSrc = remoteBannerImageData || bingImage.imageUrl;
                }
            } catch (error) {
                signal.throwIfAborted();
                const message = error instanceof Error ? error.message : "未知错误";
                const failures = error instanceof BingDailyImageMetadataUnavailableError
                    ? error.failures
                    : undefined;
                console.warn("[Homepage] Bing 每日一图元数据暂时不可用:", { message, failures });
            }
        }
    }

    return { bannerImgSrc, remoteBannerImageData };
}

export async function resolveBackgroundImage(
    config: HomepageConfig,
    advanced: boolean,
    signal?: AbortSignal,
): Promise<BackgroundImageResult> {
    let backgroundImageSrc = "";
    let remoteBackgroundImageData = "";

    if (!advanced || !config.backgroundImageEnabled) {
        return { backgroundImageSrc, remoteBackgroundImageData };
    }

    if (config.backgroundImageType === "local") {
        backgroundImageSrc = config.backgroundImageLocalData || "";
    } else if (config.backgroundImageType === "remote" && config.backgroundImageRemoteUrl) {
        remoteBackgroundImageData = await getImage(config.backgroundImageRemoteUrl, signal);
        backgroundImageSrc = remoteBackgroundImageData || config.backgroundImageRemoteUrl;
    }

    return { backgroundImageSrc, remoteBackgroundImageData };
}

export const homepageBannerImageCache = new Map<string, BannerImageResult>();
export const homepageBackgroundImageCache = new Map<string, BackgroundImageResult>();

export function planHomepageBannerImage(
    config: HomepageConfig,
    advanced: boolean,
): DeferredAppearance<BannerImageResult> & { reserveHeight: boolean } {
    const initial: BannerImageResult = { bannerImgSrc: "", remoteBannerImageData: "" };
    if (!config.bannerEnabled) return { initial, reserveHeight: false };
    if (config.bannerGlobalType === "bing" && !advanced) {
        return { initial: { ...initial, fallbackReason: "premium_required" }, reserveHeight: false };
    }

    const customSource = config.bannerType === "local"
        ? config.bannerLocalData.trim()
        : config.bannerType === "remote" ? config.bannerRemoteUrl.trim() : "";
    if (config.bannerGlobalType === "custom") {
        if (!customSource) return { initial: { ...initial, emptyReason: "unconfigured" }, reserveHeight: false };
        if (config.bannerType === "local" || !/^(?:https?:)?\/\//i.test(customSource)) {
            return { initial: { ...initial, bannerImgSrc: customSource }, reserveHeight: true };
        }
    }

    return {
        initial,
        reserveHeight: true,
        key: config.bannerGlobalType === "bing" ? `bing:${config.bingApiType}` : `custom:${customSource}`,
        async load(signal) {
            const result = await resolveBannerImage(config, advanced, signal);
            if (await canDisplayHomepageImage(result.bannerImgSrc, signal, true)) return result;
        },
    };
}

export function planHomepageBackgroundImage(config: HomepageConfig, advanced: boolean): DeferredAppearance<BackgroundImageResult> {
    const initial: BackgroundImageResult = { backgroundImageSrc: "", remoteBackgroundImageData: "" };
    if (!advanced || !config.backgroundImageEnabled) return { initial };
    if (config.backgroundImageType === "local") {
        return { initial: { ...initial, backgroundImageSrc: config.backgroundImageLocalData || "" } };
    }

    const url = config.backgroundImageRemoteUrl.trim();
    if (!/^(?:https?:)?\/\//i.test(url)) return { initial: { ...initial, backgroundImageSrc: url } };
    return {
        initial,
        key: url,
        async load(signal) {
            const result = await resolveBackgroundImage(config, advanced, signal);
            if (await canDisplayHomepageImage(result.backgroundImageSrc, signal)) return result;
        },
    };
}

export function resolveButtonsList(config: HomepageConfig): HomepageButtonItem[] {
    if (!config.buttonsList || config.buttonsList.length === 0) {
        return createDefaultButtons();
    }
    return config.buttonsList.map((item) => ({ ...item }));
}
