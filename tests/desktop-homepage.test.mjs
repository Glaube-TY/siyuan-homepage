import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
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
