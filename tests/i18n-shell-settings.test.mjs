import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { readCatalog, readProjectCatalogs, checkCatalogs } from "../scripts/i18n/catalog.mjs";
import { createI18n } from "../src/i18n/createI18n.ts";
import { createBuiltinButton, getButtonDisplayLabel, normalizeButtonsList } from "../src/homepage/buttonRegistry.ts";
import { getThemeDisplayName } from "../src/homepage/theme/api/displayNames.ts";
import { getWidgetDisplayName } from "../src/homepage/widgetDisplayNames.ts";

const { chinese, english } = readProjectCatalogs();
const zh = createI18n("zh-CN", chinese, english);
const en = createI18n("en", english, english);
const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");

async function loadBundledFrontendModule(path) {
    const { outputFiles: [bundle] } = await build({
        entryPoints: [fileURLToPath(new URL(path, import.meta.url))],
        bundle: true,
        format: "esm",
        platform: "node",
        define: { "import.meta.env.DEV": "false" },
        write: false,
    });
    return import("data:text/javascript;base64," + Buffer.from(bundle.contents).toString("base64"));
}

test("host shortcut IDs and default keys stay stable while both label paths localize", () => {
    const commands = [...source.matchAll(/langKey: "([^"]+)",\s*langText: t\("([^"]+)"\),\s*hotkey: "([^"]*)"/g)]
        .map((match) => match.slice(1));
    assert.deepEqual(commands, [
        ["打开主页", "command.openHomepage", "⇧⌘H"],
        ["快速笔记", "command.quickNotes", "⇧⌘Q"],
        ["打开记账", "command.openAccounting", ""],
        ["打开强化日记工作台", "command.openDiaryWorkspace", ""],
        ["强化日记工作台：新建任务", "command.createDiaryTask", ""],
        ["强化日记工作台：快速记录", "command.createDiaryRecord", ""],
        ["新标签页AI对话", "command.openAiChat", ""],
    ]);
    assert.equal(Object.keys(english).filter((key) => !key.includes(".")).length, commands.length);
    for (const [id, message] of commands) {
        assert.equal(chinese[id], zh.t(message));
        assert.equal(english[id], en.t(message));
        assert.notEqual(english[id], chinese[id]);
    }
    assert.throws(() => checkCatalogs(chinese, { ...english, "打开主页": "Wrong" }), /Shortcut alias mismatch/);
    assert.throws(() => readCatalog(JSON.stringify({ ...english, "不受支持": "Unsupported" }), "en"), /invalid text/);
});

test("AI Dock lookup accepts registered and legacy types without reading display labels", () => {
    const implementation = source.match(/private findKbDockButton\(\): HTMLElement \| null \{([\s\S]*?)\n {4}\}/)[1];
    const body = implementation.replace("querySelectorAll<HTMLElement>", "querySelectorAll");
    const find = new Function("KB_DOCK_TYPE", "document", "getComputedStyle", body);
    const makeItem = (type, { active = false, visible = true } = {}) => ({
        dataset: { type },
        classList: { contains: (name) => active && name === "dock__item--active" },
        getClientRects: () => visible ? [1] : [],
    });
    const dockType = "homepage_kb_dock";
    const instance = { name: "siyuan-homepage", docks: { [dockType]: { id: "registered" } } };
    const foreign = makeItem("unrelated-" + dockType, { active: true });
    const legacy = makeItem("siyuan-homepage-" + dockType);
    const registered = makeItem("registered", { visible: false });
    const named = makeItem("siyuan-homepage" + dockType);
    const lookup = (items) => find.call(instance, dockType, { querySelectorAll: () => items }, () => ({ visibility: "visible" }));
    assert.equal(lookup([foreign, legacy, registered, named]), named);
    assert.equal(lookup([foreign, legacy, registered]), registered);
    assert.equal(lookup([foreign, legacy]), legacy);
    assert.equal(lookup([foreign]), null);
    assert.doesNotMatch(implementation, /data-title|aria-label/);
});

test("display names localize defaults and preserve persisted user labels and IDs", async () => {
    const { getMobileSectionDisplayName } = await loadBundledFrontendModule("../src/homepage/mobileHomepage/mobileSectionLayout.ts");
    const builtin = createBuiltinButton("search");
    const custom = { ...builtin, label: "专属检索 · My search" };
    const legacy = { ...builtin, action: undefined, label: "🔍 搜索笔记" };
    assert.equal(getButtonDisplayLabel(builtin, en.t), "Search notes");
    assert.equal(getButtonDisplayLabel(normalizeButtonsList([custom])[0], en.t), custom.label);
    assert.equal(normalizeButtonsList([legacy])[0].action, "search");
    assert.equal(normalizeButtonsList([legacy])[0].label, legacy.label);
    assert.equal(getButtonDisplayLabel(normalizeButtonsList([legacy])[0], en.t), "Search notes");
    const defaultSection = { id: "mobile-home", name: "主页" };
    assert.equal(getMobileSectionDisplayName(defaultSection, en.t), "Homepage");
    assert.equal(getMobileSectionDisplayName({ ...defaultSection, name: "我的主页" }, en.t), "我的主页");
    assert.equal(getMobileSectionDisplayName({ ...defaultSection, id: "user-home" }, en.t), "主页");
    assert.equal(getThemeDisplayName({ id: "builtin.simple-test", name: "简洁" }, en.t), "Minimal");
    assert.equal(getThemeDisplayName({ id: "local.theme", name: "我的主题" }, en.t), "我的主题");
    assert.equal(getWidgetDisplayName("stikynot", en.t), "Sticky note");
    assert.equal(getWidgetDisplayName("latest-docs", zh.t), "最近文档");
});

test("settings search accepts either language and keeps the target ID", async () => {
    const { searchHomepageSettings, getHomepageSettingSearchRegistry } = await loadBundledFrontendModule("../src/homepage/homepageSetting/settingsExperience.ts");
    const homepageEntries = getHomepageSettingSearchRegistry().filter((entry) => entry.mainTab === "homepage");
    assert.ok(homepageEntries.every((entry) => entry.titleKey && entry.descriptionKey));
    for (const [englishQuery, chineseQuery, target] of [
        ["Banner glass", "横幅毛玻璃层", "homepage.title.glass-enabled"],
        ["Widget spacing", "组件间距", "homepage.widgets.gap"],
        ["Open homepage on startup", "自动打开主页", "homepage.behavior.auto-open"],
        ["Show floating quick actions", "开启悬浮快捷按钮", "homepage.mobile.quick-actions"],
    ]) {
        for (const [query, language, expectedTitle] of [
            [chineseQuery, en, englishQuery], [englishQuery, zh, chineseQuery],
        ]) {
            const result = searchHomepageSettings(query, 1, language.t)[0];
            assert.equal(result.id, target);
            assert.equal(result.title, expectedTitle);
        }
    }
});
