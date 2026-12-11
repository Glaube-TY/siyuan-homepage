import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";
import { resolveClassicWebAddress } from "../src/components/utils/widgetBlock/widget/webview/webviewAddress.ts";

const source = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");

test("Classic web cards distinguish empty and invalid addresses from HTTP and HTTPS", () => {
    assert.deepEqual(resolveClassicWebAddress("  ", "about:blank"), { status: "empty", url: "about:blank" });
    for (const url of ["https://", "https://example.org:99999", "javascript:void(0)", "file:///README.md", "about:blank"]) {
        assert.deepEqual(resolveClassicWebAddress(url, url), { status: "invalid", url: "about:blank" });
    }
    for (const url of ["https://example.org/docs", "http://127.0.0.1:6806/"]) {
        assert.deepEqual(resolveClassicWebAddress(url, url), { status: "ready", url });
    }
});

test("Classic document cards wait for validation and expose a retry without changing legacy desktop mounting", () => {
    const component = source("../src/components/utils/widgetBlock/widget/protyle/protyle.svelte");
    assert.match(component, /validatesSource = \$derived\(mobile \|\| compactDesktop\)/);
    assert.match(component, /validatesSource && validatedBlockID !== blockID \? "" : blockID/);
    assert.match(component, /const deadline = window.setTimeout\(\(\) => finish\(null\), 5000\)/);
    assert.match(component, /<WidgetFeedback title=\{widgetMessage\("widget\.custom\.documentUnavailable"\)\}[^>]*onAction=/);
    assert.match(component, /<WidgetFeedback title=\{widgetMessage\("widget\.custom\.noDocumentLinked"\)\}/);
});

test("Classic card typography, focus, and accounting portal styles are scoped to their desktop entry points", () => {
    const css = compile(fileURLToPath(new URL("../src/homepage/theme/builtins/classic/widgets/index.scss", import.meta.url))).css;
    const selector = css.match(/([^{}]+)\{[^{}]*--hp-bench-ink:/)[1];
    assert.match(selector, /\[data-hp-compact-widgets\].*data-widget-placement=homepage/s);
    assert.deepEqual([...selector.matchAll(/data-widget-type=([\w-]+)/g)].map((entry) => entry[1]), [
        "custom-text", "custom-web", "custom-protyle", "fixedAssets", "accounting", "notebrain",
    ]);
    assert.match(css, /data-widget-type=fixedAssets[^{}]*data-widget-type=accounting[^{}]*data-widget-type=notebrain[^{}]*\{[^{}]*font-variant-numeric: tabular-nums/);
    assert.match(css, /accounting-detail-dialog-host--classic[^{}]*:focus-visible[^{}]*\{[^{}]*outline: 2px solid/);
    assert.match(css, /data-widget-type=custom-text[^{}]*\.custom-text\s*\{[^{}]*overflow-wrap: anywhere/);
    assert.match(css, /data-widget-type=custom-web[^{}]*\.web-open-link\s*\{[^{}]*border: 1px solid var\(--hp-bench-edge\)/);
    assert.match(css, /data-widget-type=fixedAssets[^{}]*\.asset-editor label > span\s*\{[^{}]*color: var\(--hp-bench-meta\)/);
});

test("AI knowledge base uses the missing-model prompt only for a ready Classic desktop card", () => {
    const panel = source("../src/features/kb/components/panels/kb-main-panel.svelte");
    const messageList = source("../src/features/kb/components/common/chat-message-list.svelte");
    const gate = panel.match(/needsChatModel = ([^;]+);/)[1];
    assert.match(gate, /compactDesktop && sessionHydrationReady && !legacyReadOnly/);
    assert.match(gate, /kbSettingsLoadState === "ready" && chatModelOptions.length === 0/);
    assert.match(panel, /emptyTitle=\{placement === "mobile" \? entryMessage\("mobile\.ai\.startChat"\) : needsChatModel \? translate\("ai\.chat\.noChatModelConfigured"\) : translate\("mobile\.ai\.startChat"\)\}/);
    assert.match(panel, /preferEmptyCopy=\{needsChatModel\}/);
    assert.match(messageList, /displayEmptyTitle = preferEmptyCopy \|\| chatAppearanceStyle === "default"/);
    assert.match(panel, /onOpenSettings \?\? \(compactDesktop \? onOpenWidgetSettings : undefined\)/);
});
