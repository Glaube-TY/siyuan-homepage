import { AI_KNOWLEDGE_BASE_SUB_TABS, type AiKnowledgeBaseSubTab } from "./aiKnowledgeBaseTabs";
import { NOTIFICATION_CENTER_SUB_TABS, type NotificationCenterSubTab } from "./notificationCenterTabs";
import { ROBOT_ASSISTANT_SUB_TABS, type RobotAssistantSubTab } from "./robotAssistantTabs";
import { mainTabs, subTabs } from "./tabDefs";
import type { HomepageSettingMainTab, HomepageSettingSubTab } from "./types";
import type { I18n, StaticMessageKey } from "@/i18n/createI18n";
import { getPluginI18n } from "@/i18n/pluginI18n";

export type SettingScope =
    | "all-devices"
    | "current-device"
    | "mobile-shared";

export type SettingSearchSubTab =
    | HomepageSettingSubTab
    | AiKnowledgeBaseSubTab
    | NotificationCenterSubTab
    | RobotAssistantSubTab;

export interface SettingSearchEntry {
    id: string;
    mainTab: HomepageSettingMainTab;
    subTab?: SettingSearchSubTab;
    section?: string;
    sectionKey?: StaticMessageKey;
    title: string;
    description: string;
    titleKey?: StaticMessageKey;
    descriptionKey?: StaticMessageKey;
    scope: SettingScope;
    keywords?: readonly string[];
    target: "row" | "section";
    requiresAdvanced?: boolean;
}

export interface SettingSearchResult extends SettingSearchEntry {
    sourceTitle: string;
    sourceSection?: string;
    mainTabLabel: string;
    subTabLabel?: string;
    scopeLabel: string;
    pathLabel: string;
    score: number;
}

export type SettingsSaveStatus = "idle" | "pending" | "saving" | "saved" | "synced" | "error";

export const SETTING_SCOPE_LABELS: Readonly<Record<SettingScope, string>> = {
    "all-devices": "全部设备",
    "current-device": "当前设备",
    "mobile-shared": "所有移动端",
};

const SCOPE_KEYS: Record<SettingScope, StaticMessageKey> = {
    "all-devices": "settings.scope.allDevices",
    "current-device": "settings.search.banner.scope",
    "mobile-shared": "settings.scope.mobileShared",
};

interface EntryDefaults {
    mainTab: HomepageSettingMainTab;
    subTab?: SettingSearchSubTab;
    section?: string;
    sectionKey?: StaticMessageKey;
    scope: SettingScope;
    requiresAdvanced?: boolean;
}

type EntryInput = Omit<SettingSearchEntry, "mainTab" | "subTab" | "scope" | "target"> & {
    target?: SettingSearchEntry["target"];
};

function defineSettings(defaults: EntryDefaults, entries: readonly EntryInput[]): SettingSearchEntry[] {
    return entries.map((entry) => ({
        ...defaults,
        ...entry,
        target: entry.target ?? "row",
    }));
}

const SETTINGS_SEARCH_REGISTRY: readonly SettingSearchEntry[] = [
    ...defineSettings(
        { mainTab: "homepage", subTab: "behavior", section: "主页行为", sectionKey: "settings.nav.behavior", scope: "current-device" },
        [
            { id: "homepage.behavior.auto-open", titleKey: "settings.openHomepageOnStartup", descriptionKey: "settings.openTheHomepageWhenSiyuanStarts", title: "自动打开主页", description: "启动思源后自动进入主页", keywords: ["启动", "首页"] },
            { id: "homepage.behavior.sidebar", titleKey: "settings.enableSidebar", descriptionKey: "settings.showTheHomepageSidebarOnDesktop", title: "开启侧边栏", description: "在桌面端启用主页侧边栏", keywords: ["侧栏", "边栏", "dock", "改侧栏宽度", "侧边栏宽度", "侧栏宽度", "改侧边栏宽度"], requiresAdvanced: true },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "appearance", scope: "current-device" },
        [
            { id: "homepage.appearance.theme", titleKey: "settings.homepageTheme", descriptionKey: "settings.search.appearance.theme.description", section: "主页主题", sectionKey: "settings.homepageTheme", title: "主页主题", description: "选择当前设备桌面主页使用的主题", keywords: ["换主题", "切换主题", "改主题", "外观", "经典", "卡片"], target: "section" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "mobile", section: "移动端主页", sectionKey: "mobile.mobileHomepage2", scope: "mobile-shared", requiresAdvanced: true },
        [
            { id: "homepage.mobile.auto-open-enabled", titleKey: "settings.mobileStartupAction", descriptionKey: "mobile.openTheSelectedScreenWhenTheMobile", title: "移动端自动打开窗口", description: "移动端启动后自动打开所选界面", keywords: ["手机", "启动"] },
            { id: "homepage.mobile.auto-open-target", titleKey: "mobile.openOnStartup3", descriptionKey: "settings.search.mobile.autoOpenTarget.description", title: "自动打开", description: "选择移动端启动后默认打开的界面", keywords: ["手机", "主页"] },
            { id: "homepage.mobile.preview", titleKey: "settings.openMobileHomepage", descriptionKey: "settings.editTheMobileHomepageInAPhone", title: "打开手机端主页", description: "在电脑上以手机尺寸编辑移动端主页", keywords: ["移动端主页", "手机主页", "预览", "编辑"] },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "mobile", section: "悬浮快捷按钮", sectionKey: "mobile.floatingQuickActions", scope: "mobile-shared", requiresAdvanced: true },
        [
            { id: "homepage.mobile.quick-actions", titleKey: "mobile.showFloatingQuickActions", descriptionKey: "settings.search.mobile.quickActions.description", title: "开启悬浮快捷按钮", description: "在手机端显示可展开的主页快捷入口", keywords: ["手机", "浮动"] },
            { id: "homepage.mobile.quick-action-size", titleKey: "mobile.mainButtonSize", descriptionKey: "settings.search.mobile.quickActionSize.description", title: "主按钮大小", description: "设置移动端悬浮主按钮尺寸" },
            { id: "homepage.mobile.quick-action-items", titleKey: "settings.manageQuickButtons", descriptionKey: "settings.search.mobile.quickActionItems.description", title: "快捷按钮管理", description: "调整移动端快捷入口顺序和显示状态", keywords: ["排序"] },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "banner", section: "横幅开关", sectionKey: "settings.search.banner.section", scope: "current-device" },
        [
            { id: "homepage.banner.enabled", titleKey: "settings.search.banner.title", descriptionKey: "settings.search.banner.description", title: "启用横幅图片", description: "在主页顶部显示横幅图片", keywords: ["banner"] },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "banner", section: "横幅设置", sectionKey: "shell.bannerSettings", scope: "current-device" },
        [
            { id: "homepage.banner.type", titleKey: "settings.bannerType", descriptionKey: "settings.search.banner.type.description", title: "横幅类型", description: "选择横幅图片来源类型" },
            { id: "homepage.banner.height", titleKey: "settings.bannerHeight", descriptionKey: "settings.search.banner.height.description", title: "横幅高度", description: "设置主页横幅显示高度" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "banner", section: "图片来源", sectionKey: "settings.imageSource", scope: "current-device" },
        [
            { id: "homepage.banner.source", titleKey: "settings.imageSource", descriptionKey: "settings.search.banner.source.description", title: "图片来源", description: "选择使用本地图片或网络图片" },
            { id: "homepage.banner.local-image", titleKey: "settings.chooseImage", descriptionKey: "settings.chooseALocalBannerImage", title: "选择图片", description: "从本地选择横幅图片", keywords: ["上传"] },
            { id: "homepage.banner.remote-url", titleKey: "settings.imageAddress", descriptionKey: "settings.search.banner.remoteUrl.description", title: "图片地址", description: "输入横幅远程图片 URL", keywords: ["网络", "链接"] },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "banner", section: "Bing 每日一图", sectionKey: "settings.bingImageOfTheDay", scope: "current-device", requiresAdvanced: true },
        [
            { id: "homepage.banner.bing-api", titleKey: "settings.imageService", descriptionKey: "settings.search.banner.bingApi.description", title: "远程接口", description: "选择 Bing 每日一图使用的远程接口", keywords: ["bing", "壁纸"] },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "title", section: "标题图标", sectionKey: "settings.titleIcon", scope: "current-device" },
        [
            { id: "homepage.title.icon-enabled", titleKey: "settings.showTitleIcon", descriptionKey: "settings.search.title.iconEnabled.description", title: "显示标题图标", description: "控制主页标题前的图标是否显示" },
            { id: "homepage.title.icon-type", titleKey: "settings.iconType", descriptionKey: "settings.search.title.iconType.description", title: "图标类型", description: "选择表情或图片作为标题图标", keywords: ["emoji"] },
            { id: "homepage.title.emoji", titleKey: "settings.chooseEmoji", descriptionKey: "settings.search.title.emoji.description", title: "选择表情", description: "设置主页标题使用的表情" },
            { id: "homepage.title.image", titleKey: "settings.chooseImage", descriptionKey: "settings.search.title.image.description", title: "选择图片", description: "设置主页标题使用的本地图片" },
            { id: "homepage.title.icon-style", titleKey: "settings.iconShape", descriptionKey: "settings.search.title.iconStyle.description", title: "图标样式", description: "设置标题图标的外观形态" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "title", section: "标题文字", sectionKey: "settings.titleText", scope: "current-device" },
        [
            { id: "homepage.title.text", titleKey: "settings.customTitle", descriptionKey: "settings.search.title.text.description", title: "自定义标题", description: "修改主页顶部显示的标题文字" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "title", section: "顶部区域布局", sectionKey: "settings.headerLayout", scope: "current-device", requiresAdvanced: true },
        [
            { id: "homepage.title.align", titleKey: "settings.search.title.align.title", descriptionKey: "settings.search.title.align.description", title: "标题对齐方式", description: "设置标题、状态语和快捷按钮的对齐方式" },
            { id: "homepage.title.quick-button-style", titleKey: "settings.quickButtonStyle", descriptionKey: "settings.search.title.quickButtonStyle.description", title: "快捷按钮样式", description: "设置标题区域快捷按钮外观" },
            { id: "homepage.title.banner-title-color", titleKey: "settings.bannerTitleColor", descriptionKey: "settings.search.title.bannerTitleColor.description", title: "横幅内标题颜色", description: "设置标题融入横幅时的文字颜色" },
            { id: "homepage.title.banner-status-color", titleKey: "settings.bannerStatusColor", descriptionKey: "settings.search.title.bannerStatusColor.description", title: "横幅内状态语颜色", description: "设置状态语融入横幅时的文字颜色" },
            { id: "homepage.title.banner-button-color", titleKey: "settings.bannerButtonColor", descriptionKey: "settings.search.title.bannerButtonColor.description", title: "横幅内按钮颜色", description: "设置快捷按钮融入横幅时的颜色" },
            { id: "homepage.title.glass-enabled", titleKey: "settings.bannerGlass", descriptionKey: "settings.tintAndBlurTheFullBannerWhen", title: "横幅毛玻璃层", description: "为整张内嵌横幅添加色调和柔焦", keywords: ["玻璃", "模糊"] },
            { id: "homepage.title.glass-color-source", titleKey: "settings.glassColorSource", descriptionKey: "settings.search.title.glassColorSource.description", title: "毛玻璃颜色来源", description: "选择主题色或自定义颜色" },
            { id: "homepage.title.glass-color", titleKey: "settings.glassColor", descriptionKey: "settings.search.title.glassColor.description", title: "毛玻璃颜色", description: "设置毛玻璃背景颜色" },
            { id: "homepage.title.glass-opacity", titleKey: "settings.glassOpacity", descriptionKey: "settings.search.title.glassOpacity.description", title: "毛玻璃浓度", description: "设置毛玻璃背景透明度" },
            { id: "homepage.title.glass-blur", titleKey: "settings.blurStrength", descriptionKey: "settings.search.title.glassBlur.description", title: "模糊强度", description: "设置横幅毛玻璃的模糊程度" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "title", section: "状态语", sectionKey: "settings.statusText", scope: "current-device" },
        [
            { id: "homepage.status.mode", titleKey: "settings.statusTextSource", descriptionKey: "settings.search.status.mode.description", title: "状态语来源", description: "选择自定义或 AI 生成主页状态语" },
            { id: "homepage.status.text", titleKey: "settings.customStatusText", descriptionKey: "settings.search.status.text.description", title: "自定义状态语", description: "设置主页标题下方的状态文字", keywords: ["变量"] },
            { id: "homepage.status.prompt", titleKey: "settings.generationPrompt", descriptionKey: "settings.setTheToneAndFormatOfThe", title: "生成提示语", description: "控制 AI 状态语的风格和格式", keywords: ["prompt"], requiresAdvanced: true },
            { id: "homepage.status.max-chars", titleKey: "settings.characterLimit", descriptionKey: "settings.search.status.maxChars.description", title: "返回字符上限", description: "限制 AI 状态语的最大长度", requiresAdvanced: true },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "button", section: "快捷按钮管理", sectionKey: "settings.manageQuickButtons", scope: "current-device" },
        [
            { id: "homepage.buttons.manage", titleKey: "settings.manageQuickButtons", descriptionKey: "settings.search.buttons.manage.description", title: "快捷按钮管理", description: "新增、删除、排序并配置主页快捷按钮", target: "section" },
            { id: "homepage.buttons.add-widget", titleKey: "shell.button.addWidget", descriptionKey: "settings.search.buttons.addWidget.description", title: "添加组件", description: "设置主页快捷栏的添加组件入口", keywords: ["加组件", "新增组件"] },
            { id: "homepage.buttons.templates", titleKey: "shell.button.templateCenter", descriptionKey: "settings.search.buttons.templates.description", title: "布局模板", description: "设置主页快捷栏的布局模板入口", keywords: ["主页模板", "换布局"] },
            { id: "homepage.buttons.label", titleKey: "settings.buttonLabel", descriptionKey: "settings.search.buttons.label.description", title: "按钮标签", description: "修改选中快捷按钮显示的文字" },
            { id: "homepage.buttons.shortcut", titleKey: "settings.shortcut", descriptionKey: "settings.search.buttons.shortcut.description", title: "快捷键", description: "为选中的主页按钮设置组合快捷键" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "widgets", section: "组件布局", sectionKey: "settings.widgetLayout", scope: "current-device" },
        [
            { id: "homepage.widgets.columns", titleKey: "settings.widgetsPerRow", descriptionKey: "settings.setTheNumberOfWidgetsPerRow", title: "每行组件数量", description: "设置主页每行显示的组件个数" },
            { id: "homepage.widgets.gap", titleKey: "settings.widgetSpacing", descriptionKey: "settings.search.widgets.gap.description", title: "组件间距", description: "设置主页组件之间的间距" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "widgets", section: "组件分区导航", sectionKey: "shell.widgetSections", scope: "current-device", requiresAdvanced: true },
        [
            { id: "homepage.widgets.sections", titleKey: "settings.showSectionNavigation", descriptionKey: "settings.search.widgets.sections.description", title: "启用分区导航", description: "将主页组件划分到可切换的分区" },
            { id: "homepage.widgets.section-align", titleKey: "settings.sectionAlignment", descriptionKey: "settings.search.widgets.sectionAlign.description", title: "导航对齐", description: "设置组件分区导航的水平位置" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "widgets", section: "快速笔记", sectionKey: "command.quickNotes", scope: "all-devices" },
        [
            { id: "homepage.widgets.quick-notes", titleKey: "settings.enableQuickNotes", descriptionKey: "settings.search.widgets.quickNotes.description", title: "开启快速笔记", description: "启用主页快速笔记入口" },
            { id: "homepage.widgets.quick-notes-doc", titleKey: "settings.notesDestination", descriptionKey: "settings.search.widgets.quickNotesDoc.description", title: "笔记存放位置", description: "设置快速笔记写入的思源文档 ID" },
            { id: "homepage.widgets.quick-notes-position", titleKey: "settings.insertPosition", descriptionKey: "settings.search.widgets.quickNotesPosition.description", title: "添加位置", description: "选择新笔记添加到文档顶部或底部" },
            { id: "homepage.widgets.quick-notes-time", titleKey: "settings.addATimestamp", descriptionKey: "settings.search.widgets.quickNotesTime.description", title: "启用时间戳", description: "在快速笔记内容前添加创建时间" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "widgets", section: "任务管理 Plus", sectionKey: "widget.taskManPlus.title", scope: "all-devices" },
        [
            { id: "homepage.widgets.task-editor", titleKey: "settings.enableTaskEditor", descriptionKey: "settings.search.widgets.taskEditor.description", title: "开启任务编辑器", description: "启用任务管理 Plus 编辑功能" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "widgets", section: "文档预览", sectionKey: "settings.documentPreview", scope: "all-devices" },
        [
            { id: "homepage.widgets.preview-mode", titleKey: "settings.defaultPreviewMode", descriptionKey: "settings.search.widgets.previewMode.description", title: "默认预览模式", description: "设置文档悬浮预览默认使用的模式" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "indexing", scope: "all-devices" },
        [
            { id: "homepage.indexing.all", titleKey: "settings.indexOperations", descriptionKey: "settings.search.indexing.all.description", title: "检索总操作", description: "统一检查或重建主页组件检索数据", target: "section" },
            { id: "homepage.indexing.favorites", titleKey: "settings.favoriteDocumentsIndex", descriptionKey: "settings.search.indexing.favorites.description", title: "收藏文档索引", description: "管理收藏文档组件使用的索引", target: "section" },
            { id: "homepage.indexing.refresh-favorites", titleKey: "settings.refreshTheFavoritesIndex", descriptionKey: "settings.search.indexing.refreshFavorites.description", section: "收藏文档索引", sectionKey: "settings.favoriteDocumentsIndex", title: "刷新收藏索引", description: "检查收藏中的失效文档", keywords: ["刷新收藏", "更新收藏索引"] },
            { id: "homepage.indexing.review", titleKey: "settings.documentReviewIndex", descriptionKey: "settings.search.indexing.review.description", title: "复习文档索引", description: "管理复习文档组件使用的索引", target: "section" },
            { id: "homepage.indexing.tasks", titleKey: "settings.taskIndex", descriptionKey: "settings.search.indexing.tasks.description", title: "任务索引", description: "管理任务组件使用的索引", target: "section" },
            { id: "homepage.indexing.rebuild-tasks", titleKey: "settings.rebuildTheTaskIndex", descriptionKey: "settings.search.indexing.rebuildTasks.description", section: "任务索引", sectionKey: "settings.taskIndex", title: "重建任务索引", description: "根据任务块重建本地任务索引", keywords: ["任务重建", "重建任务"] },
            { id: "homepage.indexing.clean-empty-docs", titleKey: "shell.button.cleanEmptyDocs", descriptionKey: "settings.search.indexing.cleanEmptyDocs.description", section: "数据维护", sectionKey: "settings.dataMaintenance", title: "清理空文档", description: "打开空文档检查与清理窗口", keywords: ["删空文档", "删除空文档", "空白文档清理"] },
            { id: "homepage.indexing.heatmap", titleKey: "settings.heatmapIndex", descriptionKey: "settings.search.indexing.heatmap.description", title: "热力图索引", description: "管理热力图组件使用的数据索引", target: "section" },
            { id: "homepage.indexing.statistics", titleKey: "settings.statisticsIndex", descriptionKey: "settings.search.indexing.statistics.description", title: "统计卡片索引", description: "管理统计卡片使用的数据索引", target: "section" },
            { id: "homepage.indexing.diary", titleKey: "settings.search.indexing.diary.title", descriptionKey: "settings.search.indexing.diary.description", title: "强化日记索引", description: "管理强化日记及项目记录索引", target: "section" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "devices", section: "当前设备", sectionKey: "settings.search.banner.scope", scope: "current-device" },
        [
            { id: "homepage.devices.reset", titleKey: "settings.resetCurrentLayout", descriptionKey: "settings.search.devices.reset.description", title: "重置当前界面", description: "清空当前设备桌面主页布局，不删除业务数据", keywords: ["恢复", "清空"] },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "styles", section: "页脚", sectionKey: "settings.footer", scope: "current-device", requiresAdvanced: true },
        [
            { id: "homepage.styles.footer", titleKey: "settings.showFooter", descriptionKey: "settings.showACustomFooterAtTheBottom", title: "显示页脚", description: "在主页底部显示自定义页脚内容" },
            { id: "homepage.styles.footer-content", titleKey: "settings.footerContent", descriptionKey: "settings.search.styles.footerContent.description", title: "页脚内容", description: "设置主页页脚显示的 HTML 内容" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "styles", section: "鼠标样式", sectionKey: "settings.pointerStyle", scope: "current-device", requiresAdvanced: true },
        [
            { id: "homepage.styles.cursor", titleKey: "settings.pointerIcon", descriptionKey: "settings.chooseACustomPointer", title: "鼠标图标", description: "选择自定义鼠标指针样式" },
            { id: "homepage.styles.cursor-global", titleKey: "settings.applyGlobally", descriptionKey: "settings.search.styles.cursorGlobal.description", title: "应用于全局", description: "将鼠标样式应用到整个思源笔记", keywords: ["鼠标"] },
            { id: "homepage.styles.mouse-trail", titleKey: "settings.pointerTrail", descriptionKey: "settings.showATrailWhenThePointerMoves", title: "鼠标轨迹", description: "显示鼠标移动轨迹效果" },
            { id: "homepage.styles.click-effect", titleKey: "settings.clickEffect", descriptionKey: "settings.showTextWhenYouClick", title: "点击特效", description: "点击时显示特效文字" },
            { id: "homepage.styles.click-content", titleKey: "settings.effectText", descriptionKey: "settings.search.styles.clickContent.description", title: "特效内容", description: "设置点击特效随机显示的文字" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "styles", section: "背景图片", sectionKey: "settings.backgroundImage", scope: "current-device", requiresAdvanced: true },
        [
            { id: "homepage.styles.background", titleKey: "settings.showBackgroundImage", descriptionKey: "settings.search.styles.background.description", title: "开启背景图片", description: "为主页或思源界面显示背景图片" },
            { id: "homepage.styles.background-global", titleKey: "settings.applyGlobally", descriptionKey: "settings.search.styles.backgroundGlobal.description", title: "应用于全局", description: "将背景图片应用到整个思源笔记", keywords: ["背景"] },
            { id: "homepage.styles.background-source", titleKey: "settings.imageSource", descriptionKey: "settings.search.styles.backgroundSource.description", title: "图片来源", description: "选择本地或网络背景图片" },
            { id: "homepage.styles.background-image", titleKey: "settings.chooseImage", descriptionKey: "settings.search.styles.backgroundImage.description", title: "选择图片", description: "选择本地背景图片" },
            { id: "homepage.styles.background-url", titleKey: "settings.imageAddress", descriptionKey: "settings.search.styles.backgroundUrl.description", title: "图片地址", description: "设置远程背景图片地址" },
            { id: "homepage.styles.background-opacity", titleKey: "mobile.opacity", descriptionKey: "settings.search.styles.backgroundOpacity.description", title: "透明度", description: "设置背景图片显示强度" },
            { id: "homepage.styles.background-blur", titleKey: "settings.blur", descriptionKey: "settings.search.styles.backgroundBlur.description", title: "模糊", description: "设置背景图片虚化强度" },
        ],
    ),
    ...defineSettings(
        { mainTab: "homepage", subTab: "styles", section: "飘落特效", sectionKey: "settings.fallingEffects", scope: "current-device", requiresAdvanced: true },
        [
            { id: "homepage.styles.falling", titleKey: "settings.showFallingEffects", descriptionKey: "settings.showFallingShapesOnThePage", title: "开启飘落特效", description: "在页面上显示飘落动画" },
            { id: "homepage.styles.falling-global", titleKey: "settings.applyGlobally", descriptionKey: "settings.search.styles.fallingGlobal.description", title: "应用于全局", description: "将飘落特效应用到整个思源笔记", keywords: ["飘落"] },
            { id: "homepage.styles.falling-icon", titleKey: "settings.shape", descriptionKey: "settings.search.styles.fallingIcon.description", title: "飘落图形", description: "选择飘落使用的图形样式" },
            { id: "homepage.styles.falling-density", titleKey: "settings.density", descriptionKey: "settings.search.styles.fallingDensity.description", title: "密度", description: "设置飘落图形数量", keywords: ["飘落"] },
            { id: "homepage.styles.falling-speed", titleKey: "settings.speed", descriptionKey: "settings.search.styles.fallingSpeed.description", title: "速度", description: "设置飘落图形下落速度", keywords: ["飘落"] },
        ],
    ),
    ...defineSettings(
        { mainTab: "aiKnowledgeBase", subTab: "models", section: "模型与服务", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "ai.models.providers", titleKey: "settings.nav.aiKnowledgeBase.models", title: "模型与服务", descriptionKey: "settings.search.aiKnowledgeBase.models.providers.description", description: "配置全局模型供应商、API Key 和默认模型", keywords: ["大模型", "provider", "API Key"], target: "section" },
        ],
    ),
    ...defineSettings(
        { mainTab: "aiKnowledgeBase", subTab: "entries", section: "AI 知识库", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "ai.entries.dock", titleKey: "ai.settings.showChatInRightDock", title: "开启侧边栏对话", descriptionKey: "settings.search.aiKnowledgeBase.entries.dock.description", description: "在右侧侧边栏启用 AI 知识库入口" },
            { id: "ai.entries.tab", titleKey: "ai.settings.showChatInANewTab", title: "开启标签页对话", descriptionKey: "ai.settings.addAShortcutToOpenAiKnowledgeBaseInA", description: "在左上角显示 AI 知识库标签页入口" },
        ],
    ),
    ...defineSettings(
        { mainTab: "aiKnowledgeBase", subTab: "status", section: "状态语 AI 生成", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "ai.status.model", titleKey: "ai.settings.greetingModel", title: "状态语 AI 模型", descriptionKey: "settings.search.aiKnowledgeBase.status.model.description", description: "独立选择主页状态语使用的大模型" },
            { id: "ai.status.thinking", titleKey: "ai.settings.greetingReasoningMode", title: "状态语思考模式", descriptionKey: "settings.search.aiKnowledgeBase.status.thinking.description", description: "控制状态语生成时是否允许模型思考" },
        ],
    ),
    ...defineSettings(
        { mainTab: "aiKnowledgeBase", subTab: "selection", section: "编辑器选区 AI 工具栏", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "ai.selection.enabled", titleKey: "ai.settings.enableSelectionAiToolbar", title: "启用选区 AI 工具栏", descriptionKey: "settings.search.aiKnowledgeBase.selection.enabled.description", description: "划选正文文字后显示 AI 操作入口", keywords: ["划词", "选中文字"] },
            { id: "ai.selection.skills", titleKey: "settings.search.aiKnowledgeBase.selection.skills.title", title: "选区 AI 技能", descriptionKey: "settings.search.aiKnowledgeBase.selection.skills.description", description: "新增、编辑、排序和启停选区处理技能", keywords: ["翻译", "润色", "总结"], target: "section" },
        ],
    ),
    ...defineSettings(
        { mainTab: "aiKnowledgeBase", subTab: "webSearch", section: "全局联网搜索", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "ai.web-search.settings", titleKey: "settings.search.aiKnowledgeBase.webSearch.settings.title", title: "联网搜索设置", descriptionKey: "settings.search.aiKnowledgeBase.webSearch.settings.description", description: "配置原生搜索优先级、fallback 服务、域名和网页读取策略", keywords: ["联网", "搜索", "web search", "fallback"], target: "section" },
        ],
    ),
    ...defineSettings(
        { mainTab: "aiKnowledgeBase", subTab: "workbenches", section: "临时工作台", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "ai.workbenches.manage", titleKey: "settings.search.aiKnowledgeBase.workbenches.manage.title", title: "临时工作台管理", descriptionKey: "settings.search.aiKnowledgeBase.workbenches.manage.description", description: "查看、打开和删除所有 Agent 入口生成的临时工作台", keywords: ["工作台", "AI 卡片", "空间占用"], target: "section" },
        ],
    ),
    ...defineSettings(
        { mainTab: "aiKnowledgeBase", subTab: "memory", section: "记忆中枢", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "ai.memory.enabled", titleKey: "ai.memory.useMemoryCenter", title: "使用记忆中枢", descriptionKey: "settings.search.aiKnowledgeBase.memory.enabled.description", description: "让所有授权 Agent 入口共享长期用户记忆", keywords: ["全局记忆", "个人偏好", "长期记忆"] },
            { id: "ai.memory.learn", titleKey: "ai.memory.allowAutomaticLearning", title: "允许 AI 自动学习", descriptionKey: "settings.search.aiKnowledgeBase.memory.learn.description", description: "从稳定、重要且明确的用户事实中形成和更新记忆", keywords: ["自动学习", "进化", "越用越懂"] },
            { id: "ai.memory.manage", titleKey: "settings.search.aiKnowledgeBase.memory.manage.title", title: "管理长期记忆", descriptionKey: "settings.search.aiKnowledgeBase.memory.manage.description", description: "搜索、编辑、置顶和删除 Agent 形成的用户记忆", keywords: ["编辑记忆", "遗忘", "删除"], target: "section" },
        ],
    ),
    ...defineSettings(
        { mainTab: "aiKnowledgeBase", subTab: "automation", section: "自动化中心", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "ai.automation.jobs", titleKey: "settings.search.aiKnowledgeBase.automation.jobs.title", title: "自动化任务", descriptionKey: "settings.search.aiKnowledgeBase.automation.jobs.description", description: "创建和管理定时提醒、后台 Agent 与变化监测", keywords: ["定时任务", "心跳", "提醒", "监控"], target: "section" },
            { id: "ai.automation.runs", titleKey: "settings.search.aiKnowledgeBase.automation.runs.title", title: "自动化运行记录", descriptionKey: "settings.search.aiKnowledgeBase.automation.runs.description", description: "查看任务执行状态、结果和失败原因", keywords: ["日志", "历史", "后台任务"], target: "section" },
        ],
    ),
    ...defineSettings(
        { mainTab: "notifyBridge", subTab: "desktop", section: "桌面系统通知", sectionKey: "notifications.center.desktopNotifications", scope: "current-device", requiresAdvanced: true },
        [
            { id: "notify.desktop.enabled", titleKey: "notifications.center.enableDesktopNotifications", descriptionKey: "notifications.search.desktopEnabled", title: "开启桌面系统通知", description: "通过操作系统通知中心显示提醒" },
            { id: "notify.desktop.permission", titleKey: "notifications.center.notificationPermission", descriptionKey: "notifications.search.desktopPermission", title: "通知权限", description: "查看当前系统通知授权状态" },
            { id: "notify.desktop.duration", titleKey: "notifications.center.displayDuration", descriptionKey: "notifications.search.desktopDuration", title: "显示时长", description: "设置桌面通知自动关闭时间" },
            { id: "notify.desktop.max-body", titleKey: "notifications.center.maximumMessageLength", descriptionKey: "notifications.search.desktopBody", title: "最大正文字数", description: "限制桌面通知正文长度" },
            { id: "notify.desktop.urgent", titleKey: "notifications.center.highlightErrorsAndUrgentMessages", descriptionKey: "notifications.search.desktopUrgent", title: "错误和紧急通知样式", description: "为高优先级通知增加警示标识" },
        ],
    ),
    ...defineSettings(
        { mainTab: "notifyBridge", subTab: "mobile", section: "移动端系统通知", sectionKey: "notifications.center.mobileNotifications", scope: "mobile-shared", requiresAdvanced: true },
        [
            { id: "notify.mobile.enabled", titleKey: "notifications.center.enableMobileNotifications", descriptionKey: "notifications.center.registerLocalNotificationsOnThisPhone", title: "开启移动通知", description: "在原生手机端注册本地通知计划" },
            { id: "notify.mobile.behavior", titleKey: "notifications.center.displayDurationDetail", descriptionKey: "notifications.center.keepSystemNotificationsVisible", title: "通知持续方式", description: "控制移动系统通知是否持续显示" },
            { id: "notify.mobile.days", titleKey: "notifications.center.daysToPlanAhead", descriptionKey: "notifications.search.mobileDays", title: "未来计划天数", description: "生成未来指定天数的固定通知" },
            { id: "notify.mobile.status", titleKey: "notifications.center.planStatus", descriptionKey: "notifications.search.mobileStatus", title: "通知计划状态", description: "查看已注册计划和最近对账信息" },
            { id: "notify.mobile.plan", titleKey: "notifications.center.plansOnThisDevice", descriptionKey: "notifications.search.mobilePlan", title: "当前设备计划", description: "重新生成或清理当前设备通知计划" },
        ],
    ),
    ...defineSettings(
        { mainTab: "notifyBridge", subTab: "external", section: "外联通知", sectionKey: "notifications.center.externalNotifications", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "notify.external.enabled", titleKey: "notifications.center.enableExternalNotifications", descriptionKey: "notifications.search.externalEnabled", title: "开启外联通知", description: "向 Webhook 或飞书渠道投递通知" },
            { id: "notify.external.rate-limit", titleKey: "notifications.center.rateLimitPerChannel", descriptionKey: "notifications.search.externalLimit", title: "按渠道限流", description: "限制同一渠道的连续发送频率" },
            { id: "notify.external.interval", titleKey: "notifications.center.minimumSendInterval", descriptionKey: "notifications.search.externalInterval", title: "最小发送间隔", description: "设置同一渠道两次发送的最短间隔" },
            { id: "notify.external.dedupe", titleKey: "notifications.center.inMemoryDeduplication", descriptionKey: "notifications.search.externalDedupe", title: "内存去重", description: "在指定时间窗口内忽略重复通知" },
            { id: "notify.external.channels", titleKey: "notifications.center.channels", descriptionKey: "notifications.search.externalChannels", title: "通知渠道", description: "管理 Webhook 和飞书通知渠道" },
        ],
    ),
    ...defineSettings(
        { mainTab: "notifyBridge", subTab: "history", section: "最近投递结果", sectionKey: "notifications.center.recentDeliveries", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "notify.history", titleKey: "notifications.center.recentDeliveries", descriptionKey: "notifications.search.history", title: "通知发送历史", description: "查看最近通知投递结果和失败原因", keywords: ["日志", "记录"], target: "section" },
        ],
    ),
    ...defineSettings(
        { mainTab: "robotAssistant", subTab: "general", section: "机器人助手", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "robot.general.enabled", titleKey: "robot.enableRobotAssistant", title: "启用机器人助手", descriptionKey: "settings.search.robotAssistant.general.enabled.description", description: "启用远程机器人接入" },
            { id: "robot.general.provider", titleKey: "robot.activeRobot", title: "当前使用的机器人", descriptionKey: "settings.search.robotAssistant.general.provider.description", description: "选择当前运行的机器人渠道" },
            { id: "robot.general.device", titleKey: "robot.hostDevice", title: "运行设备", descriptionKey: "settings.search.robotAssistant.general.device.description", description: "指定负责连接机器人的设备" },
        ],
    ),
    ...defineSettings(
        { mainTab: "robotAssistant", subTab: "general", section: "运行限制", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "robot.limits.length", titleKey: "robot.messageAndReplyLengths", title: "消息 / 回复长度", descriptionKey: "settings.search.robotAssistant.limits.length.description", description: "设置机器人输入和回复长度限制" },
            { id: "robot.limits.timeout", titleKey: "robot.concurrencyAndTimeouts", title: "并发与超时", descriptionKey: "settings.search.robotAssistant.limits.timeout.description", description: "设置 Agent 并发和模型、整轮超时" },
            { id: "robot.limits.context", titleKey: "robot.remoteConversationContext", title: "远程对话上下文", descriptionKey: "settings.search.robotAssistant.limits.context.description", description: "设置机器人保留的历史消息数量" },
        ],
    ),
    ...defineSettings(
        { mainTab: "robotAssistant", subTab: "wechat", section: "微信机器人", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "robot.wechat.chat", titleKey: "robot.directAndGroupChats", title: "私聊 / 群聊", descriptionKey: "settings.search.robotAssistant.wechat.chat.description", description: "配置微信机器人可处理的消息类型" },
            { id: "robot.wechat.allow-list", titleKey: "robot.allowedUserAndChatIds", title: "允许的用户 ID / 聊天 ID", descriptionKey: "settings.search.robotAssistant.wechat.allowList.description", description: "限制可以使用机器人的微信账号或会话" },
        ],
    ),
    ...defineSettings(
        { mainTab: "robotAssistant", subTab: "feishu", section: "飞书机器人", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "robot.feishu.app-id", title: "App ID", descriptionKey: "settings.search.robotAssistant.feishu.appId.description", description: "设置飞书机器人应用 ID" },
            { id: "robot.feishu.secret", title: "App Secret", descriptionKey: "settings.search.robotAssistant.feishu.secret.description", description: "设置飞书机器人应用密钥" },
            { id: "robot.feishu.chat", titleKey: "robot.directAndGroupChats", title: "私聊 / 群聊", descriptionKey: "settings.search.robotAssistant.feishu.chat.description", description: "配置飞书机器人可处理的消息类型" },
            { id: "robot.feishu.allow-list", titleKey: "robot.allowedUserAndGroupIds", title: "允许的用户 ID / 群 ID", descriptionKey: "settings.search.robotAssistant.feishu.allowList.description", description: "限制可以使用机器人的飞书账号或群聊" },
        ],
    ),
    ...defineSettings(
        { mainTab: "robotAssistant", subTab: "qq", section: "QQ 机器人", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "robot.qq.platform", titleKey: "robot.developerPlatform", title: "开放平台", descriptionKey: "settings.search.robotAssistant.qq.platform.description", description: "打开 QQ 机器人开放平台" },
            { id: "robot.qq.app-id", title: "App ID", descriptionKey: "settings.search.robotAssistant.qq.appId.description", description: "设置 QQ 机器人应用 ID" },
            { id: "robot.qq.secret", title: "App Secret", descriptionKey: "settings.search.robotAssistant.qq.secret.description", description: "设置 QQ 机器人应用密钥" },
            { id: "robot.qq.chat", titleKey: "robot.directAndGroupChats", title: "私聊 / 群聊", descriptionKey: "settings.search.robotAssistant.qq.chat.description", description: "配置 QQ 机器人可处理的消息类型" },
            { id: "robot.qq.allow-list", titleKey: "robot.allowedUserAndGroupIds", title: "允许的用户 ID / 群 ID", descriptionKey: "settings.search.robotAssistant.qq.allowList.description", description: "限制可以使用机器人的 QQ 账号或群聊" },
        ],
    ),
    ...defineSettings(
        { mainTab: "robotAssistant", subTab: "agent", section: "Agent 模型", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "robot.agent.model", titleKey: "robot.agentModel2", title: "执行模型", descriptionKey: "settings.search.robotAssistant.agent.model.description", description: "选择机器人 Agent 使用的大模型" },
        ],
    ),
    ...defineSettings(
        { mainTab: "robotAssistant", subTab: "agent", section: "机器人可使用的 AI 工具", scope: "all-devices", requiresAdvanced: true },
        [
            { id: "robot.agent.write-policy", titleKey: "robot.defaultWritePolicy", title: "默认写操作策略", descriptionKey: "settings.search.robotAssistant.agent.writePolicy.description", description: "设置机器人执行写工具时的默认确认方式" },
            { id: "robot.agent.tools", titleKey: "settings.search.robotAssistant.agent.tools.title", title: "机器人 AI 工具", descriptionKey: "settings.search.robotAssistant.agent.tools.description", description: "逐项设置机器人允许使用的 Agent 工具", keywords: ["权限", "工具白名单"], target: "section" },
        ],
    ),
];

interface TabLabel {
    label: string;
    labelKey: StaticMessageKey;
}

const MAIN_TAB_LABELS = new Map(mainTabs.map((tab) => [tab.key, tab]));
const SUB_TAB_LABELS: Partial<Record<HomepageSettingMainTab, ReadonlyMap<SettingSearchSubTab, TabLabel>>> = {
    homepage: new Map(subTabs.map((tab) => [tab.key, tab])),
    aiKnowledgeBase: new Map(AI_KNOWLEDGE_BASE_SUB_TABS.map((tab) => [tab.id, tab])),
    notifyBridge: new Map(NOTIFICATION_CENTER_SUB_TABS.map((tab) => [tab.id, tab])),
    robotAssistant: new Map(ROBOT_ASSISTANT_SUB_TABS.map((tab) => [tab.id, tab])),
};

function projectEntry(entry: SettingSearchEntry, t?: I18n["t"]) {
    const mainTab = MAIN_TAB_LABELS.get(entry.mainTab);
    const subTab = entry.subTab ? SUB_TAB_LABELS[entry.mainTab]?.get(entry.subTab) : undefined;
    return {
        title: t && entry.titleKey ? t(entry.titleKey) : entry.title,
        description: t && entry.descriptionKey ? t(entry.descriptionKey) : entry.description,
        section: t && entry.sectionKey ? t(entry.sectionKey) : entry.section,
        mainTabLabel: (t && mainTab ? t(mainTab.labelKey) : mainTab?.label) ?? entry.mainTab,
        subTabLabel: t && subTab ? t(subTab.labelKey) : subTab?.label,
        scopeLabel: t ? t(SCOPE_KEYS[entry.scope]) : SETTING_SCOPE_LABELS[entry.scope],
    };
}

function normalizeSearchText(value: string): string {
    return value.toLocaleLowerCase().replace(/[\s·/—_-]+/g, "");
}

function scoreEntry(entry: ReturnType<typeof projectEntry>, keywords: readonly string[], normalizedQuery: string): number {
    const title = normalizeSearchText(entry.title);
    const description = normalizeSearchText(entry.description);
    const section = normalizeSearchText(entry.section ?? "");
    const path = normalizeSearchText(`${entry.mainTabLabel}${entry.subTabLabel ?? ""}`);
    const scope = normalizeSearchText(entry.scopeLabel);
    if (title === normalizedQuery) return 120;
    if (keywords.includes(normalizedQuery)) return 104;
    if (title.startsWith(normalizedQuery)) return 100;
    if (title.includes(normalizedQuery)) return 80;
    if (keywords.some((keyword) => keyword.includes(normalizedQuery))) return 62;
    if (section.includes(normalizedQuery)) return 48;
    if (description.includes(normalizedQuery)) return 38;
    if (path.includes(normalizedQuery)) return 24;
    if (scope.includes(normalizedQuery)) return 18;
    return 0;
}

export function searchHomepageSettings(query: string, limit = 12, translate?: I18n["t"]): SettingSearchResult[] {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return [];
    const english = getPluginI18n().t;
    return SETTINGS_SEARCH_REGISTRY
        .map((entry) => {
            const original = projectEntry(entry);
            const localized = translate ? projectEntry(entry, translate) : original;
            const keywords = [
                ...(entry.keywords ?? []),
                ...(entry.requiresAdvanced ? ["会员", "VIP", "高级", "Premium"] : []),
            ].map(normalizeSearchText);
            return {
                ...entry,
                ...localized,
                sourceTitle: entry.title,
                sourceSection: entry.section,
                pathLabel: [localized.mainTabLabel, localized.subTabLabel, localized.section].filter(Boolean).join(" › "),
                score: Math.max(
                    scoreEntry(original, keywords, normalizedQuery),
                    scoreEntry(projectEntry(entry, english), keywords, normalizedQuery),
                ),
            } satisfies SettingSearchResult;
        })
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "zh-CN"))
        .slice(0, limit);
}

export function getHomepageSettingSearchRegistry(): readonly SettingSearchEntry[] {
    return SETTINGS_SEARCH_REGISTRY;
}
