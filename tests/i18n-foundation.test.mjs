import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createI18n, normalizeLocale } from "../src/i18n/createI18n.ts";
import { checkCatalogs, checkParameterTypes, readCatalog, readProjectCatalogs } from "../scripts/i18n/catalog.mjs";
import { additionsBeyondBaseline, baselineFor, findVisibleChinese, scanSource } from "../scripts/i18n/scan-ui.mjs";
import { classifyWidgetTitle, getHistoricalWidgetTitles, projectWidgetTitle } from "../src/homepage/theme/widgetPresentation/titleCompatibility.ts";
import { getConstellationApiValue, getConstellationDisplayName } from "../src/components/utils/widgetBlock/widget/constellation/constellationShared.ts";
import { describeDesktopWidgetFailure } from "../src/utils/desktopWidgetRequest.ts";

const { chinese, english, parameters } = readProjectCatalogs();

test("only recognized titles project to a localized default", () => {
    const historicalTypes = ["latest-docs", "favorites", "recent-journals", "TaskMan", "childDocs", "conditionDocs",
        "quick-notes", "TaskManPlus", "sql", "fixedAssets", "reviewDocs"];
    for (const type of historicalTypes) {
        for (const title of getHistoricalWidgetTitles(type)) {
            assert.equal(classifyWidgetTitle(type, title), "historical-default");
            assert.equal(projectWidgetTitle(type, title, "Localized"), "Localized");
        }
        assert.equal(projectWidgetTitle(type, "  我的自定义标题  ", "Localized"), "  我的自定义标题  ");
    }
    assert.equal(projectWidgetTitle("custom-text", "最近文档", "Custom"), "最近文档");
    assert.equal(projectWidgetTitle("childDocs", "📄子文档新章", "Child documents"), "📄子文档新章");
});

test("horoscope display localization preserves legacy inputs and API identifiers", () => {
    const zh = createI18n("zh-CN", chinese, english);
    const en = createI18n("en", english, english);
    assert.equal(getConstellationApiValue("白羊座"), "aries");
    assert.equal(getConstellationDisplayName("白羊座", en.t), "Aries");
    assert.equal(getConstellationDisplayName("aries", zh.t), "白羊");
});

test("widget failures keep HTTP status codes in each language", () => {
    const zh = createI18n("zh-CN", chinese, english);
    const en = createI18n("en", english, english);
    assert.equal(describeDesktopWidgetFailure(new Error("HTTP 403"), en.t), "Access denied (403)");
    assert.equal(describeDesktopWidgetFailure(new Error("HTTP 503"), zh.t), "服务暂不可用（503）");
    assert.equal(describeDesktopWidgetFailure(new TypeError("Failed to fetch"), en.t), "Network unavailable");
});

test("catalogs preserve matching placeholders and generated parameter types", () => {
    checkParameterTypes(parameters);
    assert.throws(() => checkCatalogs({ ...chinese, "settings.search.empty": "{other}" }, english), /Placeholder mismatch/);
    assert.throws(() => checkCatalogs({ ...chinese, "settings.extra": "试验" }, english), /keys differ/);
    for (const value of ['""', '"<b>Save</b>"', '"Unescaped {test"', 'false']) {
        assert.throws(() => readCatalog('{"meta.locale":"en","common.save":' + value + '}', "en"), /invalid/);
    }
    assert.throws(
        () => readCatalog('{"meta.locale":"en","common.save":"Save","common.save":"Apply"}', "en"),
        /duplicate key/,
    );
});

test("normalizes host aliases and uses English for traditional Chinese and Japanese", () => {
    assert.equal(normalizeLocale("zh_CN"), "zh-CN");
    assert.equal(normalizeLocale("zh_CHT"), "zh-TW");
    assert.equal(normalizeLocale("ja_JP"), "ja-JP");
    assert.equal(normalizeLocale("not a locale"), "en");
    assert.equal(createI18n("zh_CN", chinese, english).t("widget.latestDocs.title"), "最近文档");
    for (const locale of ["en_US", "zh-TW", "zh_CHT", "ja", "ja_JP"]) {
        const translator = createI18n(locale, english, english);
        assert.equal(translator.language, "en");
        assert.equal(translator.t("widget.latestDocs.title"), "Recent documents");
    }
});

test("interpolation handles reordering, escaped braces and literal user text", () => {
    const key = "widget.latestDocs.today";
    const candidate = { ...chinese, [key]: "{author} {{ {time} }}" };
    const fallback = { ...english, [key]: "{time} by {author}" };
    const translator = createI18n("zh-CN", candidate, fallback);
    assert.equal(translator.t(key, { time: "10:15", author: "<user {time}>" }), "<user {time}> { 10:15 }");
    assert.equal(createI18n("en", english, english).t("settings.search.empty", { query: "{name}" }), "No results for “{name}”");
});

test("selects plural branches and formats numbers, dates and relative times", () => {
    const translator = createI18n("en", english, english);
    const key = "widget.latestDocs.settings.count";
    for (const [count, result] of [[0, "0 documents"], [1, "1 document"], [2, "2 documents"], [12345, "12,345 documents"]]) {
        assert.equal(translator.t(key, { count }), result);
    }
    assert.equal(createI18n("zh-CN", chinese, english).t(key, { count: 1 }), "1 条");
    assert.equal(translator.relativeTime(-2, "day"), "2 days ago");
    const utc = Date.UTC(2026, 11, 11, 11, 30);
    assert.equal(translator.date(utc, { month: "long", timeZone: "UTC" }), "December");
    assert.equal(translator.number(1234.5, { maximumFractionDigits: 1 }), "1,234.5");
});

test("missing and damaged translations fail strictly and fall back once per key in production", () => {
    const host = { ...chinese, "common.save": "", "common.cancel": [], "settings.search.empty": "{wrong}" };
    delete host["widget.latestDocs.settings.count.other"];
    assert.throws(() => createI18n("zh-CN", host, english).t("common.save"), /invalid translation/);
    const warned = [];
    const translator = createI18n("zh-CN", host, english, { strict: false, warn: (key) => warned.push(key) });
    assert.equal(translator.t("common.save"), "Save");
    assert.equal(translator.t("common.save"), "Save");
    assert.equal(translator.t("common.cancel"), "Cancel");
    assert.equal(translator.t("settings.search.empty", { query: "x" }), "No results for “x”");
    assert.equal(translator.t("widget.latestDocs.settings.count", { count: 1 }), "1 document");
    assert.deepEqual(warned, ["common.save", "common.cancel", "settings.search.empty", "widget.latestDocs.settings.count"]);
    assert.equal(createI18n("ja", chinese, english, { strict: false, warn() {} }).t("common.save"), "Save");
    assert.equal(createI18n("en", null, null, { strict: false, warn() {} }).t("common.save"), "Text unavailable");
});

test("AST baseline rejects newly displayed text and extra occurrences", () => {
    const path = "src/demo.svelte";
    const before = '<script lang="ts">const storageKey = "内部键"; const row = { title: "原标签" };</script><p title="提示">原文字</p>';
    const original = findVisibleChinese(path, before);
    assert.deepEqual(original.map((entry) => entry.key).sort(), ["原文字", "原标签", "提示"]);
    const after = findVisibleChinese(path, before + '<span>{true ? "原文字" : "新文字"}</span>');
    assert.deepEqual(additionsBeyondBaseline(after, baselineFor(original)).map((entry) => entry.key), ["原文字", "新文字"]);
});

test("reviewed AST exemptions allow only the recorded occurrences", (context) => {
    const root = mkdtempSync(join(tmpdir(), "homepage-i18n-"));
    const folder = join(root, "src");
    const file = join(folder, "sample.svelte");
    mkdirSync(folder);
    context.after(() => {
        unlinkSync(file);
        rmdirSync(folder);
        rmdirSync(root);
    });
    const previous = '<p>旧文案</p><p>旧文案</p>';
    const entry = findVisibleChinese("src/sample.svelte", previous)[0];
    const exemptions = [{ file: entry.file, key: entry.key, context: entry.context, count: 2, reason: "Legacy fixture" }];
    writeFileSync(file, previous);
    assert.equal(scanSource(root, exemptions).remaining.length, 0);
    writeFileSync(file, previous + '<p>旧文案</p>');
    assert.equal(scanSource(root, exemptions).remaining.length, 1);
    writeFileSync(file, '<p>旧文案</p>');
    assert.throws(() => scanSource(root, exemptions), /unused i18n exemptions/);
});

test("kernel without Intl can format plain and plural messages from packaged catalogs", () => {
    const international = globalThis.Intl;
    try {
        globalThis.Intl = undefined;
        const en = createI18n("ja", undefined, english, { strict: false, warn() {} });
        const zh = createI18n("zh_cn", chinese, english);
        assert.equal(zh.language, "zh-CN");
        assert.equal(en.t("widget.latestDocs.settings.count", { count: 1 }), "1 document");
        assert.equal(en.t("widget.latestDocs.settings.count", { count: 2 }), "2 documents");
        assert.equal(zh.t("common.save"), chinese["common.save"]);
    } finally {
        globalThis.Intl = international;
    }
});

test("startup binding precedes entry registration and pilot keeps historical title identity", () => {
    const app = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
    const start = app.indexOf("async onload()");
    assert.ok(start >= 0 && app.indexOf("bindPluginI18n(this,", start) < app.indexOf("this.registerMinimalHomepageEntry()", start));
    const widget = readFileSync(new URL("../src/components/utils/widgetBlock/widget/latestDocs/latestDocs.svelte", import.meta.url), "utf8");
    assert.match(widget, /classifyWidgetTitle\("latest-docs", title\)/);
    assert.match(widget, /configuredTitle=\{title\}/);
    const settings = readFileSync(new URL("../src/homepage/homepageSetting/homepageSetting.svelte", import.meta.url), "utf8");
    assert.match(settings, /candidate\.dataset\.homepageSettingId === result\.id/);
});
