import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";

const theme = new URL("../src/homepage/theme/builtins/hand-drawn/", import.meta.url);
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

test("Hand-drawn desktop keeps paper ink, action edges and keyboard focus readable", () => {
    const css = styles("hand-drawn.scss");
    const palette = (name) => [...css.matchAll(new RegExp(`--hp-sketch-${name}: #([0-9a-f]{6});`, "g"))]
        .map((match) => match[1].match(/../g).map((hex) => parseInt(hex, 16)));
    const weight = (name) => Number(css.match(new RegExp(`--hp-sketch-${name}: color-mix\\(in srgb, var\\(--hp-sketch-[\\w-]+\\) (\\d+)%`))[1]) / 100;
    const canvas = palette("canvas");
    const pencil = palette("pencil");
    const accent = palette("accent");
    const ink = palette("ink");
    assert.match(css, /--hp-focus: var\(--hp-sketch-accent\)/);
    assert.match(css, /\.hp-section--active::before\s*\{[^{}]*rotate\(-1.6deg\)/);
    assert.match(css, /\.hp-section--active::after\s*\{[^{}]*rotate\(0.7deg\)/);
    assert.doesNotMatch(css, /\.hp-sketch-shell::(?:before|after)|clip-path:|sketch-page-frame/);
    for (const [mode, card] of palette("card").entries()) {
        const worstPhoto = mode === 0 ? [0, 0, 0] : [255, 255, 255];
        const capsule = mix(card, worstPhoto, weight("capsule"));
        const edge = mix(ink[mode], card, weight("control-edge"));
        assert.ok(contrast(edge, capsule) >= 3);
        for (const backdrop of [canvas[mode], card, capsule]) {
            assert.ok(contrast(pencil[mode], backdrop) >= 4.5);
            assert.ok(contrast(accent[mode], backdrop) >= 4.5);
        }
    }
});

test("Hand-drawn desktop keeps four organic frames and respects intrinsic widget shapes", () => {
    const manifest = source("widgets/manifest.ts");
    const css = styles("widgets/index.scss");
    assert.equal([...manifest.matchAll(/scope: "(?:full|chrome|native)"/g)].length, 19);
    assert.match(manifest, /variants: 4/);
    assert.match(manifest, /exclude:[\s\S]*"hand-drawn\.workspace\.native\.pic-caro"[\s\S]*"timedate\.dial"/);
    assert.match(css, /shell-state=applied[^{}]*::after\s*\{[^{}]*mask: var\(--hp-sketch-widget-frame\)/);
    assert.match(css, /shell-variant="4"[^{}]*\{[^{}]*--hp-sketch-widget-frame: var\(--hp-sketch-frame-d\)/);
    assert.match(css, /workspace\.condition-docs[^{}]*\[data-widget-part=body\]\s*\{[^{}]*round\(down, 100%, var\(--hp-sketch-document-row\)\)/s);
    assert.match(css, /\.stats-grid\s*\{[^{}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
    assert.doesNotMatch(css, /border(?:-block-end|-bottom)?:[^;]+dashed|\[data-widget-part=meta\]\s*\{[^{}]*display:\s*none/);
});

test("The hand-drawn banner uses a wide frame with fixed stroke widths", () => {
    const css = styles("hand-drawn.scss");
    const frame = source("sketch-banner-frame.svg");
    const bounds = frame.match(/viewBox="0 0 (\d+) (\d+)"/);
    assert.ok(bounds);
    assert.ok(Number(bounds[1]) / Number(bounds[2]) >= 5);
    assert.equal([...frame.matchAll(/<path\b/g)].length, 2);
    assert.equal([...frame.matchAll(/<path\b[^>]*vector-effect="non-scaling-stroke"/g)].length, 2);

    const overlay = css.match(/\.hp-top-banner::after\s*\{([^{}]+)\}/)?.[1] ?? "";
    assert.match(overlay, /inset: 0;/);
    assert.match(overlay, /z-index: 5;/);
    assert.match(overlay, /mask: url\("\.\/sketch-banner-frame\.svg"\)/);
    assert.match(overlay, /pointer-events: none;/);
});
