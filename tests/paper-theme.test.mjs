import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";

const theme = new URL("../src/homepage/theme/builtins/paper/", import.meta.url);
const shell = readFileSync(new URL("paper.scss", theme), "utf8");

function paperColor(tokens, name) {
    const [, hex] = tokens.match(new RegExp(`--hp-paper-${name}: #([0-9a-f]{6});`));
    return hex.match(/../g).map(channel => Number.parseInt(channel, 16));
}

function mix(ink, surface, weight) {
    return ink.map((channel, index) => channel * weight + surface[index] * (1 - weight));
}

function luminance(rgb) {
    const channels = rgb.map(channel => channel / 255)
        .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(ink, surface) {
    const [dark, light] = [luminance(ink), luminance(surface)].sort((first, second) => first - second);
    return (light + 0.05) / (dark + 0.05);
}

test("Paper text and focus retain contrast on sheets, frames and photo overlays in both modes", () => {
    const match = shell.match(/:root\[data-theme-mode="dark"\] & \{([^}]+)\}/);
    const darkTokens = match[1];
    const lightTokens = shell.replace(match[0], "");
    const percent = (name) => Number(shell.match(new RegExp(`--hp-paper-${name}: color-mix\\(in srgb, var\\(--hp-paper-[\\w-]+\\) (\\d+)%`))[1]) / 100;

    for (const tokens of [lightTokens, darkTokens]) {
        const paper = (name) => paperColor(tokens, name);
        for (const surface of ["desk", "sheet", "card", "card-deep", "frame"]) {
            for (const foreground of ["ink", "ink-muted", "ink-faint"]) {
                assert.ok(contrast(paper(foreground), paper(surface)) >= 4.5);
            }
            assert.ok(contrast(paper("accent"), paper(surface)) >= 3);
        }
        const edge = mix(paper("ink"), paper("card"), percent("control-edge"));
        for (const image of [[0, 0, 0], [255, 255, 255]]) {
            const veil = mix(paper("sheet"), image, percent("veil"));
            const capsule = mix(paper("card"), image, percent("capsule"));
            assert.ok(contrast(paper("ink-muted"), veil) >= 4.5);
            assert.ok(contrast(paper("ink"), capsule) >= 4.5);
            assert.ok(contrast(paper("accent"), capsule) >= 3);
            assert.ok(contrast(edge, capsule) >= 3);
        }
    }
    assert.ok(contrast(paperColor(darkTokens, "frame"), paperColor(darkTokens, "card")) < 1.5);
});

test("Paper masks its decorative face and retains narrow-column text metadata", () => {
    const css = compile(fileURLToPath(new URL("widgets/index.scss", theme))).css;
    assert.match(css, /builtin\.paper[^{}]*data-hp-widget-shell="paper\.sheet"[^{}]*::before\s*\{[^{}]*mask: var\(--hp-paper-widget-mask\)/s);
    assert.match(css, /paper\.workspace\.condition-docs[^{}]*\[data-widget-part=body\]\s*\{[^{}]*round\(down, 100%, var\(--hp-paper-document-row\)\)/s);
    assert.match(css, /paper\.workspace\.taskman-plus[^{}]*\.classic-task-metadata\s*\{[^{}]*display: grid/s);
    assert.doesNotMatch(css, /\[data-widget-part=meta\]\s*\{[^{}]*display:\s*none/);
});
