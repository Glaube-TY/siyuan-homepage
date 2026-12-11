import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";

const themes = new URL("../src/homepage/theme/", import.meta.url);

test("Desktop widgets and group tabs share fixed gutters and reveal translucent thumbs on interaction", () => {
    const styles = compile(fileURLToPath(new URL("style/theme-host.scss", themes))).css;
    const scrollTarget = /\.homepage-container\[data-hp-theme\] :is\([^{}]*\.widget-block\[data-widget-type\]\[data-widget-placement=homepage\] \*[^{}]*\.hp-sections\)/;
    assert.match(styles, new RegExp(scrollTarget.source + "::-webkit-scrollbar\\s*\\{[^{}]*width: 6px;[^{}]*height: 6px;[^{}]*background: transparent;"));
    assert.match(styles, new RegExp(scrollTarget.source + "::-webkit-scrollbar-thumb\\s*\\{[^{}]*border-radius: 999px;[^{}]*background: var\\(--hp-scrollbar-thumb-color\\);"));
    assert.match(styles, new RegExp(scrollTarget.source + "::-webkit-scrollbar-button\\s*\\{[^{}]*display: none;"));
    assert.match(styles, /\[data-widget-placement=homepage\], \.hp-sections\)\s*\{\s*--hp-scrollbar-thumb-color: transparent;/);
    assert.match(styles, /:is\(:hover, :focus-within\)\s*\{\s*--hp-scrollbar-thumb-color: color-mix/);
    assert.match(styles, /::-webkit-scrollbar-thumb:hover\s*\{[^{}]*var\(--hp-scrollbar-ink\) 58%/);
    assert.match(styles, /prefers-reduced-motion: no-preference[^]*transition: --hp-scrollbar-thumb-color/);
    assert.match(styles, /@supports not selector\(::-webkit-scrollbar\)[^]*scrollbar-color: var\(--hp-scrollbar-thumb-color\) transparent/);
});

test("Built-in themes and shared widget presentation do not override scrollbars", () => {
    for (const directory of ["builtins/", "widgetPresentation/"]) {
        const files = readdirSync(new URL(directory, themes), { recursive: true, withFileTypes: true });
        for (const file of files) {
            if (!file.isFile() || !file.name.endsWith(".scss")) continue;
            const css = readFileSync(path.join(file.parentPath, file.name), "utf8");
            assert.doesNotMatch(css, /scrollbar-(?:width|color)\s*:/, file.name);
        }
    }
});
