import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";
import { resolveTaskRowPresentation } from "../src/components/utils/widgetBlock/widget/tasks/taskRowPresentation.ts";
import { stikynotToolbarLabel } from "../src/components/utils/widgetBlock/widget/stikynot/stikynotToolbar.ts";
import { createI18n } from "../src/i18n/createI18n.ts";
import { readProjectCatalogs } from "../scripts/i18n/catalog.mjs";

const classicStyles = compile(fileURLToPath(new URL("../src/homepage/theme/builtins/classic/widgets/index.scss", import.meta.url))).css;
const stickyNote = readFileSync(new URL("../src/components/utils/widgetBlock/widget/stikynot/stikynot.svelte", import.meta.url), "utf8");

function luminance(color) {
    const channels = color.slice(1).match(/../g).map((pair) => parseInt(pair, 16) / 255);
    const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrast(foreground, background) {
    const values = [luminance(foreground), luminance(background)].sort((first, second) => first - second);
    return (values[1] + 0.05) / (values[0] + 0.05);
}

test("Classic paper protects note text, placeholder, tools and focus in both modes", () => {
    const tokenValues = (name) => [...classicStyles.matchAll(new RegExp(`--hp-paper-${name}:\\s*(#[\\da-f]{6});`, "gi"))].map((match) => match[1]);
    const [surfaces, tools, ink, meta, focus] = ["surface", "tools", "ink", "meta", "focus"].map(tokenValues);
    assert.equal(surfaces.length, 2);
    for (const index of surfaces.keys()) {
        assert.ok(contrast(ink[index], surfaces[index]) >= 4.5);
        assert.ok(contrast(meta[index], surfaces[index]) >= 4.5);
        assert.ok(contrast(ink[index], tools[index]) >= 4.5);
        assert.ok(contrast(focus[index], tools[index]) >= 3);
    }
});

test("sticky formatting controls have distinct labels", () => {
    const { chinese, english } = readProjectCatalogs();
    const { t } = createI18n("zh-CN", chinese, english);
    const en = createI18n("en", english, english);
    assert.deepEqual(["1", "2", "3"].map((value) => stikynotToolbarLabel(t, "header", value)), ["一级标题", "二级标题", "三级标题"]);
    assert.equal(stikynotToolbarLabel(t, "bold"), "加粗");
    assert.equal(stikynotToolbarLabel(t, "background"), "文字高亮");
    assert.equal(stikynotToolbarLabel(t, "list", "ordered"), "有序列表");
    assert.equal(stikynotToolbarLabel(en.t, "list", "ordered"), "Numbered list");
    assert.equal(stikynotToolbarLabel(t, "unknown"), undefined);
});

test("desktop homepage sticky notes omit the visual heading and retain the editor label", () => {
    assert.match(stickyNote, /!isMobile && runtimeContext\.placement === "homepage"/);
    assert.match(stickyNote, /\{#if !isDesktopHomepage\}\s*<div class="stikynot-heading">/);
    assert.match(stickyNote, /editor\.root\.setAttribute\("aria-label", widgetMessage\("widget.tasks.stickyNoteText"\)\)/);
    assert.doesNotMatch(classicStyles, /\.stikynot-heading/);
});

test("the desktop sticky formatting bar only occupies space during focus or an expanded picker", () => {
    assert.match(classicStyles, /\[data-widget-placement=homepage\]\[data-widget-type=stikynot\][^{}]* \.ql-toolbar\.ql-snow \{\s*display: none;/);
    assert.match(classicStyles, /\.stikynot-editor-shell:is\(:focus-within, :has\(\.ql-picker\.ql-expanded\)\) > \.ql-toolbar\.ql-snow \{\s*display: flex;/);
    assert.match(classicStyles, /@media \(prefers-reduced-motion: no-preference\) \{[^{}]*\{\s*animation: hp-stikynot-toolbar-reveal 140ms ease-out;/);
});

test("the desktop sticky editor preserves its selection on button presses and leads toolbar tab order", () => {
    assert.match(stickyNote, /isDesktopHomepage \? \{ keyboard: \{ bindings: \{ tab: false \} \} \}/);
    assert.match(stickyNote, /if \(toolbar && isDesktopHomepage\) \{\s*editorContainer\.after\(toolbar\)/);
    assert.match(stickyNote, /toolbar\.addEventListener\("mousedown",[\s\S]*?event\.button === 0[^\n]*closest\("button"\)[^\n]*\n\s*event\.preventDefault\(\)/);
});

test("Classic task rows separate schedule and priority while preserving title punctuation", () => {
    const scheduled = { startDate: "2026-12-01", deadline: "2026-12-09", priority: "❗❗❗" };
    assert.deepEqual(resolveTaskRowPresentation("整理 C# 接口 ⌛2026-12-01 📅 2026-12-09 ❗❗❗", scheduled, false, "2026-12-10"), {
        title: "整理 C# 接口", startDate: "2026-12-01", deadline: "2026-12-09", priority: 3, overdue: true,
    });
    assert.equal(resolveTaskRowPresentation("复核", scheduled, true, "2026-12-10").overdue, false);
    assert.equal(resolveTaskRowPresentation("复核", scheduled, false, "2026-12-09").overdue, false);
    const unscheduled = { startDate: "", deadline: "", priority: "" };
    assert.equal(resolveTaskRowPresentation("请注意！", unscheduled, false, "2026-12-10").title, "请注意！");
    assert.equal(resolveTaskRowPresentation("整理现场 !!!!", unscheduled, false, "2026-12-10").priority, 4);
    assert.equal(resolveTaskRowPresentation("整理现场 !!!!", unscheduled, false, "2026-12-10").title, "整理现场");
});

test("Classic document lists reserve complete rows including metadata", () => {
    assert.match(classicStyles, /--hp-classic-document-row: var\(--hp-doc-row-height, 34px\);/);
    assert.ok(classicStyles.includes("max-block-size: max(min(100%, var(--hp-classic-document-row)), round(down, 100%, var(--hp-classic-document-row)));"));
    assert.ok(classicStyles.includes("scroll-snap-type: y mandatory;"));
});
