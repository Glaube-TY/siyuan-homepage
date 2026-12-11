import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { compile } from "sass-embedded";
import { compile as compileSvelte } from "svelte/compiler";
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
    assert.match(host, /\[data-align=center\] \.hp-identity\s*\{[^{}]*display: inline-flex[^{}]*justify-content: center/);
    assert.doesNotMatch(host, /\.hp-identity[^{}]*\{[^{}]*grid-template-columns/);
    assert.match(host, /min-height: var\(--hp-top-banner-height\)/);
    assert.match(header, /status\.text\.includes\("\\n"\)/);
});

test("Desktop banner uses exact user colors and applies glass only to a loaded integrated photo", () => {
    assert.match(host, /color: var\(--homepage-banner-title-color, #fff\)/);
    assert.match(host, /color: var\(--homepage-banner-status-color, #fff\)/);
    assert.match(host, /--hp-top-action-ink: var\(--homepage-banner-button-color, #fff\)/);
    assert.match(host, /hp-banner--awaiting-image[^{}]*\{[^{}]*--hp-top-action-ink: var\(--hp-text\)/);
    assert.match(host, /--hp-top-banner-fade: 14%/);
    assert.match(host, /--hp-top-banner-fade: 16%/);
    assert.match(host, /\[data-banner-content=all\]\[data-banner-glass\] \.hp-banner--image-ready::before\s*\{[^{}]*inset: 0[^{}]*border-radius: inherit[^{}]*var\(--hp-top-glass-opacity\)[^{}]*blur\(var\(--hp-top-glass-blur\)\)/);
    assert.doesNotMatch(host, /\.hp-top-layout\[data-banner-glass\]/);
    assert.match(host, /\.hp-banner--image-ready::after\s*\{[^{}]*transparent var\(--hp-top-banner-fade\)/);
    assert.doesNotMatch(host, /\.hp-top-(?:primary|actions)\b[^{}]*::(?:before|after)|--hp-top-photo-balance/);
    assert.match(header, /integrated && banner\?\.glassEnabled \? banner : undefined/);
    assert.match(header, /glass\?\.glassColorMode === "custom" \? glass\.glassColor/);
    const settingsPanel = source("homepageSetting/tabs/TitleSettingsTab.svelte");
    assert.match(settingsPanel, /\{#if tempBannerEnabled && tempHomepageTopLayout\.bannerContent === "all"\}(?:(?!\{\/if\})[\s\S])*<SettingRow settingId="homepage\.title\.glass-enabled"/);
    const settings = source("homepageSetting/homepageSetting.svelte");
    assert.match(settings, /bannerGlassEnabled: tempBannerGlassEnabled,/);
    assert.doesNotMatch(host, /radial-gradient\(/);
});

test("Desktop actions support an empty list, three skins and directional overflow", () => {
    assert.deepEqual(normalizeButtonsList([]), []);
    assert.ok(normalizeButtonsList(undefined).length > 0);
    const defaultStyle = host.match(/\[data-hp-quick-button-style=default\][^{}]*\.hp-action\s*\{([^{}]+)\}/)?.[1] ?? "";
    assert.match(defaultStyle, /backdrop-filter: none/);
    assert.doesNotMatch(defaultStyle, /(?:background|border(?:-[a-z-]+)?|box-shadow):/);
    assert.match(host, /\[data-hp-quick-button-style=flat\][^{}]*\.hp-action\s*\{[^{}]*border-color: transparent[^{}]*background: transparent[^{}]*backdrop-filter: none/);
    assert.match(host, /\[data-hp-quick-button-style=glass\][^{}]*\.hp-action\s*\{[^{}]*border-block-start-color:[^{}]*backdrop-filter: blur\(12px\)/);
    assert.match(host, /\[data-hp-quick-button-style=glass\][^{}]*\[data-banner-content=all\][^{}]*\.hp-action\s*\{[^{}]*border-block-start-color:[^{}]*backdrop-filter: blur\(16px\)/);
    assert.match(header, /menuAlign=\{actionsFirst \? "start" : "end"\}/);
    const actions = source("theme/components/shared/HomepageActions.svelte");
    assert.match(actions, /menuAlign === "start" \? "bottom-start" : "bottom-end"/);
});

test("The five banner themes delegate their top layout and banner controls to the shared header", () => {
    for (const [directory, name] of [
        ["classic", "ClassicTheme"], ["paper", "PaperTheme"],
        ["card", "CardTheme"], ["hand-drawn", "HandDrawnTheme"], ["technology", "TechnologyTheme"],
    ]) {
        assert.match(source(`theme/builtins/${directory}/${name}.svelte`), /<HomepageTopHeader \{identity\} \{banner\} \{status\} \{actions\} \{topLayout\}/);
        assert.match(source(`theme/builtins/${directory}/definition.ts`), /banner: true/);
        assert.doesNotMatch(source(`theme/builtins/${directory}/${directory}.scss`), /radial-gradient\(ellipse|--homepage-banner-(?:title|status|button)-color/);
    }
});

test("Simple desktop renders a shared header without a banner when global banner settings are enabled", async () => {
    const { outputFiles: [serverBundle] } = await build({
        stdin: {
            contents: [
                'export { definition } from "./theme/builtins/simple-test/definition.ts";',
                'export { default as HomepageTopHeader } from "./theme/components/shared/HomepageTopHeader.svelte";',
                'export { render } from "svelte/server";',
            ].join("\n"),
            resolveDir: fileURLToPath(homepage),
        },
        bundle: true,
        format: "esm",
        platform: "node",
        write: false,
        loader: { ".scss": "empty" },
        plugins: [{
            name: "svelte-server",
            setup(buildContext) {
                buildContext.onLoad({ filter: /\.svelte$/ }, ({ path }) => ({
                    contents: compileSvelte(readFileSync(path, "utf8"), { filename: path, generate: "server" }).js.code,
                }));
            },
        }],
    });
    const { definition, HomepageTopHeader, render } = await import(`data:text/javascript;base64,${Buffer.from(serverBundle.contents).toString("base64")}`);
    assert.equal(definition.id, "builtin.simple-test");
    assert.equal(definition.features.banner, false);
    const simpleStyle = compile(fileURLToPath(new URL("theme/builtins/simple-test/simple-test.scss", homepage))).css;
    assert.match(simpleStyle, /\.hp-simple-header\s*\{[^{}]*--hp-top-standalone-action-ink: initial/);

    const banner = {
        enabled: true, integrated: true, height: 300, imageSrc: "/assets/cover.jpg",
        glassEnabled: true, glassColorMode: "custom", glassColor: "#264269", glassOpacity: 35, glassBlur: 16,
    };
    const props = {
        banner,
        identity: { title: "今日笔记", showIcon: false, icon: { type: "emoji", style: "square" } },
        status: { text: "状态第一行\n状态第二行", mode: "custom", runtimeState: "ready", refreshing: false },
        actions: { items: [] },
        sections: { enabled: false, items: [] },
        regions: {},
    };
    for (const bannerContent of ["all", "none"]) {
        const topLayout = { ...DEFAULT_HOMEPAGE_TOP_LAYOUT, align: "center", bannerContent };
        const sharedHeader = render(HomepageTopHeader, { props: { ...props, topLayout } }).body;
        assert.match(sharedHeader, /class="hp-top-banner"/);
        if (bannerContent === "all") {
            assert.match(sharedHeader, /data-banner-glass="custom"/);
        } else {
            assert.doesNotMatch(sharedHeader, /data-banner-glass|--hp-top-glass-/);
        }
        const { body } = render(definition.renderer, { props: { ...props, topLayout } });
        assert.match(body, /class="hp-top-layout hp-simple-header"[^>]*data-banner-content="none"[^>]*data-align="center"/);
        assert.match(body, /状态第一行\s+状态第二行/);
        assert.doesNotMatch(body, /class="hp-(?:top-)?banner\b|data-banner-glass|--hp-top-banner-height/);
    }
});
