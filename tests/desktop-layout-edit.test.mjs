import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";
import ts from "typescript";

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const homepage = read("homepage/homepage.svelte");
const editor = read("homepage/desktopLayoutEdit.ts");
const drag = read("homepage/desktopLayoutDrag.ts");
const widget = read("components/utils/widgetBlock/WidgetBlock.ts");
const dragModule = ts.transpileModule(drag, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext } });
const { getHomepageDragPreviewPosition, getHomepageLayoutDropIndex } = await import(`data:text/javascript,${encodeURIComponent(dragModule.outputText)}`);

test("desktop sorting starts only in layout edit mode and the sidebar retains its separate handle", () => {
    assert.doesNotMatch(homepage, /new Sortable|\.drag-handle/);
    assert.doesNotMatch(widget, /\.drag-handle|class="drag-handle"/);
    assert.match(homepage, /function toggleHomepageLayoutEdit[^]*?if \(!canEditHomepageSection\(sectionId, container\)\) return;[^]*?startHomepageLayoutEdit\(container/);
    assert.match(editor, /const disposeDrag = bindHomepageLayoutDrag\(container/);
    assert.match(drag, /addEventListener\("pointerdown"[^]*?closest<HTMLElement>\("\.hp-widget-edit-overlay"\)/);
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
    assert.match(drag, /if \(!press \|\| !options\.canReorder\(\)\) return/);
    assert.match(drag, /const reordered = save && activeDrag\.initialOrder\.indexOf\(widget\) !== index/);
    assert.match(drag, /if \(reordered\) moveHomepageLayoutWidget\(container, widget, activeDrag\.targets\[index \+ 1\] \?\? null\)/);
    assert.match(drag, /if \(reordered\) options\.saveOrder\(activeDrag\.initialOrder\)/);
    assert.match(drag, /addEventListener\("pointercancel", cancelPointer/);
    assert.match(drag, /event\.pointerType === "mouse" && !\(event\.buttons & 1\)[^]*?finishDrag\(false\)/);
    assert.doesNotMatch(drag, /setPointerCapture|lostpointercapture/);
    assert.match(editor, /"ArrowLeft", "ArrowUp"[^]*?"ArrowRight", "ArrowDown"[^]*?options\.saveOrder\(order\)/);
    assert.match(homepage, /homepageLayoutSaving = true;\s*void enqueueSectionUiOperation/);
    assert.match(homepage, /expectedLayoutRevision: uiBaseRevision/);
    assert.match(homepage, /if \(!saved && container\.isConnected\) restoreHomepageLayoutOrder\(container, previousOrder\)/);
});

test("both desktop menus share the edit mode entry, and lifecycle exit clears it", () => {
    assert.match(homepage, /label: editing \? t\("shell.exitLayoutEditing"\) : t\("shell.editLayout"\)/);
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

test("the body preview preserves its press offset on every pointer move", () => {
    const grabOffset = { x: 40.25, y: 12.5 };
    const frames = [{ x: 255, y: 320 }, { x: 715, y: 323 }, { x: 390, y: 570 }, { x: 28, y: 4 }];
    const positions = frames.map((pointer) => getHomepageDragPreviewPosition(pointer, grabOffset));
    assert.deepEqual(positions, [{ x: 214.75, y: 307.5 }, { x: 674.75, y: 310.5 }, { x: 349.75, y: 557.5 }, { x: -12.25, y: -8.5 }]);
    assert.match(drag, /overlay\.ownerDocument\.body\.append\(preview\)/);
    assert.match(drag, /drag\.preview\.style\.transform = `translate3d/);
});

test("mixed-size grid targets reject border jitter and reflow under a stationary pointer", () => {
    const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
    const target = rect(172, 0, 332, 332);
    const original = [rect(0, 0, 160, 160), target, rect(172, 344, 332, 160)];
    for (const x of [170, 172, 179, 188]) {
        assert.equal(getHomepageLayoutDropIndex({x, y: 100}, original, null), -1);
    }
    const pointer = { x: 211, y: 100 };
    assert.equal(getHomepageLayoutDropIndex(pointer, original, null), 1);
    const lastSwap = { pointer, bounds: target };
    const reflowed = [rect(0, 0, 332, 332), rect(344, 0, 160, 160), original[2]];
    for (const x of [204, 211, 225, 254, 314]) {
        assert.equal(getHomepageLayoutDropIndex({ x, y: 100 }, reflowed, lastSwap), null);
    }
    assert.equal(getHomepageLayoutDropIndex({ x: 206, y: 350 }, reflowed, lastSwap), -1);
    assert.equal(getHomepageLayoutDropIndex({ x: 206, y: 396 }, reflowed, lastSwap), 2);
    assert.equal(getHomepageLayoutDropIndex({ x: 120, y: 120 }, reflowed, lastSwap), 0);
});

test("edit mode blurs contained content while the pointer preview and tint layer stay sharp", () => {
    const workspace = compile(fileURLToPath(new URL("../src/homepage/style/_custom-content.scss", import.meta.url))).css;
    assert.match(workspace, /data-hp-layout-edit-mode=(?:"true"|true)[^{}]*\.widget-block[^{}]*\{[^{}]*contain: layout style paint;[^{}]*will-change: transform;/);
    assert.match(workspace, /data-hp-layout-edit-mode=(?:"true"|true)[^{}]*> \[inert\]\s*\{[^{}]*filter: blur\(4px\);/);
    assert.doesNotMatch(workspace, /backdrop-filter/);
    assert.match(workspace, /body > \.hp-layout-drag-image\s*\{[^{}]*position: fixed;[^{}]*pointer-events: none;[^{}]*transition: none;/);
});

test("drag reordering leaves existing overlays and width-based grid metrics intact", () => {
    assert.match(editor, /belongsToGrid !== overlays\.has\(node\)/);
    assert.match(editor, /else if \(target instanceof HTMLElement && overlays\.has\(target\)\)/);
    assert.match(editor, /overlay\.title\.textContent !== title/);
    assert.doesNotMatch(editor, /refreshOverlays/);
    assert.match(homepage, /let observedWidth: number \| undefined;[^]*?entry\.contentRect\.width;\s*if \(observedWidth === width\) return;/);
});

test("FLIP reuses cached bounds for its first position and measures the new grid once", () => {
    const shiftWidget = drag.slice(drag.indexOf("function shiftWidget"), drag.indexOf("function updateDrop"));
    assert.match(shiftWidget, /activeDrag\.bounds\[index\]/);
    assert.match(shiftWidget, /effect\?\.getComputedTiming\(\)\.progress/);
    assert.equal((shiftWidget.match(/measureTargets\(\)/g) ?? []).length, 1);
    assert.doesNotMatch(shiftWidget, /getBoundingClientRect|moveHomepageLayoutWidget/);
    assert.match(shiftWidget, /dataset\.hpLayoutDragRank = String\(rank\)/);
    assert.match(drag, /activeDrag\.orderStyle\.remove\(\);[^]*?delete card\.dataset\.hpLayoutDragRank/);
    assert.match(shiftWidget, /Math\.abs\(dx\) <= 0\.5 && Math\.abs\(dy\) <= 0\.5\) return;/);
    assert.match(shiftWidget, /transform: `translate3d/);
    assert.match(drag, /prefers-reduced-motion: reduce[^]*?neighbor\.animate\([^]*?duration: 180/);
});
