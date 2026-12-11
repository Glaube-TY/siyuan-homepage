import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createI18n } from "../src/i18n/createI18n.ts";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { isDefaultStatisticalColor as isDefault } from "../src/components/utils/widgetBlock/widget/statisticalCard/statisticalCardColor.ts";
import { HomepageReadScope, invalidateHomepageReads, withHomepageFileMutation } from "../src/utils/runtime/homepageReadScope.ts";
import { isMobileWidgetNearViewport, isMobileWidgetSectionVisible } from "../src/homepage/mobileHomepage/mobileWidgetViewport.ts";
import { closeOnMobileBack, disposeMobileDialogNavigation, registerMobileDialogNavigation } from "../src/libs/mobileDialogNavigation.ts";
import { bindMobileThemeTokenGuard, disposeMobileThemeTokenGuard, resolveMobileThemeOverrides } from "../src/libs/mobileThemeTokenGuard.ts";
import { resolveMobileQuickActionsPlacement } from "../src/homepage/mobileQuickActions/mobileQuickActionsConfig.ts";
import {
    applyMobileCardBackground,
    applyMobileCardBorder,
    isLegacyMobileCardBackground,
    markLegacyMobileCardBackground,
    readMobileCardBackgroundMode,
    readMobileCardSize,
} from "../src/homepage/mobileHomepage/mobileWidgetAppearance.ts";

const englishMessages = JSON.parse(readFileSync(new URL("../public/i18n/en_US.json", import.meta.url), "utf8"));
const chineseMessages = JSON.parse(readFileSync(new URL("../public/i18n/zh_CN.json", import.meta.url), "utf8"));
const englishI18n = createI18n("en", englishMessages, englishMessages);
const chineseI18n = createI18n("zh-CN", chineseMessages, englishMessages);

function i18nModule(messages) {
    return { getHostI18n: () => messages };
}

test("rotation fits the shortcut launcher and menu without changing the saved portrait position", () => {
    const preferredPosition = Object.freeze({ side: "right", y: 729 });
    const options = { buttonSize: 52, topGap: 14, bottomGap: 18 };
    const portrait = resolveMobileQuickActionsPlacement(preferredPosition, { ...options, viewportHeight: 873 });
    const landscape = resolveMobileQuickActionsPlacement(preferredPosition, { ...options, viewportHeight: 380 });
    assert.equal(landscape.position.y, 310);
    assert.equal(landscape.opensDownward, false);
    assert.equal(landscape.listMaxHeight, 286);
    assert.deepEqual(resolveMobileQuickActionsPlacement(preferredPosition, { ...options, viewportHeight: 873 }), portrait);
    assert.equal(portrait.position.y, 729);
    const nearTop = resolveMobileQuickActionsPlacement({ side: "left", y: 14 }, { ...options, viewportHeight: 380 });
    assert.equal(nearTop.opensDownward, true);
    assert.equal(nearTop.listMaxHeight, 286);
});

test("mobile notification status ignores WebView notification permission", () => {
    const source = readFileSync(new URL("../src/features/notification-center/notification-center-device.ts", import.meta.url), "utf8");
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    const exports = {};
    for (const permission of ["granted", "denied"]) {
        runInNewContext(compiled, { exports, require: (id) => id === "@/i18n/pluginI18n" ? i18nModule(chineseI18n) : {}, Notification: { permission } });
        assert.equal(exports.getMobileNotificationPermissionStatus(true).state, "unknown");
        assert.equal(exports.getMobileNotificationPermissionStatus(true).label, "无法直接检测（未知）");
        assert.equal(exports.getMobileNotificationPermissionStatus(false).state, "unavailable");
        assert.equal(exports.getMobileNotificationPermissionStatus(false).label, "需在手机端确认");
    }
});

test("diary quick create keeps the same actions when tasks are disabled", async () => {
    const source = readFileSync(new URL("../src/components/utils/widgetBlock/widget/enhancedDiary/workspace/components/WorkspaceQuickCreateFab.svelte", import.meta.url), "utf8");
    const [, actionModule] = source.match(/^<script module lang="ts">([\s\S]+?)<\/script>/);
    const compiled = ts.transpileModule(actionModule, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    const exports = {};
    runInNewContext(compiled, { exports });
    const calls = [];
    const callbacks = [() => calls.push("task"), () => calls.push("record"), async () => calls.push("diary")];
    const english = JSON.parse(readFileSync(new URL("../public/i18n/en_US.json", import.meta.url), "utf8"));
    const chinese = JSON.parse(readFileSync(new URL("../public/i18n/zh_CN.json", import.meta.url), "utf8"));
    const zh = createI18n("zh-CN", chinese, english);
    const en = createI18n("en", english, english);
    const allActions = exports.getWorkspaceQuickCreateActions(zh.t, true, ...callbacks);
    const basicActions = exports.getWorkspaceQuickCreateActions(zh.t, false, ...callbacks);
    const englishActions = exports.getWorkspaceQuickCreateActions(en.t, true, ...callbacks);
    assert.deepEqual(Array.from(englishActions, (action) => action.label), ["New task", "Quick entry", "Open and fill in template"]);
    assert.deepEqual(Array.from(allActions, (action) => action.label), ["新建任务", "快速记录", "打开并补模板"]);
    assert.deepEqual(Array.from(basicActions, (action) => action.label), ["快速记录", "打开并补模板"]);
    for (const action of allActions) await action.run();
    for (const action of basicActions) await action.run();
    assert.deepEqual(calls, ["task", "record", "diary", "record", "diary"]);
});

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

test("mobile child navigation consumes one layer and unregisters a dismissed child", () => {
    const host = Object.assign(new EventTarget(), { JSAndroid: {}, goBack: () => "host" });
    globalThis.window = host;
    globalThis.document = { activeElement: null };
    const closed = [];
    const desktop = { closest: () => null };
    const mobile = { closest: (selector) => selector === ".siyuan-homepage-mobile-overlay-layer" ? {} : null };
    try {
        assert.equal(closeOnMobileBack(desktop, () => assert.fail("Desktop registered")), undefined);
        registerMobileDialogNavigation(() => closed.push("workspace"));
        const sheet = closeOnMobileBack(mobile, () => closed.push("sheet"));
        let settingsDetailOpen = true;
        const settings = registerMobileDialogNavigation(
            () => closed.push("settings"),
            () => {
                if (settingsDetailOpen) {
                    settingsDetailOpen = false;
                    closed.push("settings category");
                } else {
                    settings.close();
                }
            },
        );
        host.goBack();
        host.goBack();
        assert.deepEqual(closed, ["settings category", "settings"]);
        sheet.destroy();
        host.goBack();
        assert.deepEqual(closed, ["settings category", "settings", "workspace"]);
        assert.equal(host.goBack(), "host");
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

test("mobile card size uses the actual grid spans, including tall and full-width cards", () => {
    const read = (gridColumn, gridRow) => readMobileCardSize({ gridColumn, gridRow });
    assert.equal(read("", ""), 11);
    assert.equal(read("span 2", "auto"), 12);
    assert.equal(read("auto", "span 2 / auto"), 21);
    assert.equal(read("span 2", "span 2"), 22);
    assert.equal(read("auto / span 2", "span 3"), 32);
    assert.equal(read("span 2 / auto", "span 4"), 42);
    assert.equal(read("span 9", "span 2"), 11);
});

function readSvelteFunctions(file, names) {
    const view = readFileSync(new URL(`../src/${file}.svelte`, import.meta.url), "utf8");
    const script = view.match(/<script lang="ts">([\s\S]+?)<\/script>/)?.[1];
    assert.ok(script);
    const tree = ts.createSourceFile(file + ".ts", script, ts.ScriptTarget.Latest, true);
    const statements = tree.statements
        .filter((node) => ts.isFunctionDeclaration(node) && names.includes(node.name?.text))
        .map((node) => node.getText(tree).replace(/^export\s+/, ""));
    assert.equal(statements.length, names.length);
    return ts.transpile(statements.join("\n"), { target: ts.ScriptTarget.ES2022 });
}

test("custom mode exposes a draft without a write; explicit changes and theme reset preserve borders", async () => {
    const legacy = "rgba(255, 255, 255, 0.72)";
    const inline = new Map();
    const blockElement = {
        dataset: { mobileBgMode: "legacy-default" },
        style: {
            backgroundColor: legacy,
            borderColor: "#223344",
            getPropertyValue: (name) => inline.get(name) ?? "",
            getPropertyPriority: () => "",
            setProperty(name, value) {
                if (name === "background-color") this.backgroundColor = value;
                else inline.set(name, value);
            },
            removeProperty: (name) => inline.delete(name),
        },
    };
    let allowSave = true;
    const submissions = [];
    const code = readSvelteFunctions("homepage/mobileHomepage/MobileWidgetStyleSheet", ["commitBackground", "selectBackgroundMode"]);
    const page = runInNewContext(
        `let backgroundMode = readMobileCardBackgroundMode(blockElement), styleSaving = false;
        ${code}
        ({ mode: () => backgroundMode, selectBackgroundMode, commitBackground });`,
        { blockElement, readMobileCardBackgroundMode, applyMobileCardBackground, onStyleChanged: () => {
            submissions.push(blockElement.style.backgroundColor);
            return allowSave;
        } },
    );
    assert.equal(page.mode(), "theme");
    await page.selectBackgroundMode("theme");
    await page.selectBackgroundMode("custom");
    assert.equal(page.mode(), "custom");
    assert.equal(submissions.length, 0);
    assert.equal(blockElement.style.backgroundColor, legacy);
    assert.equal(blockElement.dataset.mobileBgMode, "legacy-default");

    await page.commitBackground(legacy);
    assert.equal(readMobileCardBackgroundMode(blockElement), "custom");
    assert.equal(inline.get("--hp-mobile-custom-card-background"), "1");
    allowSave = false;
    await page.selectBackgroundMode("theme");
    assert.equal(page.mode(), "custom");
    assert.equal(blockElement.style.backgroundColor, legacy);
    assert.equal(inline.get("--hp-mobile-custom-card-background"), "1");
    allowSave = true;
    await page.selectBackgroundMode("theme");
    assert.equal(page.mode(), "theme");
    assert.equal(readMobileCardBackgroundMode(blockElement), "theme");
    assert.equal(blockElement.style.backgroundColor, "");
    assert.equal(inline.size, 0);
    assert.equal(blockElement.style.borderColor, "#223344");
    assert.deepEqual(submissions, [legacy, "", ""]);
});

test("content sheet back climbs each subpage and exits existing settings directly", () => {
    const source = readSvelteFunctions("homepage/mobileHomepage/MobileWidgetContentSheet", ["requestBack"]);
    const createPage = (view, directEdit, busy = false) => runInNewContext(
        `let subpageRevision = 0, closed = 0, selectedContentType = "favorites";
        function onClose() { closed++; }
        ${source}
        ({ requestBack, state: () => [view, subpageRevision, closed, selectedContentType] });`,
        { view, directEdit, busy },
    );
    for (const subpage of ["music-cloud", "favorites-manager", "countdown-center", "review-notify", "focus-notify"]) {
        const page = createPage(subpage, true);
        assert.equal(page.requestBack(), true);
        assert.deepEqual(Array.from(page.state()), ["settings", 1, 0, "favorites"]);
        page.requestBack();
        assert.equal(page.state()[2], 1);
    }
    const addPage = createPage("settings", false);
    for (const next of ["widgets", "categories"]) {
        addPage.requestBack();
        assert.equal(addPage.state()[0], next);
        assert.equal(addPage.state()[2], 0);
        assert.equal(addPage.state()[3], "");
    }
    addPage.requestBack();
    assert.equal(addPage.state()[2], 1);
    const saving = createPage("favorites-manager", true, true);
    assert.equal(saving.requestBack(), true);
    assert.deepEqual(Array.from(saving.state()), ["favorites-manager", 0, 0, "favorites"]);
});

test("statistical cards recognize legacy black and preserve user-selected colors", () => {
    for (const color of [undefined, null, "", " #000 ", "#000000", "rgb(0, 0, 0)", "RGB(0 0 0)"]) {
        assert.equal(isDefault(color), true, String(color));
    }
    for (const color of ["#010000", "#00a268", "#00000080", "rgba(0, 0, 0, .5)", "rgb(0, 2, 0)"]) {
        assert.equal(isDefault(color), false, color);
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
        getPropertyPriority: () => "",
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
    assert.equal(readMobileCardBackgroundMode(block), "custom");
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
        useI18n: () => ({ t: key => key }),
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

test("deferred appearance presents the cached value before external resolution", async () => {
    const file = new URL("../src/utils/runtime/deferredAppearance.ts", import.meta.url);
    const compiled = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    const exported = {};
    const scheduled = [];
    runInNewContext(compiled, {
        exports: exported,
        AbortController,
        require: () => ({
            scheduleIdleTask(callback) {
                const scheduledTask = { callback, canceled: false };
                scheduled.push(scheduledTask);
                return () => { scheduledTask.canceled = true; };
            },
        }),
    });
    const cache = new Map([["bing", "old"]]);
    const applied = [];
    const updater = exported.createDeferredAppearanceUpdater(cache);
    const deferred = Promise.withResolvers();
    let signal;
    const start = updater.prepare({
        key: "bing",
        initial: "empty",
        load: (nextSignal) => {
            signal = nextSignal;
            return deferred.promise;
        },
    }, (value) => applied.push(value));
    assert.deepEqual(applied, ["old"]);
    start();
    start();
    assert.equal(scheduled.length, 1);
    scheduled.shift().callback();
    await Promise.resolve();
    updater.prepare({ initial: "local" }, (value) => applied.push(value))();
    assert.equal(signal.aborted, true);
    deferred.resolve("stale");
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(applied, ["old", "local"]);
    assert.equal(cache.get("bing"), "old");

    updater.prepare({
        key: "bing", initial: "empty", load: () => { throw Error("proxy timeout"); },
    }, (value) => applied.push(value))();
    scheduled.shift().callback();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(applied, ["old", "local", "old"]);
    assert.equal(cache.get("bing"), "old");
});

test("homepage reads reuse validated snapshots and leave write verification on the live read path", async () => {
    const scope = new HomepageReadScope({});
    const path = "/data/storage/petal/siyuan-homepage/device-views/mobile-shared/mobile-homepage/layout.json";
    let revision = 4;
    let reads = 0;
    const load = async () => ({ config: { width: 2 }, revision, read: ++reads });
    try {
        const [left, right] = await Promise.all([scope.read(path, load), scope.read(path, load)]);
        assert.equal(reads, 1);
        left.config.width = 5;
        assert.equal(right.config.width, 2);
        await withHomepageFileMutation([path], async () => { revision += 1; });
        assert.throws(() => scope.assertCurrent());
        const verified = await load();
        assert.equal(verified.revision, 5);
        assert.equal((await scope.read(path, load)).revision, 5);
        assert.equal(reads, 3);
        invalidateHomepageReads();
        assert.equal((await scope.read(path, load)).read, 4);
    } finally {
        scope.close();
    }
});

test("homepage read scope discards invalidated in-flight reads and retries missing or invalid JSON", async () => {
    const scope = new HomepageReadScope({});
    const stale = Promise.withResolvers();
    let reads = 0;
    const load = async () => ++reads === 1 ? stale.promise : { revision: 2 };
    try {
        const inFlight = scope.read("/layout.json", load);
        await Promise.resolve();
        await withHomepageFileMutation(["/layout.json"], async () => undefined);
        stale.resolve({ revision: 1 });
        assert.deepEqual(await inFlight, { revision: 2 });
        assert.equal(await scope.read("/missing.json", async () => null), null);
        assert.deepEqual(await scope.read("/missing.json", async () => ({ revision: 3 })), { revision: 3 });
        await assert.rejects(scope.read("/bad.json", async () => { throw new SyntaxError("bad JSON"); }), SyntaxError);
        assert.deepEqual(await scope.read("/bad.json", async () => ({ revision: 4 })), { revision: 4 });
    } finally {
        scope.close();
    }
});

test("mobile viewport only initiates nearby active-section work or the requested all view", () => {
    const widgets = [
        { section: "diary", top: 50, bottom: 180, height: 130 },
        { section: "diary", top: 930, bottom: 1060, height: 130 },
        { section: "diary", top: 1110, bottom: 1240, height: 130 },
        { section: "stats", top: 200, bottom: 330, height: 130 },
    ];
    const viewport = { top: 0, bottom: 873 };
    const mount = (activeSection) => widgets
        .filter((widget) => isMobileWidgetSectionVisible(widget.section, activeSection, "all"))
        .filter((widget) => isMobileWidgetNearViewport(widget, viewport));
    assert.deepEqual(mount("diary"), widgets.slice(0, 2));
    assert.deepEqual(mount("stats"), [widgets[3]]);
    assert.deepEqual(mount("all"), [widgets[0], widgets[1], widgets[3]]);
});

test("a deferred mobile card starts work only in its active section and disposes it on exit", async () => {
    const file = new URL("../src/homepage/mobileHomepage/mobileWidgetBlock.ts", import.meta.url);
    const compiled = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    const exported = {};
    const operations = [];
    const options = {
        "@/i18n/pluginI18n": i18nModule(englishI18n),
        svelte: { unmount: (widget) => operations.push([widget.type, "dispose"]) },
        "@/components/tools/siyuanIcon": { renderSiyuanIcon: () => "" },
        "../../components/utils/widgetBlock/widgetMountRegistry": {
            mountWidgetContent(element, plugin, content) {
                const widget = JSON.parse(content);
                operations.push([widget.type, widget.type === "countdownTimer" ? "timer" : "sql"]);
                return widget;
            },
        },
        "../../components/utils/widgetBlock/utils/layout-shared": { stringifyWidgetConfigForMount: JSON.stringify },
        "@/homepage/deviceView/widgetInstanceRepository": {
            loadWidgetInstanceConfig: async (context, id) => {
                operations.push([id, "read"]);
                return { type: id };
            },
        },
        "./mobileWidgetAppearance": { markLegacyMobileCardBackground: () => undefined },
    };
    runInNewContext(compiled, {
        exports: exported,
        document: {
            createElement: () => ({ dataset: {}, style: { gridColumn: "", gridRow: "" }, setAttribute() {}, addEventListener() {} }),
        },
        require: (name) => options[name] ?? {},
    });
    const widgets = ["countdownTimer", "heatmap"].map((id) => new exported.WidgetBlock({}, { value: null }, id, "", "", { deviceViewContext: {} }));
    let section = "notes";
    const isCurrent = () => isMobileWidgetSectionVisible("tools", section, "all");
    await Promise.all(widgets.map((widget) => widget.ensureContent(isCurrent)));
    assert.deepEqual(operations, []);
    section = "tools";
    await Promise.all(widgets.map((widget) => widget.ensureContent(isCurrent)));
    assert.deepEqual(operations, [["countdownTimer", "read"], ["heatmap", "read"], ["countdownTimer", "timer"], ["heatmap", "sql"]]);
    section = "notes";
    widgets.forEach((widget) => widget.suspendContent());
    assert.deepEqual(operations.slice(-2), [["countdownTimer", "dispose"], ["heatmap", "dispose"]]);
    assert.equal(widgets.some((widget) => widget.hasMountedContent()), false);
});
