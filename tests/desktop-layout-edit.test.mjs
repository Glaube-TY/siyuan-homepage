import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const homepage = read("homepage/homepage.svelte");
const editor = read("homepage/desktopLayoutEdit.ts");
const widget = read("components/utils/widgetBlock/WidgetBlock.ts");

test("desktop sorting starts only in layout edit mode and the sidebar retains its separate handle", () => {
    assert.doesNotMatch(homepage, /new Sortable|\.drag-handle/);
    assert.doesNotMatch(widget, /\.drag-handle|class="drag-handle"/);
    assert.match(homepage, /function toggleHomepageLayoutEdit[^]*?if \(!canEditHomepageSection\(sectionId, container\)\) return;[^]*?startHomepageLayoutEdit\(container/);
    assert.match(editor, /draggable: `>\$\{widgetSelector\}`,[^]*?handle: "\.hp-widget-edit-overlay"/);
    assert.match(read("components/utils/sidebar/sidebar.svelte"), /handle: "\.drag-handle"/);
    assert.match(read("components/utils/sidebar/sidebarWidgetBlock.ts"), /class="drag-handle"/);
});

test("edit overlays isolate widget content, preserve context menus and release inert state", () => {
    assert.match(editor, /dataset\.hpLayoutEditMode = "true"/);
    assert.match(editor, /\["click", "dblclick", "auxclick", "wheel"\]/);
    assert.doesNotMatch(editor, /addEventListener\("contextmenu"/);
    assert.match(editor, /overlay\.newlyInert\.add\(child\);\s*child\.inert = true/);
    assert.match(editor, /observer\.observe\(container, \{ childList: true, subtree: true \}\)/);
    assert.match(editor, /observer\.disconnect\(\)[^]*?removeLayoutOverlay\(overlay\)[^]*?delete container\.dataset\.hpLayoutEditMode/);
    assert.match(editor, /for \(const element of overlay\.newlyInert\) element\.inert = false/);
    assert.match(editor, /element\.setAttribute\("role", "group"\)/);
});

test("layout reorder uses the rendered revision, protects drafts and reverts unsuccessful gestures", () => {
    assert.match(editor, /querySelector\(':scope > \.widget-block\[data-widget-draft="true"\]'\)/);
    assert.match(editor, /filter: \(\) => !canReorder\(\)/);
    assert.match(editor, /if \(event\.oldIndex !== event\.newIndex\) options\.saveOrder\(order\)/);
    assert.match(editor, /event\.originalEvent\?\.type\.endsWith\("cancel"\)[^]*?restoreHomepageLayoutOrder\(container, order\)/);
    assert.match(editor, /"ArrowLeft", "ArrowUp"[^]*?"ArrowRight", "ArrowDown"[^]*?options\.saveOrder\(order\)/);
    assert.match(homepage, /homepageLayoutSaving = true;\s*void enqueueSectionUiOperation/);
    assert.match(homepage, /expectedLayoutRevision: uiBaseRevision/);
    assert.match(homepage, /if \(!saved && container\.isConnected\) restoreHomepageLayoutOrder\(container, previousOrder\)/);
});

test("both desktop menus share the edit mode entry, and lifecycle exit clears it", () => {
    assert.match(homepage, /label: editing \? "退出编辑布局" : "编辑布局"/);
    assert.match(homepage, /plugin\.readOnly !== true[^]*?canSaveLayoutFromRestoreState/);
    assert.match(homepage, /target\.closest\("\.hp-widget-workspace"\)[^]*?getHomepageLayoutEditMenuItem\(container\)/);
    assert.match(widget, /getHomepageLayoutEditMenuItem\(this\.element\)/);
    assert.match(homepage, /event\.key !== "Escape"[^]*?\.b3-menu[^]*?\.b3-dialog--open[^]*?finishHomepageLayoutEdit\(\)/);
    assert.match(homepage, /handleComponentSectionSwitch[^]*?homepageLayoutEdit\.sectionId !== sectionId\) finishHomepageLayoutEdit\(false\)/);
    assert.match(homepage, /requestThemeResolutionActivation\(nextResolution: ThemeResolution\)[^]*?finishHomepageLayoutEdit\(false\)/);
    assert.match(homepage, /onDestroy\(\(\) => \{\s*homepageComponentDestroyed = true;\s*finishHomepageLayoutEdit\(false\)/);
});

test("desktop themes discard drag-button spacing and draw the edit layer within the widget frame", () => {
    const workspace = compile(fileURLToPath(new URL("../src/homepage/style/_custom-content.scss", import.meta.url))).css;
    assert.doesNotMatch(workspace, /\.drag-handle/);
    assert.match(workspace, /data-hp-layout-edit-mode=(?:"true"|true)[^{}]*\.hp-widget-edit-overlay\s*\{[^{}]*inset: 0;[^{}]*z-index: 25;/);
    assert.match(workspace, /cursor: var\(--hp-layout-edit-cursor, grab\) !important/);
    assert.match(workspace, /mask: var\(--hp-paper-widget-mask\)/);
    assert.match(workspace, /mask: var\(--hp-sketch-widget-frame\)/);
    const themeNames = ["simple-test", "paper", "card", "hand-drawn", "technology"];
    for (const theme of themeNames) {
        assert.doesNotMatch(read(`homepage/theme/builtins/${theme}/widgets/_base.scss`), /padding: 0 24px/);
    }
    const notes = read("homepage/theme/widgetPresentation/desktopNotes.scss");
    assert.match(notes, /\.quick-notes-topbar\s*\{\s*display: flex/);
    assert.match(read("components/utils/widgetBlock/widget/quickNotes/quickNotes.svelte"), /\{#if placement === "homepage"\}\s*<div class="quick-notes-topbar"/);
    assert.doesNotMatch(notes, /inset-inline-end:\s*42px/);
});
