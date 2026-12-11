import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";
import { normalizeButtonsList } from "../src/homepage/buttonRegistry.ts";
import { DEFAULT_HOMEPAGE_TOP_LAYOUT, normalizeHomepageTopLayout } from "../src/homepage/theme/runtime/topLayout.ts";

const homepage = new URL("../src/homepage/", import.meta.url);
const source = (name) => readFileSync(new URL(name, homepage), "utf8");
const header = source("theme/components/shared/HomepageTopHeader.svelte");
const host = compile(fileURLToPath(new URL("theme/style/theme-host.scss", homepage))).css;

const axes = [
    ["contentLayout", ["split", "inline", "stacked"]],
    ["bannerPosition", ["before", "after"]],
    ["primaryPosition", ["content-first", "actions-first"]],
    ["bannerContent", ["none", "all"]],
    ["align", ["left", "center", "right"]],
];

test("Desktop top layout retains all 72 combinations and centers multiline content", () => {
    const layouts = axes.reduce((rows, [name, values]) =>
        rows.flatMap((row) => values.map((value) => ({ ...row, [name]: value }))), [{}]);
    assert.equal(layouts.length, 72);
    for (const layout of layouts) {
        assert.deepEqual(normalizeHomepageTopLayout(layout), layout);
    }
    assert.deepEqual(normalizeHomepageTopLayout({}), DEFAULT_HOMEPAGE_TOP_LAYOUT);
    assert.equal(normalizeHomepageTopLayout(undefined, true).bannerContent, "all");
    assert.match(host, /grid-template-columns: minmax\(0, 1fr\) fit-content\(45%\) minmax\(0, 1fr\)/);
    assert.match(host, /grid-template-areas: "actions primary \."/);
    assert.match(host, /\[data-content-layout=stacked\][^{}]*\{[^{}]*flex-direction: column/);
    assert.match(host, /\[data-align=center\][^{}]*\.hp-status\s*\{[^{}]*padding-inline: var\(--hp-top-refresh-slot\)/);
    assert.match(host, /min-height: var\(--hp-top-banner-height\)/);
    assert.match(header, /status\.text\.includes\("\\n"\)/);
});

test("Desktop banner uses exact user colors and applies glass only to the loaded photo", () => {
    assert.match(host, /color: var\(--homepage-banner-title-color, #fff\)/);
    assert.match(host, /color: var\(--homepage-banner-status-color, #fff\)/);
    assert.match(host, /--hp-top-action-ink: var\(--homepage-banner-button-color, #fff\)/);
    assert.match(host, /hp-banner--awaiting-image[^{}]*\{[^{}]*--hp-top-action-ink: var\(--hp-text\)/);
    assert.match(host, /--hp-top-banner-fade: 14%/);
    assert.match(host, /--hp-top-banner-fade: 16%/);
    assert.match(host, /\[data-banner-glass\] \.hp-banner--image-ready::before\s*\{[^{}]*inset: 0[^{}]*border-radius: inherit[^{}]*var\(--hp-top-glass-opacity\)[^{}]*blur\(var\(--hp-top-glass-blur\)\)/);
    assert.match(host, /\.hp-banner--image-ready::after\s*\{[^{}]*transparent var\(--hp-top-banner-fade\)/);
    assert.doesNotMatch(host, /\.hp-top-(?:primary|actions)\b[^{}]*::(?:before|after)|--hp-top-photo-balance/);
    assert.match(header, /banner\.enabled && banner\.glassEnabled \? banner\.glassColorMode/);
    assert.match(header, /banner\.glassColorMode === "custom" \? banner\.glassColor/);
    const settingsPanel = source("homepageSetting/tabs/TitleSettingsTab.svelte");
    assert.match(settingsPanel, /\{#if tempBannerEnabled\}\s*<SettingRow title="横幅毛玻璃层"/);
    const settings = source("homepageSetting/homepageSetting.svelte");
    assert.match(settings, /bannerGlassEnabled: tempBannerGlassEnabled,/);
    assert.doesNotMatch(host, /radial-gradient\(/);
});

test("Desktop actions support an empty list, three skins and directional overflow", () => {
    assert.deepEqual(normalizeButtonsList([]), []);
    assert.ok(normalizeButtonsList(undefined).length > 0);
    assert.match(host, /\[data-hp-quick-button-style=default\][^{}]*\.hp-action/);
    assert.match(host, /\[data-hp-quick-button-style=flat\][^{}]*\.hp-action\s*\{[^{}]*border-color: transparent[^{}]*background: transparent[^{}]*backdrop-filter: none/);
    assert.match(host, /\[data-hp-quick-button-style=glass\][^{}]*\.hp-action\s*\{[^{}]*border-block-start-color:[^{}]*backdrop-filter: blur\(12px\)/);
    assert.match(header, /menuAlign=\{actionsFirst \? "start" : "end"\}/);
    const actions = source("theme/components/shared/HomepageActions.svelte");
    assert.match(actions, /menuAlign === "start" \? "bottom-start" : "bottom-end"/);
});

test("The six desktop themes delegate top layout and banner controls to the shared header", () => {
    for (const [directory, name] of [
        ["classic", "ClassicTheme"], ["simple-test", "SimpleTestTheme"], ["paper", "PaperTheme"],
        ["card", "CardTheme"], ["hand-drawn", "HandDrawnTheme"], ["technology", "TechnologyTheme"],
    ]) {
        assert.match(source(`theme/builtins/${directory}/${name}.svelte`), /<HomepageTopHeader \{identity\} \{banner\} \{status\} \{actions\} \{topLayout\}/);
        assert.match(source(`theme/builtins/${directory}/definition.ts`), /banner: true/);
        assert.doesNotMatch(source(`theme/builtins/${directory}/${directory}.scss`), /radial-gradient\(ellipse|--homepage-banner-(?:title|status|button)-color/);
    }
});
