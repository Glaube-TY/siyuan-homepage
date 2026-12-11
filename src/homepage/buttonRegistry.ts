import type { I18n, StaticMessageKey } from "@/i18n/createI18n";

export interface HomepageButtonItem {
    id: number;
    label: string;
    checked: boolean;
    shortcut: string;
    order: number;
    action?: string;
}

export const CORE_ACTIONS = ["search", "diary", "aiKnowledgeBase", "addWidget", "templateCenter", "cleanEmptyDocs", "settings"] as const;
export type CoreAction = typeof CORE_ACTIONS[number];
export const HOMEPAGE_CONTEXT_ONLY_ACTIONS = ["settings"] as const satisfies readonly CoreAction[];
export type HomepageContextOnlyAction = typeof HOMEPAGE_CONTEXT_ONLY_ACTIONS[number];

const QUICK_ACTIONS = ["search", "diary", "aiKnowledgeBase", "addWidget", "templateCenter", "cleanEmptyDocs"] as const satisfies readonly CoreAction[];

interface BuiltinButtonDefinition {
    id: number;
    label: string;
    icon: string;
    labelKey: StaticMessageKey;
    shortcut: string;
    checked: boolean;
}

const BUILTIN_BUTTONS: Record<CoreAction, BuiltinButtonDefinition> = {
    search: { id: 1728000000000, label: "搜索笔记", labelKey: "shell.button.search", icon: "iconSearch", shortcut: "Ctrl+P", checked: true },
    diary: { id: 1728000001000, label: "今日日记", labelKey: "shell.button.diary", icon: "iconCalendar", shortcut: "Alt+5", checked: true },
    aiKnowledgeBase: { id: 1728000001500, label: "AI 知识库", labelKey: "widget.notebrain.title", icon: "iconNotebrain", shortcut: "", checked: true },
    addWidget: { id: 1728000002000, label: "添加组件", labelKey: "shell.button.addWidget", icon: "iconAdd", shortcut: "", checked: true },
    templateCenter: { id: 1728000002400, label: "布局模板", labelKey: "shell.button.templateCenter", icon: "iconMarkdown", shortcut: "", checked: false },
    cleanEmptyDocs: { id: 1728000002500, label: "清理空文档", labelKey: "shell.button.cleanEmptyDocs", icon: "iconTrashcan", shortcut: "", checked: false },
    settings: { id: 1728000003000, label: "主页设置", labelKey: "settings.home.title", icon: "iconSettings", shortcut: "", checked: true },
};

const LABEL_TO_ACTION: Record<string, CoreAction> = {
    "🔍 搜索笔记": "search",
    "搜索笔记": "search",
    "📅 今日日记": "diary",
    "今日日记": "diary",
    "🤖 AI 知识库": "aiKnowledgeBase",
    "AI 知识库": "aiKnowledgeBase",
    "AI知识库": "aiKnowledgeBase",
    "➕ 添加组件": "addWidget",
    "添加组件": "addWidget",
    "🎨 布局模板": "templateCenter",
    "布局模板": "templateCenter",
    "🧹 清理空文档": "cleanEmptyDocs",
    "清理空文档": "cleanEmptyDocs",
    "⚙ 主页设置": "settings",
    "⚙️ 主页设置": "settings",
    "主页设置": "settings",
};

export function createBuiltinButton(action: CoreAction, order = 0): HomepageButtonItem {
    const definition = BUILTIN_BUTTONS[action];
    return {
        id: definition.id,
        label: definition.label,
        checked: definition.checked,
        shortcut: definition.shortcut,
        action,
        order,
    };
}

export function isHomepageContextOnlyAction(action: string | undefined): action is HomepageContextOnlyAction {
    return Boolean(action && (HOMEPAGE_CONTEXT_ONLY_ACTIONS as readonly string[]).includes(action));
}

export function createDefaultButtons(): HomepageButtonItem[] {
    return QUICK_ACTIONS.map((action, order) => createBuiltinButton(action, order));
}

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

function normalizeBoolean(value: unknown, defaultValue: boolean): boolean {
    return typeof value === "boolean" ? value : defaultValue;
}

export function normalizeButtonsList(rawList: unknown): HomepageButtonItem[] {
    if (!Array.isArray(rawList)) {
        return createDefaultButtons();
    }
    if (rawList.length === 0) return [];

    const normalized = rawList.map((item, index): HomepageButtonItem => {
        const raw = item as Record<string, unknown>;
        let action: string | undefined = typeof raw?.action === "string" ? raw.action : undefined;

        // 对旧默认按钮按 label 回填 action
        if (!action && raw?.label && typeof raw.label === "string") {
            action = LABEL_TO_ACTION[raw.label];
        }

        return {
            id: normalizeNumber(raw?.id, Date.now() + index),
            label: normalizeString(raw?.label, ""),
            checked: normalizeBoolean(raw?.checked, true),
            shortcut: normalizeString(raw?.shortcut, ""),
            order: normalizeNumber(raw?.order, index),
            action,
        };
    }).filter((item) => !isHomepageContextOnlyAction(item.action));

    if (normalized.length === 0) {
        return createDefaultButtons();
    }

    // 新增入口追加到已保存按钮之后，已有勾选状态保持原样。
    let maxOrder = Math.max(...normalized.map((item) => item.order));
    for (const action of ["cleanEmptyDocs", "templateCenter", "aiKnowledgeBase", "addWidget"] as const) {
        if (normalized.some((item) => item.action === action)) continue;
        const button = createBuiltinButton(action, ++maxOrder);
        normalized.push(action === "addWidget" ? { ...button, checked: false } : button);
    }

    for (const item of normalized) {
        if (item.action && CORE_ACTIONS.includes(item.action as CoreAction)) {
            const definition = BUILTIN_BUTTONS[item.action as CoreAction];
            item.shortcut = definition.shortcut;
        }
    }

    return normalized
        .map((item, index) => ({ item, index }))
        .sort((a, b) => a.item.order - b.item.order || a.index - b.index)
        .map(({ item }, order) => ({ ...item, order }));
}

export function isCoreButton(button: { action?: string; label: string }): boolean {
    return Boolean(button.action && CORE_ACTIONS.includes(button.action as CoreAction));
}

export interface ButtonActionMeta {
    action: string;
    title: string;
    icon: string;
    requiresAdvanced?: boolean;
    badge?: string;
    description: string;
    sourceText?: string;
    sourceName?: string;
    sourceUrl?: string;
    usage?: string[];
    safety?: string[];
}

const BUTTON_ACTION_META: Record<string, ButtonActionMeta> = {
    search: {
        action: "search",
        title: "搜索笔记",
        icon: BUILTIN_BUTTONS.search.icon,
        badge: "内置功能",
        description: "打开思源笔记的全局搜索，快速查找工作空间中的笔记内容。",
        usage: ["点击后打开思源全局搜索。", "也可以使用思源默认快捷键 Ctrl+P 调用。"],
    },
    diary: {
        action: "diary",
        title: "今日日记",
        icon: BUILTIN_BUTTONS.diary.icon,
        badge: "内置功能",
        description: "打开或创建当前日期的日记，快速进入今天的记录。",
        usage: ["点击后执行思源的今日日记命令。", "日记位置和模板遵循思源笔记自身设置。"],
    },
    addWidget: {
        action: "addWidget",
        title: "添加组件",
        icon: BUILTIN_BUTTONS.addWidget.icon,
        badge: "内置功能",
        description: "打开组件添加入口，用于向主页添加新的功能组件。",
        usage: [
            "点击后可以选择并添加主页组件。",
            "添加后组件会进入主页组件区，并参与当前布局。",
        ],
    },
    settings: {
        action: "settings",
        title: "主页设置",
        icon: BUILTIN_BUTTONS.settings.icon,
        badge: "内置功能",
        description: "打开主页设置窗口，用于调整主页行为、横幅、标题、按钮、组件和样式。",
        usage: [
            "点击后进入当前设置界面。",
            "这是插件主页配置的主要入口。",
        ],
    },
    aiKnowledgeBase: {
        action: "aiKnowledgeBase",
        title: "AI 知识库",
        icon: BUILTIN_BUTTONS.aiKnowledgeBase.icon,
        requiresAdvanced: true,
        badge: "内置功能",
        description: "打开 AI 知识库问答标签页，用于在主工作区中进行知识库对话。",
        usage: [
            "点击后打开 AI 知识库问答的新标签页。",
            "该入口使用标签页对话，不会打开右侧侧边栏。",
        ],
        safety: [
            "如果未启用标签页对话，会提示到主页设置中开启。",
        ],
    },
    cleanEmptyDocs: {
        action: "cleanEmptyDocs",
        title: "清理空文档",
        icon: BUILTIN_BUTTONS.cleanEmptyDocs.icon,
        badge: "迁移优化",
        description: "扫描当前工作空间中的空文档，支持预览、多选和删除前复检。",
        sourceText: "该功能来自作者的独立项目，已迁移并针对当前主页插件优化。",
        sourceName: "空文档清理工具",
        sourceUrl: "https://github.com/Glaube-TY/siyuan-empty-doc-cleaner",
        usage: [
            "点击快捷按钮后会打开清理空文档弹窗。",
            "弹窗会列出检测到的叶子空文档。",
            "可以先预览文档内容，再勾选需要删除的文档。",
        ],
        safety: [
            "默认只扫描叶子空文档，避免误删包含子文档的父文档。",
            "删除前会再次校验文档是否仍为空。",
            "删除前需要二次确认。",
        ],
    },
    templateCenter: {
        action: "templateCenter",
        title: "布局模板",
        icon: BUILTIN_BUTTONS.templateCenter.icon,
        requiresAdvanced: true,
        badge: "内置功能",
        description: "打开布局模板中心，保存和应用你自己的主页布局方案。",
        usage: [
            "点击后打开布局模板弹窗。",
            "会员用户可以把当前主页布局保存为模板。",
            "以后可以把模板中的新组件实例追加到当前主页或活动分栏。",
        ],
        safety: [
            "布局模板只作用于当前设备主主页。",
            "只保存布局和组件实例配置，不复制任务、项目等共享业务数据。",
            "不会修改侧边栏和移动端主页布局。",
        ],
    },
};

const BUTTON_META_KEYS: Record<string, {
    description: StaticMessageKey;
    usage: StaticMessageKey[];
    safety?: StaticMessageKey[];
}> = {
    search: { description: "settings.button.metadata.search.description", usage: ["settings.button.metadata.search.detail1", "settings.button.metadata.search.detail2"] },
    diary: { description: "settings.button.metadata.diary.description", usage: ["settings.button.metadata.diary.detail1", "settings.button.metadata.diary.detail2"] },
    addWidget: { description: "settings.button.metadata.addWidget.description", usage: ["settings.button.metadata.addWidget.detail1", "settings.button.metadata.addWidget.detail2"] },
    settings: { description: "settings.button.metadata.settings.description", usage: ["settings.button.metadata.settings.detail1", "settings.button.metadata.settings.detail2"] },
    aiKnowledgeBase: { description: "settings.button.metadata.aiKnowledgeBase.description", usage: ["settings.button.metadata.aiKnowledgeBase.detail1", "settings.button.metadata.aiKnowledgeBase.detail2"], safety: ["settings.button.metadata.aiKnowledgeBase.detail3"] },
    cleanEmptyDocs: { description: "settings.button.metadata.cleanEmptyDocs.description", usage: ["settings.button.metadata.cleanEmptyDocs.detail1", "settings.button.metadata.cleanEmptyDocs.detail2", "settings.button.metadata.cleanEmptyDocs.detail3"], safety: ["settings.button.metadata.cleanEmptyDocs.detail4", "settings.button.metadata.cleanEmptyDocs.detail5", "settings.button.metadata.cleanEmptyDocs.detail6"] },
    templateCenter: { description: "settings.button.metadata.templateCenter.description", usage: ["settings.button.metadata.templateCenter.detail1", "settings.button.metadata.templateCenter.detail2", "settings.button.metadata.templateCenter.detail3"], safety: ["settings.button.metadata.templateCenter.detail4", "settings.button.metadata.templateCenter.detail5", "settings.button.metadata.templateCenter.detail6"] },
};

export function getButtonActionMeta(button: { action?: string }, t?: I18n["t"]): ButtonActionMeta | null {
    const action = button.action;
    if (!action || !Object.prototype.hasOwnProperty.call(BUTTON_ACTION_META, action)) return null;
    const metadata = BUTTON_ACTION_META[action];
    if (!t) return metadata;
    const keys = BUTTON_META_KEYS[action];
    const builtin = BUILTIN_BUTTONS[action as CoreAction];
    return {
        ...metadata,
        title: t(builtin.labelKey),
        badge: t(action === "cleanEmptyDocs" ? "settings.button.metadata.adapted" : "settings.button.metadata.builtIn"),
        description: t(keys.description),
        usage: keys.usage.map((key) => t(key)),
        safety: keys.safety?.map((key) => t(key)),
        ...(action === "cleanEmptyDocs" ? {
            sourceText: t("settings.button.metadata.cleanEmptyDocs.source"),
            sourceName: t("settings.button.metadata.cleanEmptyDocs.name"),
        } : {}),
    };
}

export function getButtonIconName(button: { action?: string }): string {
    if (!button.action || !CORE_ACTIONS.includes(button.action as CoreAction)) return "";
    return BUILTIN_BUTTONS[button.action as CoreAction].icon;
}

export function getButtonDisplayLabel(button: { action?: string; label: string }, t: I18n["t"]): string {
    if (!button.action || !CORE_ACTIONS.includes(button.action as CoreAction)) return button.label || "";
    const definition = BUILTIN_BUTTONS[button.action as CoreAction];
    return !button.label || LABEL_TO_ACTION[button.label] === button.action ? t(definition.labelKey) : button.label;
}
