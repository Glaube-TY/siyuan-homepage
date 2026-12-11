import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";
import {
    applyWidgetAppearanceCompatibility,
    setWidgetAppearanceMode,
} from "../src/homepage/theme/widgetAppearance/widgetAppearanceCompat.ts";

function compileThemeRules(filename) {
    const css = compile(fileURLToPath(new URL("../src/homepage/theme/" + filename, import.meta.url))).css;
    return [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)].map(([, selector, declarations]) => ({
        selector: selector.trim(),
        declarations,
    }));
}

const shared = compileThemeRules("style/theme-host.scss");
const classic = compileThemeRules("builtins/classic/widgets/index.scss");

test("Desktop image widgets use only their outer clip and retain their own image colors", () => {
    const backdrops = shared.filter(({ selector }) => selector.includes("data-widget-placement=homepage"));
    for (const marker of [
        ".content-display-classic[data-clock-backdrop]",
        ".timer[data-clock-backdrop]",
        "[data-weather-style=simple1]",
        ".quote-image",
        ".stikynot-display[data-stikynot-preset]:not([data-stikynot-preset=default])",
    ]) {
        assert.ok(backdrops.some(({ selector, declarations }) =>
            selector.includes(marker) && declarations.includes("border-radius: 0;")), marker);
    }

    const imageRules = classic.filter(({ selector }) =>
        /data-clock-backdrop|data-weather-style=|quote-image|shp-countdown-card-svg-overlay/.test(selector)
        && !selector.includes(":not("));
    assert.ok(imageRules.every(({ declarations }) =>
        !/(?:background(?:-image)?|color|fill):/.test(declarations)));
    assert.ok(classic.some(({ selector, declarations }) =>
        selector.includes(".content-display-classic:not([data-clock-backdrop]) .time")
        && declarations.includes("color: var(--hp-viz-ink);")));
    assert.ok(classic.some(({ selector, declarations }) =>
        selector.includes(".content-display:not(.quote-image) .daily-quote-content-container")
        && declarations.includes("color: var(--hp-life-ink);")));
});

test("Countdown image cards use one light scrim without the inset SVG rectangle", () => {
    const imageRule = shared.find(({ selector }) => selector.endsWith(".shp-countdown-widget-cards > button.image"));
    assert.match(imageRule?.declarations ?? "", /background-image: linear-gradient\([^;]+(?:0\.28|28%)[^;]+\), var\(--shp-card-image\);/);
    assert.ok(shared.some(({ selector, declarations }) =>
        selector.endsWith("button.image .shp-countdown-card-svg-overlay")
        && declarations.includes("display: none;")));
});

test("Desktop clock and quote veil stays under the text and only coats photos", () => {
    const photoVeil = shared.find(({ selector, declarations }) =>
        selector.includes(".content-display-classic[data-clock-backdrop]::before")
        && declarations.includes("backdrop-filter: blur(2px);"));
    assert.ok(photoVeil);
    const desktopWidget = ".homepage-container[data-hp-theme] .widget-block[data-widget-placement=homepage]";
    assert.deepEqual(photoVeil.selector.split(/,\s*/), [
        desktopWidget + "[data-widget-type=timedate] .content-display-classic[data-clock-backdrop]::before",
        desktopWidget + "[data-widget-type=dailyQuote] .content-display.quote-image .overlay",
    ]);
    assert.match(photoVeil.declarations, /background: color-mix\(in srgb, var\(--b3-theme-background, Canvas\) 26%, transparent\);/);
    assert.match(photoVeil.declarations, /inset: 0;[\s\S]*z-index: 0;[\s\S]*border-radius: inherit;/);
    assert.match(photoVeil.declarations, /pointer-events: none;/);
    assert.ok(shared.some(({ selector, declarations }) =>
        selector.endsWith(".content-display-classic[data-clock-backdrop] > div")
        && declarations.includes("z-index: 1;")));
    assert.ok(classic.some(({ selector, declarations }) =>
        selector.endsWith(".content-display:not(.quote-image) .overlay")
        && declarations.includes("backdrop-filter: none;")));
    assert.ok(shared.some(({ selector, declarations }) =>
        selector.endsWith(".content-display.quote-image .classic-quote-reading blockquote::before")
        && declarations.includes("color: inherit;")));
});

test("Classic sticky note paper overrides only apply to the plain preset", () => {
    const rules = classic.filter(({ selector }) => selector.includes("[data-stikynot-preset"));
    assert.ok(rules.length > 0);
    assert.ok(rules.every(({ selector }) => selector.includes("[data-stikynot-preset=default]")));
    assert.ok(rules.every(({ declarations }) => !declarations.includes("background-image: none")));
});

test("Legacy widget images bypass desktop theme surfaces and clear with appearance reset", () => {
    const attributes = new Map([["style", 'grid-row: span 3; background-image: url("photo.jpg");']]);
    const element = {
        dataset: {},
        style: { backgroundImage: 'url("photo.jpg")' },
        getAttribute(name) { return attributes.get(name) ?? null; },
        setAttribute(name, value) { attributes.set(name, value); },
        removeAttribute(name) { attributes.delete(name); },
        toggleAttribute(name, present) {
            if (present) attributes.set(name, "");
            else attributes.delete(name);
            return present;
        },
    };
    const imageMarker = "data-hp-widget-custom-background";
    assert.equal(applyWidgetAppearanceCompatibility(element).mode, "custom");
    assert.ok(attributes.has(imageMarker));
    setWidgetAppearanceMode(element, "inherit");
    assert.equal(attributes.get("style"), "grid-row: span 3;");
    assert.ok(!attributes.has(imageMarker));

    const shellRules = shared.filter(({ selector, declarations }) =>
        selector.includes("data-hp-widget-appearance-policy=theme-controlled")
        && /\bbackground: .* !important;/.test(declarations));
    assert.equal(shellRules.length, 2);
    assert.ok(shellRules.every(({ selector }) => selector.includes(":where(:not([" + imageMarker + "]))")));
    for (const theme of ["card", "hand-drawn", "paper", "technology"]) {
        const rules = compileThemeRules("builtins/" + theme + "/widgets/_base.scss");
        assert.ok(rules.some(({ selector, declarations }) =>
            selector.includes(":where(:not([" + imageMarker + "]))")
            && declarations.includes("background: transparent !important;")), theme);
        if (theme === "paper") {
            assert.ok(rules.some(({ selector, declarations }) =>
                selector.endsWith(":where(:not([" + imageMarker + "]))::before")
                && declarations.includes("background: var(--hp-paper-texture)")));
        }
    }
});
