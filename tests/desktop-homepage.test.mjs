import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { HomepageReadScope, HomepageReadScopeInvalidatedError } from "../src/utils/runtime/homepageReadScope.ts";
import ts from "typescript";
import {
    dismissHomepageMenu,
    homepageNavigationIndex,
    homepageTabIndex,
} from "../src/homepage/theme/components/shared/homepageKeyboard.ts";
import {
    desktopStatisticalColor,
    isDefaultStatisticalColor,
} from "../src/components/utils/widgetBlock/widget/statisticalCard/statisticalCardColor.ts";

test("desktop group tabs wrap and expose one tab stop", () => {
    const ids = ["notes", "charts", "tools"];
    assert.deepEqual(ids.map((id) => homepageTabIndex(id, "charts", ids[0])), [-1, 0, -1]);
    assert.deepEqual(ids.map((id) => homepageTabIndex(id, undefined, ids[0])), [0, -1, -1]);
    assert.equal(homepageNavigationIndex("ArrowRight", 2, 3, false), 0);
    assert.equal(homepageNavigationIndex("ArrowLeft", 0, 3, false), 2);
    assert.equal(homepageNavigationIndex("Home", 2, 3, false), 0);
    assert.equal(homepageNavigationIndex("End", 0, 3, false), 2);
    assert.equal(homepageNavigationIndex("ArrowUp", 1, 3, false), undefined);
});

test("desktop overflow navigates vertically and restores the exact trigger", () => {
    assert.equal(homepageNavigationIndex("ArrowDown", -1, 3, true), 0);
    assert.equal(homepageNavigationIndex("ArrowUp", -1, 3, true), 2);
    assert.equal(homepageNavigationIndex("ArrowDown", 2, 3, true), 0);
    assert.equal(homepageNavigationIndex("ArrowUp", 0, 3, true), 2);
    assert.equal(homepageNavigationIndex("Home", 1, 3, true), 0);
    assert.equal(homepageNavigationIndex("End", 1, 3, true), 2);
    assert.equal(homepageNavigationIndex("Home", 0, 0, true), undefined);
    const focusCalls = [];
    const trigger = { focus: (options) => focusCalls.push(options) };
    dismissHomepageMenu(trigger, false);
    dismissHomepageMenu(trigger, true);
    assert.deepEqual(focusCalls, [{ preventScroll: true }]);
});

test("desktop statistic defaults follow the host foreground and explicit colors win", () => {
    for (const legacyColor of ["", "#000", "#000000", "rgb(0 0 0)", "rgb(0, 0, 0)"]) {
        assert.equal(isDefaultStatisticalColor(legacyColor), true);
        assert.equal(desktopStatisticalColor(legacyColor, false), "var(--b3-theme-on-background, CanvasText)");
    }
    assert.equal(desktopStatisticalColor("#000000", true), "#000000");
    assert.equal(desktopStatisticalColor("#227755", false), "#227755");
});

test("desktop theme transitions only snapshot widget identity after initial layout restore", () => {
    const homepage = readFileSync(new URL("../src/homepage/homepage.svelte", import.meta.url), "utf8");
    assert.match(homepage, /function activateThemeResolution\([^)]*\): void \{\s*if \(\s*homepageInitialLoadState === "ready"\s*&& nextResolution\.effectiveThemeId !== themeResolution\.effectiveThemeId\s*&& homepageRootElement\s*\) \{\s*pendingThemeWidgetIdentitySnapshot = collectThemeWidgetIdentityElements\(\)/);
    assert.match(homepage, /themeResolution = nextResolution;\s*scheduleThemeRegionValidation\(\);/);
});


const readProjectSource = (relativePath) => readFileSync(new URL("../src/" + relativePath, import.meta.url), "utf8");
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;

test("desktop initial restore takes exactly one new validated snapshot after an identified interruption", async () => {
    const homepage = readProjectSource("homepage/homepage.svelte");
    const retry = homepage.match(/ {12}try \{\n {16}await updateHomepage\("initial-load", readScope\);[^]*?\n {12}\}\n {12}if \(homepageComponentDestroyed\) return;\n {12}startupTrace\.checkpoint\("homepage-data-ready"\);/);
    assert.ok(retry);
    const run = new AsyncFunction("priorScope", "updateHomepage", "plugin", "startupAbort", "HomepageReadScope", "HomepageReadScopeInvalidatedError",
        'let readScope = priorScope, homepageOpenReadScope = priorScope; const homepageComponentDestroyed = false; const startupTrace = { checkpoint() {} };\n' + retry[0]);
    const noWait = () => { throw new Error("unexpected sync wait"); };
    const attempt = (scope, update, wait = noWait, abort = new AbortController()) => run(
        scope, update, { waitForHomepageStartupSync: wait }, abort, HomepageReadScope, HomepageReadScopeInvalidatedError,
    );

    const plugin = {};
    const staleScope = new HomepageReadScope(plugin);
    const nextScopes = [];
    const syncCompleted = Promise.withResolvers();
    const waitingForSync = Promise.withResolvers();
    const actual = attempt(staleScope, async (_mode, scope) => {
        nextScopes.push(scope);
        if (scope === staleScope) {
            scope.invalidate();
            scope.assertCurrent();
        }
        return scope.read("/device-views/desktop/layout.json", async () => ({ revision: 422 }));
    }, () => { waitingForSync.resolve(); return syncCompleted.promise; });
    try {
        await waitingForSync.promise;
        assert.deepEqual(nextScopes, [staleScope]);
        assert.throws(() => staleScope.assertCurrent(), (error) => !(error instanceof HomepageReadScopeInvalidatedError));
        syncCompleted.resolve(true);
        await actual;
        assert.equal(nextScopes.length, 2);
        assert.notEqual(nextScopes[1], staleScope);
    } finally {
        nextScopes.forEach((scope) => scope.close());
    }

    const corruptedScope = new HomepageReadScope(plugin);
    const realStructureError = new Error("目标主页组件未完整恢复");
    let attempts = 0;
    try {
        await assert.rejects(attempt(corruptedScope, async () => { attempts += 1; throw realStructureError; }), (error) => error === realStructureError);
        assert.equal(attempts, 1);
    } finally { corruptedScope.close(); }

    const interrupted = new HomepageReadScope(plugin);
    const repeatedScopes = [];
    try {
        await assert.rejects(attempt(interrupted, async (_mode, scope) => {
            repeatedScopes.push(scope);
            scope.invalidate();
            scope.assertCurrent();
        }, async () => true), HomepageReadScopeInvalidatedError);
        assert.equal(repeatedScopes.length, 2);
    } finally { repeatedScopes.forEach((scope) => scope.close()); }

    const timedOut = new HomepageReadScope(plugin);
    let timeoutAttempts = 0;
    await assert.rejects(attempt(timedOut, async (_mode, scope) => {
        timeoutAttempts += 1;
        scope.invalidate();
        scope.assertCurrent();
    }, async () => false), HomepageReadScopeInvalidatedError);
    assert.equal(timeoutAttempts, 1);
});

test("desktop startup sync wait observes the existing host events and always removes its listeners", async () => {
    const index = ts.createSourceFile("index.ts", readProjectSource("index.ts"), ts.ScriptTarget.Latest, true);
    const pluginClass = index.statements.find((statement) => statement.name?.text === "PluginHomepage");
    const method = pluginClass?.members.find((member) => member.name?.text === "waitForHomepageStartupSync");
    assert.ok(method);
    const runtime = ts.transpileModule("class StartupHost { constructor() { this.eventBus = bus; this.homepageSyncInProgress = true; } " + method.getText(index) + " }", {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const listeners = new Map();
    let scheduled;
    let clearCount = 0;
    const bus = {
        on: (name, callback) => listeners.set(name, callback),
        off: (name, callback) => { assert.equal(listeners.get(name), callback); listeners.delete(name); },
    };
    const simulatedWindow = {
        setTimeout: (callback, wait) => { assert.equal(wait, 12000); scheduled = callback; return 1; },
        clearTimeout: () => { clearCount += 1; },
    };
    const host = new Function("bus", "window", runtime + "\nreturn new StartupHost();")(bus, simulatedWindow);
    for (const terminalEvent of ["sync-end", "sync-fail"]) {
        const completion = host.waitForHomepageStartupSync(new AbortController().signal);
        assert.equal(listeners.size, 2);
        listeners.get(terminalEvent)();
        assert.equal(await completion, true);
        assert.equal(listeners.size, 0);
    }

    const timeout = host.waitForHomepageStartupSync(new AbortController().signal);
    scheduled();
    assert.equal(await timeout, false);
    assert.equal(listeners.size, 0);

    const cancelled = new AbortController();
    const cancelResult = host.waitForHomepageStartupSync(cancelled.signal);
    cancelled.abort();
    assert.equal(await cancelResult, false);
    assert.equal(listeners.size, 0);
    assert.equal(clearCount, 4);
    assert.equal(await host.waitForHomepageStartupSync(cancelled.signal), false);
    host.homepageSyncInProgress = false;
    assert.equal(await host.waitForHomepageStartupSync(new AbortController().signal), true);
});

test("layout restore keeps its fatal result and only classifies a proven snapshot invalidation as replayable", () => {
    const homepage = readProjectSource("homepage/homepage.svelte");
    assert.match(homepage, /catch \(rollbackError\)[^]*?if \(fallbackContainer\?\.isConnected && previousCompleteSnapshot\)[^]*?markSectionRuntimeState\(previousVisibleSectionId, "failed"\);[^]*?error instanceof HomepageReadScopeInvalidatedError[^]*?throw rollbackError/);
    const layouts = ts.createSourceFile("layout-shared.ts",
        readProjectSource("components/utils/widgetBlock/utils/layout-shared.ts"), ts.ScriptTarget.Latest, true);
    const transaction = layouts.statements.find((statement) => statement.name?.text === "restoreLayoutForContainer");
    const resultDeclaration = transaction?.body.statements.find((statement) =>
        statement.declarationList?.declarations[0]?.name?.text === "finish");
    assert.ok(resultDeclaration);
    const compiled = ts.transpileModule(resultDeclaration.getText(layouts), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    const finish = new Function("HomepageReadScopeInvalidatedError", compiled + "\nreturn finish;")(HomepageReadScopeInvalidatedError);
    const stale = finish("fatal", 422, ["known-card"], new HomepageReadScopeInvalidatedError());
    assert.equal(stale.status, "fatal");
    assert.equal(stale.structuralComplete, false);
    assert.equal(stale.failureKind, "read-snapshot-invalidated");
    assert.deepEqual(stale.expectedIds, ["known-card"]);
    for (const structuralError of ["可逆 DOM 提交验证失败", "真实配置缺失", "主页读取期间配置已变化；DOM 回滚失败"]) {
        const failed = finish("fatal", 422, ["known-card"], structuralError);
        assert.equal(failed.failureKind, undefined);
        assert.equal(failed.reason, structuralError);
        assert.equal(failed.status, "fatal");
    }
});
