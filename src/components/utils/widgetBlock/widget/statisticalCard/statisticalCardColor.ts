export function isDefaultStatisticalColor(color: unknown): boolean {
    if (typeof color !== "string") return true;
    const value = color.trim().toLowerCase();
    return value === "" || value === "#000" || value === "#000000" ||
        /^rgb\(\s*(?:0\s*,\s*0\s*,\s*0|0\s+0\s+0)\s*\)$/.test(value);
}

export function desktopStatisticalColor(color: string, custom: boolean): string {
    return custom || !isDefaultStatisticalColor(color)
        ? color
        : "var(--b3-theme-on-background, CanvasText)";
}
