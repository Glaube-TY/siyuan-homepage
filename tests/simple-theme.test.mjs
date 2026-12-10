import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";

const source = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");
const styles = (relative) => compile(fileURLToPath(new URL(relative, import.meta.url))).css;
const theme = "../src/homepage/theme/builtins/simple-test/";

function mix(foreground, background, weight) {
    return foreground.map((channel, index) => channel * weight + background[index] * (1 - weight));
}

function luminance(color) {
    const [red, green, blue] = color.map((channel) => channel / 255).map((channel) =>
        channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    );
    return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

function contrast(foreground, background) {
    const [dark, light] = [luminance(foreground), luminance(background)].sort((first, second) => first - second);
    return (light + 0.05) / (dark + 0.05);
}

test("Simple desktop tokens retain readable text, controls and focus in both appearances", () => {
    const css = source(theme + "simple-test.scss");
    const percent = (name) => Number(css.match(new RegExp(`--hp-${name}: color-mix\\(in srgb, var\\(--hp-text\\) (\\d+)%`))[1]) / 100;
    assert.match(css, /builtin\.simple-test"\]\[data-hp-widget-appearance-policy="theme-controlled"\]/);
    assert.match(css, /--hp-focus: var\(--hp-accent\)/);
    for (const [ink, surface] of [[[34, 34, 34], [255, 255, 255]], [[218, 218, 218], [32, 32, 32]]]) {
        const canvas = mix(surface, [154, 139, 117], 0.96);
        const primary = mix(ink, [53, 117, 240], percent("accent"));
        for (const background of [surface, canvas]) {
            assert.ok(contrast(mix(ink, surface, percent("text-muted")), background) >= 4.5);
            assert.ok(contrast(mix(ink, surface, percent("text-subtle")), background) >= 4.5);
            assert.ok(contrast(primary, background) >= 4.5);
            assert.ok(contrast(mix(ink, surface, percent("control-border")), background) >= 3);
        }
    }
});

test("Simple collection rows wrap document names and keep date and path metadata on narrow cards", () => {
    const css = styles(theme + "widgets/index.scss");
    assert.match(css, /simple\.workspace\.condition-docs[^{}]*\.doc-title\s*\{[^{}]*white-space: normal[^{}]*overflow-wrap: anywhere/s);
    assert.match(css, /simple\.workspace\.condition-docs[^{}]*\[data-widget-part=body\]\s*\{[^{}]*round\(down, 100%, var\(--hp-simple-document-row\)\)/s);
    assert.match(css, /simple\.workspace\.taskman-plus[^{}]*\.hpath[^{}]*\{[^{}]*white-space: normal/s);
    assert.doesNotMatch(css, /\[data-widget-part=meta\]\s*\{[^{}]*display:\s*none/);
    assert.match(css, /builtin\.simple-test[^{}]*data-widget-placement=homepage[^{}]*:focus-visible[^{}]*\{[^{}]*outline: 2px solid var\(--hp-focus\)/s);
});

test("Shared desktop widget presentation is limited to the supported homepage themes", () => {
    const css = styles("../src/homepage/theme/builtins/classic/widgets/index.scss");
    const block = css.match(/([^{}]+)\{[^{}]*--hp-viz-ink:/)[1];
    assert.match(block, /\[data-hp-compact-widgets\]/);
    assert.match(block, /data-widget-placement=homepage/);
    const runtime = source("../src/homepage/theme/widgetPresentation/runtime.ts");
    assert.match(runtime, /function isCompactDesktopWidgetTheme[^{}]+\{\s*return themeId === CLASSIC_HOMEPAGE_THEME_ID \|\| themeId === "builtin\.simple-test" \|\| themeId === "builtin\.paper" \|\| themeId === "builtin\.card" \|\| themeId === "builtin\.hand-drawn" \|\| themeId === "builtin\.technology";\s*\}/);
    const homepage = source("../src/homepage/homepage.svelte");
    assert.match(homepage, /data-hp-compact-widgets=\{isCompactDesktopWidgetTheme\(themeResolution.effectiveThemeId\) \? "" : undefined\}/);
});
