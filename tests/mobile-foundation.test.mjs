import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { disposeMobileDialogNavigation, registerMobileDialogNavigation } from "../src/libs/mobileDialogNavigation.ts";
import { bindMobileThemeTokenGuard, disposeMobileThemeTokenGuard, resolveMobileThemeOverrides } from "../src/libs/mobileThemeTokenGuard.ts";
import { applyMobileCardBackground, applyMobileCardBorder, isLegacyMobileCardBackground, markLegacyMobileCardBackground } from "../src/homepage/mobileHomepage/mobileWidgetAppearance.ts";

test("native back consumes one layer and then forwards receiver, arguments and result", () => {
    const host = Object.assign(new EventTarget(), {
        JSAndroid: {},
        goBack(value) { return [this, value]; },
    });
    globalThis.window = host;
    globalThis.document = { activeElement: null };
    const original = host.goBack;
    const visited = [];
    try {
        const home = registerMobileDialogNavigation(() => visited.push("home"));
        registerMobileDialogNavigation(() => visited.push("sheet"));
        host.goBack();
        assert.deepEqual(visited, ["sheet"]);
        host.goBack();
        assert.deepEqual(visited, ["sheet", "home"]);
        home.close();
        assert.deepEqual(host.goBack("host"), [host, "host"]);
    } finally {
        disposeMobileDialogNavigation();
    }
    assert.equal(host.goBack, original);
});

test("pending close claims repeated back and cancellation retains the layer", async () => {
    globalThis.window = Object.assign(new EventTarget(), { JSAndroid: {}, goBack: () => assert.fail("Host must not be called") });
    globalThis.document = { activeElement: null };
    let requests = 0;
    let cancel;
    try {
        registerMobileDialogNavigation(() => undefined);
        registerMobileDialogNavigation(() => undefined, () => {
            requests++;
            return new Promise((resolve) => { cancel = resolve; });
        });
        window.goBack();
        window.goBack();
        assert.equal(requests, 1);
        cancel(false);
        await new Promise(setImmediate);
        window.goBack();
        assert.equal(requests, 2);
        cancel(false);
        await new Promise(setImmediate);
    } finally {
        disposeMobileDialogNavigation();
    }
});

test("unload with a later wrapper preserves the chain across reloads", () => {
    const host = Object.assign(new EventTarget(), { JSAndroid: {}, goBack(value) { return value + 1; } });
    globalThis.window = host;
    globalThis.document = { activeElement: null };
    registerMobileDialogNavigation(() => undefined);
    const firstWrapper = host.goBack;
    const laterWrapper = function (value) { return firstWrapper.call(this, value) + 10; };
    host.goBack = laterWrapper;
    disposeMobileDialogNavigation();
    assert.equal(host.goBack, laterWrapper);
    assert.equal(host.goBack(2), 13);
    let closed = false;
    registerMobileDialogNavigation(() => { closed = true; });
    host.goBack(2);
    assert.equal(closed, true);
    disposeMobileDialogNavigation();
    assert.equal(host.goBack, laterWrapper);
});

test("missing, valid and intentionally transparent colors stay untouched", () => {
    const inputs = {
        "--b3-theme-accent": "#6a85e3",
        "--b3-theme-primary": "oklch(from #6a85e3 l c h)",
        "--b3-theme-on-primary": "oklch(from #ffffff l c h)",
        "--b3-theme-on-surface": "#444444",
        "--b3-border-color-trans": "transparent",
    };
    const overrides = resolveMobileThemeOverrides(
        (name) => inputs[name] ?? "",
        (value) => !value.startsWith("oklch"),
        (value) => { assert.equal(value, "#6a85e3"); return "#0f172a"; },
        false,
    );
    assert.deepEqual([...overrides], [
        ["--b3-theme-primary", "#6a85e3"],
        ["--b3-theme-on-primary", "#0f172a"],
    ]);
});

test("theme guard batches refresh and disconnects after its last host", () => {
    const original = new Map([["--b3-theme-primary", "#abc"]]);
    let tokens = { "--b3-theme-primary": "oklch(from white l c h)" };
    let observerCallback;
    let observerDisconnected = false;
    let probeRemoved = false;
    let pendingFrame;
    globalThis.CSS = { supports: (_property, value) => !value.startsWith("oklch") };
    globalThis.MutationObserver = class {
        constructor(callback) { observerCallback = callback; }
        observe() {}
        disconnect() { observerDisconnected = true; }
    };
    globalThis.document = {
        documentElement: { dataset: {} },
        head: new EventTarget(),
        body: { appendChild() {} },
        createElement: (tag) => tag === "canvas" ? { getContext: () => null } : {
            setAttribute() {}, remove() { probeRemoved = true; },
        },
    };
    globalThis.getComputedStyle = () => ({ getPropertyValue: (name) => tokens[name] ?? "" });
    globalThis.requestAnimationFrame = (callback) => { pendingFrame = callback; return 1; };
    globalThis.cancelAnimationFrame = () => { pendingFrame = undefined; };
    const host = { style: {
        getPropertyValue: (name) => original.get(name) ?? "",
        getPropertyPriority: () => "",
        setProperty: (name, value) => original.set(name, value),
        removeProperty: (name) => original.delete(name),
    }};
    try {
        const unbind = bindMobileThemeTokenGuard(host);
        assert.equal(original.get("--b3-theme-primary"), "#3575f0");
        tokens = { "--b3-theme-primary": "#557799" };
        observerCallback([{ target: document.documentElement }]);
        pendingFrame();
        assert.equal(original.get("--b3-theme-primary"), "#abc");
        unbind();
        assert.equal(probeRemoved, true);
        assert.equal(observerDisconnected, true);
    } finally {
        disposeMobileThemeTokenGuard();
    }
});

test("legacy styling remains render-only; border changes preserve an explicit or historical background", () => {
    const white = "rgba(255, 255, 255, 0.72)";
    assert.equal(isLegacyMobileCardBackground("rgba(255,255,255,0.72) "), true);
    for (const custom of ["rgba(255,255,255,0.5)", "rgb(255,255,255)", "#ffffff", "rgba(255,254,255,0.72)"]) {
        assert.equal(isLegacyMobileCardBackground(custom), false);
    }
    const inline = new Map();
    const block = { dataset: {}, style: {
        backgroundColor: white,
        getPropertyValue: (name) => inline.get(name) ?? "",
        setProperty: (name, value) => inline.set(name, value),
        removeProperty: (name) => inline.delete(name),
    }};
    markLegacyMobileCardBackground(block);
    assert.equal(block.dataset.mobileBgMode, "legacy-default");
    applyMobileCardBorder(block, "#223344", 2);
    assert.equal(block.style.backgroundColor, white);
    assert.equal(block.dataset.mobileBgMode, "legacy-default");
    applyMobileCardBackground(block, white);
    markLegacyMobileCardBackground(block);
    assert.equal(block.dataset.mobileBgMode, undefined);
});

const componentFile = new URL("../src/components/utils/widgetBlock/widget/visualChart/visualChart.svelte", import.meta.url);
const componentScript = readFileSync(componentFile, "utf8").match(/<script lang="ts">([\s\S]*?)<\/script>/)[1]
    .replace(/^\s*import .*;\r?$/gm, "")
    .replace(/const autoRefreshActive = \$derived\(([^;]+)\);/, "const active = () => $1;")
    .replace(/\bautoRefreshActive\b/g, "active()");
const componentHarness = ts.transpileModule(componentScript + "\nrootElement = {}; mount(); state = () => ({ loading, dataset });", {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function setupVisualChart(type, refreshSeconds) {
    let finishConfig;
    let finishRequest;
    let reads = 0;
    let now = 10_000;
    let observerCallback;
    const timers = new Map();
    let timerId = 0;
    const mockedDocument = Object.assign(new EventTarget(), { visibilityState: "visible" });
    const sandbox = {
        $props: () => ({ plugin: { ADVANCED: true }, runtimeContext: { instanceId: "fixture", deviceViewContext: {} } }),
        $state: (value) => value,
        $derived: (value) => value,
        untrack: (run) => run(),
        onMount: (run) => { sandbox.mount = () => { sandbox.unmount = run(); }; },
        onDestroy: () => undefined,
        window: new EventTarget(),
        document: mockedDocument,
        IntersectionObserver: class {
            constructor(callback) { observerCallback = callback; }
            observe() {}
            disconnect() {}
        },
        resolveWidgetRuntimeInstanceId: () => "fixture",
        loadWidgetInstanceConfig: () => new Promise((resolve) => { finishConfig = resolve; }),
        visualChartConfigFromWidgetContent: () => ({ source: { type, refreshSeconds } }),
        transformVisualChartData: (dataset) => dataset,
        autoMapVisualChartFields: () => undefined,
        loadVisualChartData: () => {
            reads++;
            return new Promise((resolve) => { finishRequest = resolve; });
        },
        clearTimeout: (id) => timers.delete(id),
        setTimeout: (run, delay) => { timers.set(++timerId, { run, delay }); return timerId; },
        Date: { now: () => now },
    };
    runInNewContext(componentHarness, sandbox);
    return {
        activate: (visible) => observerCallback([{ isIntersecting: visible, intersectionRatio: visible ? 1 : 0 }]),
        resolveConfig: () => finishConfig(null),
        resolveRequest: () => finishRequest({ rows: [[42]], columns: ["value"] }),
        state: () => sandbox.state(),
        reads: () => reads,
        timers,
        advance: (time) => { now += time; },
        close: () => sandbox.unmount(),
    };
}

test("hidden chart loads once when visible, for both manual and zero-refresh sources", async () => {
    for (const type of ["manual", "database"]) {
        const chart = setupVisualChart(type, 0);
        chart.resolveConfig();
        await new Promise(setImmediate);
        assert.equal(chart.reads(), 0);
        chart.activate(true);
        chart.activate(true);
        assert.equal(chart.reads(), 1);
        chart.resolveRequest();
        await new Promise(setImmediate);
        assert.equal(chart.state().loading, false);
        assert.equal(chart.timers.size, 0);
        chart.close();
    }
});

test("early intersection loads when config arrives; hiding pauses refresh and destroy suppresses writes", async () => {
    const chart = setupVisualChart("database", 2);
    chart.activate(true);
    assert.equal(chart.reads(), 0);
    chart.resolveConfig();
    await new Promise(setImmediate);
    assert.equal(chart.reads(), 1);
    chart.resolveRequest();
    await new Promise(setImmediate);
    assert.equal(chart.timers.size, 1);
    chart.activate(false);
    assert.equal(chart.timers.size, 0);
    chart.advance(2000);
    chart.activate(true);
    assert.equal(chart.reads(), 2);
    const settled = chart.state().dataset;
    chart.close();
    chart.resolveRequest();
    await new Promise(setImmediate);
    assert.equal(chart.state().dataset, settled);
    assert.equal(chart.timers.size, 0);
});
