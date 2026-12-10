import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";

const theme = new URL("../src/homepage/theme/builtins/card/", import.meta.url);
const source = (name) => readFileSync(new URL(name, theme), "utf8");
const styles = (name) => compile(fileURLToPath(new URL(name, theme))).css;

function mix(ink, surface, weight) {
    return ink.map((channel, index) => channel * weight + surface[index] * (1 - weight));
}

function luminance(rgb) {
    const [red, green, blue] = rgb.map((channel) => channel / 255).map((channel) =>
        channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    );
    return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

function contrast(ink, surface) {
    const [low, high] = [luminance(ink), luminance(surface)].sort((first, second) => first - second);
    return (high + 0.05) / (low + 0.05);
}

test("Card desktop navigation and banner retain readable ink and focus in both appearances", () => {
    const css = source("card.scss");
    const palette = (name) => [...css.matchAll(new RegExp(`--hp-card-${name}: #([0-9a-f]{6});`, "g"))]
        .map((match) => match[1].match(/../g).map((hex) => parseInt(hex, 16)));
    const weight = (name) => Number(css.match(new RegExp(`--hp-card-${name}: color-mix\\(in srgb, var\\(--hp-card-[\\w-]+\\) (\\d+)%`))[1]) / 100;
    const canvas = palette("canvas");
    const muted = palette("text-muted");
    const accent = palette("accent");
    const ink = palette("text");
    assert.match(css, /--hp-focus: var\(--hp-card-accent\)/);
    assert.match(css, /\.hp-card-banner::after\s*\{[^{}]*radial-gradient/);
    assert.match(css, /\.hp-section--active:hover\s*\{[^{}]*border-color: var\(--hp-card-control-edge\)/);
    for (const [mode, surface] of palette("surface").entries()) {
        const worstPhoto = mode === 0 ? [0, 0, 0] : [255, 255, 255];
        const veil = mix(surface, worstPhoto, weight("veil"));
        const capsule = mix(surface, worstPhoto, weight("capsule"));
        const active = mix(accent[mode], surface, weight("accent-soft"));
        const edge = mix(ink[mode], surface, weight("control-edge"));
        assert.ok(contrast(muted[mode], canvas[mode]) >= 4.5);
        assert.ok(contrast(accent[mode], active) >= 4.5);
        assert.ok(contrast(mix(muted[mode], [255, 255, 255], 0.96), veil) >= 4.5);
        assert.ok(contrast(mix(ink[mode], [255, 255, 255], 0.9), capsule) >= 4.5);
        for (const backdrop of [canvas[mode], active, capsule]) {
            assert.ok(contrast(edge, backdrop) >= 3);
            assert.ok(contrast(accent[mode], backdrop) >= 3);
        }
    }
});

test("Card desktop applies a single shared shell and retains the two intrinsic shapes", () => {
    const manifest = source("widgets/manifest.ts");
    const css = styles("widgets/index.scss");
    assert.match(manifest, /shell:[\s\S]*background: "var\(--hp-card-surface\)"[\s\S]*borderRadius: "var\(--hp-radius-card\)"/);
    assert.match(manifest, /exclude:[\s\S]*"card\.workspace\.native\.pic-caro"[\s\S]*"timedate\.dial"/);
    assert.doesNotMatch(css, /data-hp-widget-shell-variant|box-shadow:.*inset/);
    assert.match(css, /builtin\.card[^{}]*data-widget-placement=homepage[^{}]*shell-state=excluded[^{}]*\{[^{}]*border: 0 !important[^{}]*box-shadow: none !important/);
    assert.match(css, /card\.workspace\.condition-docs[^{}]*\[data-widget-part=body\]\s*\{[^{}]*round\(down, 100%, var\(--hp-card-document-row\)\)/s);
    assert.doesNotMatch(css, /\[data-widget-part=meta\]\s*\{[^{}]*display:\s*none/);
});
