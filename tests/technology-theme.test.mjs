import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";

const theme = new URL("../src/homepage/theme/builtins/technology/", import.meta.url);
const themeStyles = (name) => compile(fileURLToPath(new URL(name, theme))).css;

function rgb(hex) {
    return hex.match(/../g).map((channel) => parseInt(channel, 16));
}

function mix(foreground, background, opacity) {
    return foreground.map((channel, index) => channel * opacity + background[index] * (1 - opacity));
}

function luminance(color) {
    const [red, green, blue] = color.map((component) => {
        const channel = component / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

function contrast(foreground, background) {
    const [light, dark] = [luminance(foreground), luminance(background)].sort((first, second) => second - first);
    return (light + 0.05) / (dark + 0.05);
}

function palette(css, token) {
    return [...css.matchAll(new RegExp(`--hp-tech-${token}: #([0-9a-f]{6});`, "g"))].map((match) => rgb(match[1]));
}

test("Technology and its settings preview share both high-contrast palettes", () => {
    const css = themeStyles("technology.scss");
    const preview = themeStyles("../../../homepageSetting/homepageSettingStyle/_appearance.scss");
    const canvas = palette(css, "bg");
    const panel = palette(css, "panel");
    const body = palette(css, "text");
    const muted = palette(css, "muted");
    const accent = palette(css, "cyan");
    const danger = palette(css, "danger");

    assert.equal(canvas.length, 2);
    assert.ok(luminance(canvas[0]) > 0.8);
    assert.ok(luminance(canvas[1]) < 0.025);
    for (const token of ["bg", "panel", "cyan"]) {
        assert.deepEqual(palette(preview, token), palette(css, token));
    }
    assert.match(css, /--hp-tech-veil: color-mix\(in srgb, var\(--hp-tech-panel\) 94%, transparent\)/);
    assert.match(css, /--hp-focus: var\(--hp-tech-cyan\)/);
    assert.match(css, /\.hp-section--active::after\s*\{[^{}]*height: 2px/);
    assert.match(css, /\.hp-tech-banner::after\s*\{[^{}]*radial-gradient/);
    assert.doesNotMatch(css, /\.hp-tech-shell::before|\.hp-tech-banner-panel::after|repeating-linear-gradient|--b3-theme-background:/);

    for (const [mode, surface] of panel.entries()) {
        const [worstPhoto, worstCustomInk] = mode === 0 ? [rgb("000000"), rgb("ffffff")] : [rgb("ffffff"), rgb("000000")];
        const veil = mix(surface, worstPhoto, 0.94);
        for (const background of [canvas[mode], surface, mix(body[mode], surface, 0.05), veil]) {
            for (const ink of [body[mode], muted[mode], accent[mode], danger[mode]]) {
                assert.ok(contrast(ink, background) >= 4.5);
            }
        }
        assert.ok(contrast(mix(muted[mode], worstCustomInk, 0.96), veil) >= 4.5);
        assert.ok(contrast(mix(body[mode], worstCustomInk, 0.92), veil) >= 4.5);
        assert.ok(contrast(mix(body[mode], surface, 0.6), veil) >= 3);
    }
});

test("Technology uses one desktop widget shell and keeps image and dial shapes intrinsic", () => {
    const css = themeStyles("widgets/index.scss");
    const manifest = readFileSync(new URL("widgets/manifest.ts", theme), "utf8");
    const ramps = [...css.matchAll(/--hp-heatmap-default-ramp: ((?:#[0-9a-f]{6}\s*)+);/g)];

    assert.doesNotMatch(manifest, /variants:/);
    assert.match(manifest, /widgetTypes: Object\.freeze\(\["PicCaro"\]\)/);
    assert.match(manifest, /presentationVariants: Object\.freeze\(\["timedate\.dial"\]\)/);
    assert.match(manifest, /border: "1px solid var\(--hp-tech-line\)"/);
    assert.match(manifest, /boxShadow: "none"/);
    assert.doesNotMatch(css, /shell-variant=|mask:|gradient\(/);
    assert.match(css, /font-variant-numeric: tabular-nums/);
    assert.match(css, /\.stats-grid\s*\{[^{}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
    assert.match(css, /\.clock-face\s*\{[^{}]*fill: var\(--hp-tech-panel\)/);
    assert.equal(ramps.length, 2);
    for (const [, ramp] of ramps) {
        assert.equal(new Set(ramp.trim().split(/\s+/)).size, 5);
    }
});
