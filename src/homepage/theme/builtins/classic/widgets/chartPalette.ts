export const CLASSIC_CHART_NUMERIC_FONT = 'Consolas, "Microsoft YaHei", monospace';

export function mixChartColor(surface: readonly number[], ink: readonly number[], amount: number): string {
    const channels = [0, 1, 2].map((channel) => Math.round(surface[channel] * (1 - amount) + ink[channel] * amount));
    return "rgb(" + channels.join(", ") + ")";
}

export function classicChartPalette(surface: readonly number[], ink: readonly number[]) {
    return {
        muted: mixChartColor(surface, ink, 0.78),
        grid: mixChartColor(surface, ink, 0.12),
        empty: mixChartColor(surface, ink, 0.09),
        tooltipBorder: mixChartColor(surface, ink, 0.26),
    };
}
