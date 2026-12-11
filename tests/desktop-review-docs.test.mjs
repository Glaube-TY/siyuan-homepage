import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";
import { createI18n } from "../src/i18n/createI18n.ts";
import { desktopReviewStatus, desktopReviewTitle, reviewFilterCount } from "../src/components/utils/widgetBlock/widget/reviewDocs/reviewDocsDesktopPresentation.ts";

const english = JSON.parse(readFileSync(new URL("../public/i18n/en_US.json", import.meta.url), "utf8"));
const chinese = JSON.parse(readFileSync(new URL("../public/i18n/zh_CN.json", import.meta.url), "utf8"));
const zh = createI18n("zh-CN", chinese, english);
const en = createI18n("en", english, english);

const directory = "../src/components/utils/widgetBlock/widget/reviewDocs/";
const read = (file) => readFileSync(new URL(directory + file, import.meta.url), "utf8");

test("review filter count follows the widget's configured default sort", () => {
    assert.equal(reviewFilterCount("", "all", "updatedDesc", "updatedDesc"), 0);
    assert.equal(reviewFilterCount("", "", "updatedDesc", "updatedDesc"), 0);
    assert.equal(reviewFilterCount("读书笔记", "high", "priorityDesc", "updatedDesc"), 3);
    assert.equal(reviewFilterCount("", "low", "dueAsc", "dueAsc"), 1);
});

test("desktop review labels retain status and put only nested paths in the title tooltip", () => {
    const item = { title: "很长的复习文档", path: "/internal/entry.sy", hpath: "/很长的复习文档" };
    assert.equal(desktopReviewTitle(item, true), item.title);
    const nested = { ...item, hpath: "/学习笔记/很长的复习文档" };
    assert.equal(desktopReviewTitle(nested, true), `${item.title}\n${nested.hpath}`);
    assert.equal(desktopReviewTitle(nested, false), item.title);
    assert.deepEqual(desktopReviewStatus({ dueStatus: "overdue", overdueDays: 171 }, -171, zh.t), { label: "逾期", detail: "171 天" });
    assert.deepEqual(desktopReviewStatus({ dueStatus: "today", overdueDays: 0 }, 0, zh.t), { label: "今日", detail: "" });
    assert.deepEqual(desktopReviewStatus({ dueStatus: "future", overdueDays: 0 }, 5, zh.t), { label: "未来", detail: "5 天" });
    assert.deepEqual(desktopReviewStatus({ dueStatus: "overdue", overdueDays: 171 }, -171, en.t), { label: "Overdue", detail: "171 d" });
});

test("desktop layout fills both narrow statistics rows and preserves title and metadata truncation", () => {
    const styles = compile(fileURLToPath(new URL("../src/homepage/theme/style/theme-host.scss", import.meta.url))).css;
    assert.ok(/\.review-docs-widget:not\(\.mobile-review\) \.review-desktop-stats\s*\{[^}]*repeat\(5, minmax\(0, 1fr\)\)/.test(styles));
    assert.ok(/@container review-docs \(max-width: 340px\)[^]*?\.review-desktop-stats\s*\{[^}]*repeat\(6, minmax\(0, 1fr\)\)/.test(styles));
    assert.ok(/\.review-desktop-metric:nth-child\(n\+4\)\s*\{\s*grid-column: span 3;/.test(styles));
    assert.ok(/\.review-desktop-toolbar > input\s*\{[^}]*flex: 1 1 0;[^}]*min-width: 0;/.test(styles));
    assert.ok(/\.review-docs-widget:not\(\.mobile-review\) \.review-desktop-list\s*\{[^}]*display: flex;/.test(styles));
    assert.ok(/\.review-desktop-meta, \.review-desktop-note\)\s*\{[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/.test(styles));
});

test("desktop review popovers reuse the anchored position and keyboard navigation", () => {
    const widget = read("reviewDocs.svelte");
    const popover = read("ReviewDocsPopover.svelte");
    assert.match(widget, /\{#if !isMobilePlacement && desktopPanel\}/);
    assert.match(widget, /\{#if item\.attrs\.plan === "ebbinghaus"\}\s*\{@render desktopMenuItem\(workspaceMessage\("workspaces\.review\.forgettingCurve"\), openForgettingCurveDialog\)\}/);
    assert.match(widget, /const \{ anchor, item \} = panel;\s*closeDesktopPanel\(panel\);\s*await action\(item\);/);
    assert.match(widget, /class="review-desktop-narrow-postpone"[^]*?toggleDesktopPanel\(panel\.anchor, \{ kind: "postpone", item \}\)/);
    assert.match(widget, /focusTarget\?\.focus\(\{ preventScroll: true \}\)/);
    assert.match(popover, /popover="auto"/);
    assert.match(popover, /floatingPopoverAction\(popup,/);
    assert.match(popover, /homepageNavigationIndex\(event\.key, current, items\.length, true\)/);
    assert.match(popover, /event\.newState === "closed"\) onDismiss\(\)/);
});
