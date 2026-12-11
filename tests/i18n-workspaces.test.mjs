import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { createI18n } from "../src/i18n/createI18n.ts";
import { formatWeekdays } from "../src/i18n/formatWeekdays.ts";

const widgetRoot = fileURLToPath(new URL("../src/components/utils/widgetBlock/widget/", import.meta.url));
const english = JSON.parse(readFileSync(new URL("../public/i18n/en_US.json", import.meta.url), "utf8"));
const chinese = JSON.parse(readFileSync(new URL("../public/i18n/zh_CN.json", import.meta.url), "utf8"));
const en = createI18n("en", english, english);
const zh = createI18n("zh-CN", chinese, english);

function loadWidgetModule(name, dependencies = {}) {
    const cache = new Map();
    function load(filename) {
        if (cache.has(filename)) return cache.get(filename);
        const module = { exports: {} };
        cache.set(filename, module.exports);
        const source = readFileSync(filename, "utf8");
        const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
        const nativeRequire = createRequire(filename);
        const require = (id) => {
            if (Object.prototype.hasOwnProperty.call(dependencies, id)) return dependencies[id];
            if (id.startsWith(".")) return load(resolve(dirname(filename), id + ".ts"));
            return nativeRequire(id);
        };
        runInNewContext(outputText, { require, module, exports: module.exports, structuredClone });
        return module.exports;
    }
    return load(resolve(widgetRoot, name + ".ts"));
}

test("countdown moves events by category ID independently of the localized empty option", async () => {
    const stored = {
        revision: 3,
        categories: [
            { id: "original", name: "历史分类" },
            { id: "keep", name: "未分类" },
            { id: "clear", name: "Uncategorized" },
        ],
        events: [
            { id: "move", categoryId: "original" },
            { id: "remove", categoryId: "clear" },
            { id: "existing", categoryId: "keep" },
        ],
    };
    const { deleteCountdownCategory } = loadWidgetModule("countdown/countdownData", {
        "../sharedLocalStorage/sharedLocalStorage": {
            runSharedWidgetExclusive: (_lock, run) => run(),
            mutateSharedJson: async (operation) => {
                await operation.mutate(stored);
                return stored;
            },
        },
    });
    assert.equal(zh.t("workspaces.countdown.uncategorized"), stored.categories[1].name);
    assert.equal(en.t("workspaces.countdown.uncategorized"), stored.categories[2].name);
    await deleteCountdownCategory("original", "keep", { expectedEventCount: 1, expectedRevision: 3 });
    await deleteCountdownCategory("clear", undefined, { expectedEventCount: 1 });
    assert.deepEqual(stored.events.map(({ id, categoryId }) => [id, categoryId]), [
        ["move", "keep"], ["remove", undefined], ["existing", "keep"],
    ]);
    assert.deepEqual(stored.categories, [{ id: "keep", name: "未分类" }]);
    const panel = readFileSync(new URL("../src/features/countdown-center/components/CountdownCategoryManager.svelte", import.meta.url), "utf8");
    assert.match(panel, /<option value="">\{t\("workspaces\.countdown\.noDestinationCategory"\)\}/);
    assert.match(panel, /onDelete\(deleting, destinationId \|\| undefined\)/);
});

test("accounting translates exact seeds by key and keeps legacy account and category values", () => {
    const { accountingCategoryLabel } = loadWidgetModule("accounting/accountingCategoryPresentation");
    const { findCategoryByLabel } = loadWidgetModule("accounting/accountingCategoryConfig");
    const record = { category: "餐饮", account: "现金", currency: "CNY", amount: 12.37, note: "旧备注" };
    const seed = findCategoryByLabel("expense", record.category);
    assert.equal(accountingCategoryLabel(en.t, "expense", seed), "Food and drink");
    assert.equal(accountingCategoryLabel(zh.t, "expense", seed), record.category);
    assert.equal(accountingCategoryLabel(en.t, "expense", { key: "user-category", label: "餐饮" }), "餐饮");
    assert.equal(accountingCategoryLabel(en.t, "expense", { key: "catering", label: "工作日餐费" }), "工作日餐费");
    assert.equal(accountingCategoryLabel(en.t, "income", { key: "custom", label: "未分类" }), "未分类");
    assert.deepEqual(record, { category: "餐饮", account: "现金", currency: "CNY", amount: 12.37, note: "旧备注" });
});

test("asset cost display leaves the persisted category and precise amounts intact", () => {
    const { normalizeFixedAssetsFile, getAssetTotalCost } = loadWidgetModule("fixedAssets/fixedAssetsData", {
        "@/components/tools/date-utils": {},
        "../sharedLocalStorage/sharedWidgetDataEvents": {},
        "../sharedLocalStorage/sharedLocalStorage": {},
    });
    const date = "2026-12-11T00:00:00Z";
    const input = {
        schema: "siyuan-homepage-fixed-assets",
        version: 1,
        revision: 3,
        updatedAt: date,
        assets: [{ id: "old", name: "旧笔记本", category: "未分类", purchasePrice: 12.37, extraCost: 0.01, purchaseDate: "2026-12-11", note: "旧备注", createdAt: date, updatedAt: date }],
    };
    const asset = normalizeFixedAssetsFile(input).assets[0];
    assert.equal(en.t("workspaces.money.perDay"), "/day");
    assert.equal(asset.category, "未分类");
    assert.equal(asset.name, "旧笔记本");
    assert.equal(asset.note, "旧备注");
    assert.equal(getAssetTotalCost(asset).toFixed(2), "12.38");
    assert.equal(input.assets[0].purchasePrice, 12.37);
});

test("an English interface and new aliases still recognize the old diary heading structure", () => {
    const { validateDayWorkspaceStructure, parseMarkdownHeadingTree } = loadWidgetModule("enhancedDiary/enhancedDiaryMarkdownSections");
    const { DEFAULT_ENHANCED_DIARY_TEMPLATE_FIELD_MAPPING: defaults } = loadWidgetModule("enhancedDiary/enhancedDiaryTypes");
    const legacy = [
        "# 今日日记", "## 任务管理", "### 新建任务", "- [ ] 旧任务", "### 迁移任务",
        "### 任务动态", "## 快速记录", "### 未分类", "保留旧记录", "## 今日复盘",
    ].join("\n");
    const mapping = structuredClone(defaults);
    mapping.rootHeadings.day = ["Today's diary"];
    mapping.dayWorkspaceSections.taskManagement = ["Task management"];
    assert.equal(en.t("workspaces.diary.todaySEntries"), "Today's entries");
    assert.equal(validateDayWorkspaceStructure(legacy, undefined, mapping).valid, true);
    assert.equal(parseMarkdownHeadingTree(legacy)[0].title, "今日日记");
    assert.match(legacy, /保留旧记录/);
    assert.equal(validateDayWorkspaceStructure(legacy.replace("### 新建任务", "### 自定义标题")).valid, false);
});

test("calendar weekday formatting preserves Sunday and Monday order in both locales", () => {
    assert.deepEqual(formatWeekdays(en.date, 0), ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
    assert.deepEqual(formatWeekdays(en.date, 1), ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    assert.deepEqual(formatWeekdays(zh.date, 1), ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]);
});