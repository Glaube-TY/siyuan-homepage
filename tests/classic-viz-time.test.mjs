import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";
import { createDefaultVisualChartConfig } from "../src/features/visual-chart/visual-chart-config.ts";
import { buildVisualChartOption } from "../src/features/visual-chart/visual-chart-option.ts";
import { CLASSIC_CHART_NUMERIC_FONT, classicChartPalette } from "../src/homepage/theme/builtins/classic/widgets/chartPalette.ts";

function luminance(color) {
    const channels = color.map((channel) => channel / 255);
    const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrast(color, surface) {
    const lightness = [luminance(color.match(/\d+/g).map(Number)), luminance(surface)].sort((first, second) => first - second);
    return (lightness[1] + 0.05) / (lightness[0] + 0.05);
}

test("Classic charts separate readable secondary text from subtle guides in both appearances", () => {
    for (const [surface, ink] of [[[249, 249, 249], [34, 34, 34]], [[39, 39, 39], [218, 218, 218]]]) {
        const palette = classicChartPalette(surface, ink);
        assert.ok(contrast(palette.muted, surface) >= 4.5);
        assert.ok(contrast(palette.grid, surface) < 2);
        assert.ok(contrast(palette.empty, surface) < contrast(palette.grid, surface));
    }
});

test("Classic chart options keep aligned numerals and confine the tooltip without changing other themes", () => {
    const config = createDefaultVisualChartConfig();
    const sample = { columns: ["category", "value"], rows: [{ category: "一月", value: 111 }, { category: "二月", value: 888 }] };
    const hostTheme = { text: "#222222", muted: "#666666", border: "#dddddd", surface: "#f9f9f9" };
    const classic = { ...hostTheme, ...classicChartPalette([249, 249, 249], [34, 34, 34]), numericFont: CLASSIC_CHART_NUMERIC_FONT };
    const ordinaryOptions = buildVisualChartOption(sample, config, hostTheme);
    const classicOptions = buildVisualChartOption(sample, config, classic);
    assert.equal(classicOptions.yAxis.axisLabel.fontFamily, CLASSIC_CHART_NUMERIC_FONT);
    assert.equal(classicOptions.yAxis.splitLine.lineStyle.color, classic.grid);
    assert.equal(classicOptions.tooltip.confine, true);
    assert.equal(classicOptions.tooltip.backgroundColor, hostTheme.surface);
    assert.equal(classicOptions.tooltip.textStyle.color, hostTheme.text);
    assert.match(classicOptions.tooltip.extraCssText, /tabular-nums/);
    assert.equal(ordinaryOptions.yAxis.axisLabel.fontFamily, undefined);
    assert.equal(ordinaryOptions.yAxis.splitLine.lineStyle.color, hostTheme.border);
    assert.equal(ordinaryOptions.tooltip.backgroundColor, undefined);

    const progress = buildVisualChartOption(sample, { ...config, chartType: "progress" }, classic);
    assert.equal(progress.tooltip.valueFormatter(32), "32%");
    assert.equal(progress.tooltip.backgroundColor, hostTheme.surface);
});

test("all ten widgets opt in to tabular numerals through the Classic desktop selector", () => {
    const stylesheet = fileURLToPath(new URL("../src/homepage/theme/builtins/classic/widgets/index.scss", import.meta.url));
    const css = compile(stylesheet).css;
    const numericRule = [...css.matchAll(/([^{}]+)\{([^{}]*--hp-viz-ink:[^{}]*font-variant-numeric: tabular-nums;[^{}]*)\}/g)];
    assert.equal(numericRule.length, 1);
    const [, selector] = numericRule[0];
    assert.match(numericRule[0][2], /font-kerning: none;/);
    assert.match(selector, /data-hp-theme="builtin\.classic"/);
    assert.match(selector, /data-widget-placement=homepage/);
    assert.deepEqual([...selector.matchAll(/data-widget-type=(\w+)/g)].map((entry) => entry[1]), [
        "heatmap", "sql", "visualChart", "globalCalendar", "statisticalCard", "timedate", "focus", "habitTracker", "countdown", "countdownTimer",
    ]);
    assert.match(css, /data-widget-type=countdownTimer[^{}]+\.progress-ring \.control-button:focus-visible\s*\{[^}]*outline-offset: 3px;/);
});
