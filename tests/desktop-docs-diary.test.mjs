import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";

const styles = compile(fileURLToPath(new URL("../src/homepage/theme/style/theme-host.scss", import.meta.url))).css;
const widgetSource = (name) => readFileSync(new URL(`../src/components/utils/widgetBlock/widget/${name}/${name}.svelte`, import.meta.url), "utf8");

test("desktop document titles share one truncation rule and expose the full title", () => {
    const declaration = styles.match(/([^{}]+ :is\(\.doc-title, \.title-button \.title-text\))\s*\{([^}]+)\}/);
    assert.ok(declaration);
    const [, selector, properties] = declaration;
    assert.match(selector, /\.homepage-container\[data-hp-theme\] \.widget-block\[data-widget-placement=homepage\]/);
    for (const type of ["childDocs", "conditionDocs", "latest-docs", "favorites", "recent-journals", "reviewDocs"]) {
        assert.ok(selector.includes(`[data-widget-type=${type}]`), type);
    }
    assert.match(properties, /display: block;/);
    assert.match(properties, /min-width: 0;/);
    assert.match(properties, /overflow: hidden;/);
    assert.match(properties, /white-space: nowrap;/);
    assert.match(properties, /text-overflow: ellipsis;/);
    assert.ok(/\[data-widget-part=item\],\s*\[data-widget-part=primary\][^{]*\{\s*min-width: 0;/.test(styles));
    assert.ok(/\[data-widget-type=recent-journals\] \.document-list\s*\{[^}]*flex-flow: column nowrap;[^}]*align-items: stretch;/.test(styles));
    assert.ok(/\[data-widget-type=recent-journals\] \.document-item\s*\{[^}]*max-width: 100%;/.test(styles));
    assert.ok(/\.document-updated-container\[data-widget-part=meta\][^{]*\{[^}]*white-space: nowrap;[^}]*line-height: var\(--hp-doc-meta-line\);/.test(styles));
    assert.ok(/\[data-widget-part=item\]:has\(> \[data-widget-part=meta\]\)[^{]*\{[^}]*grid-template-rows: var\(--hp-doc-title-line\) var\(--hp-doc-meta-line\);/.test(styles));
    for (const widget of ["childDocs", "conditionDocs", "latestDocs", "favorites", "latestDailyNotes"]) {
        for (const [, attributes] of widgetSource(widget).matchAll(/<span class="doc-title"([^>]*)>/g)) {
            assert.match(attributes, /title=\{(?:doc|note)\.content/, widget);
        }
        assert.match(widgetSource(widget), /<span class="doc-title"/);
    }
    assert.match(widgetSource("reviewDocs"), /titleTooltip = desktopReviewTitle\(item, config\.reviewDocsShowPath\)/);
    assert.match(widgetSource("reviewDocs"), /<span class="title-text" title=\{titleTooltip\}>/);
});

test("enhanced diary reuses the quick actions in the desktop title and the mobile body", () => {
    const diary = widgetSource("enhancedDiary");
    assert.match(diary, /class="enhanced-diary-topbar"[^]*?\{#if !isMobilePlacement\}\{@render quickActions\(\)\}/);
    assert.match(diary, /class="enhanced-diary-body"[^]*?\{#if isMobilePlacement\}\s*\{@render quickActions\(\)\}/);
    assert.match(diary, /class="enhanced-diary-focus-actions"[^]*?overdueTaskCount[^]*?enhanced-diary-overdue-pill[^]*?openWorkspace\("tasks"\)/);
    assert.match(diary, /\{#if isMobilePlacement && homepageAttentionItems\.length > 0\}/);
    assert.match(diary, /class="enhanced-diary-period-name"[^]*?class="enhanced-diary-period-status"[^]*?class="enhanced-diary-period-detail"/);
});

test("desktop diary metrics and review cards align their rows and switch to two columns at 320px", () => {
    const desktopDiary = styles.match(/\.enhanced-diary-container:not\(\.is-mobile-placement\) :is\(\.enhanced-diary-metrics, \.enhanced-diary-period-track\)\s*\{([^}]+)\}/);
    assert.ok(desktopDiary);
    assert.match(desktopDiary[1], /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
    assert.match(desktopDiary[1], /grid-auto-rows: 1fr;/);
    assert.match(styles, /@container hp-widget \(max-width: 320px\)\s*\{[^{}]*:is\(\.enhanced-diary-metrics, \.enhanced-diary-period-track\)\s*\{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(styles, /\.enhanced-diary-focus-row\s*\{[^}]*grid-template-columns: 16px minmax\(0, 1fr\) auto;/);
    assert.match(styles, /\.enhanced-diary-period-item\s*\{[^}]*grid-template-rows: 16px 14px 14px;/);
});

test("the global calendar places the diary marker beside rather than on top of the date", () => {
    const source = readFileSync(new URL("../src/components/utils/widgetBlock/widget/globalCalendar/GlobalCalendarTimeGrid.svelte", import.meta.url), "utf8");
    assert.match(source, /<span>\{formatDisplayDate[^\n]+<\/span><div class="day-markers">/);
    assert.match(source, /\.day-head \{ gap: 5px; \}/);
    assert.match(source, /\.day-markers \{ display: flex; flex: 0 0 auto; \}/);
    assert.match(source, /\.day-markers:empty \{ display: none; \}/);
    assert.match(source, /class="diary-marker"[^\n]*onclick=\{\(\) => onOpenEvent\(event\)\}/);
});
