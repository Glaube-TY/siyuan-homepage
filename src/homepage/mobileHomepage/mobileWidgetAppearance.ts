const customBackgroundProperty = "--hp-mobile-custom-card-background";

export function isLegacyMobileCardBackground(color: string): boolean {
    return /^rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*0\.72\s*\)$/i.test(color.trim());
}

export function markLegacyMobileCardBackground(block: HTMLElement): void {
    if (isLegacyMobileCardBackground(block.style.backgroundColor) &&
        !block.style.getPropertyValue(customBackgroundProperty)) {
        block.dataset.mobileBgMode = "legacy-default";
    }
}

export type MobileCardBackgroundMode = "theme" | "custom";

export function readMobileCardBackgroundMode(block: HTMLElement): MobileCardBackgroundMode {
    return block.style.getPropertyValue(customBackgroundProperty) ||
        (block.style.backgroundColor && block.dataset.mobileBgMode !== "legacy-default")
        ? "custom" : "theme";
}

export function applyMobileCardBackground(block: HTMLElement, color: string | null): () => void {
    const { style, dataset } = block;
    const originalMode = dataset.mobileBgMode;
    const originalColor = style.backgroundColor;
    const originalPriority = style.getPropertyPriority("background-color");
    const originalMarker = style.getPropertyValue(customBackgroundProperty);

    style.backgroundColor = color ?? "";
    delete dataset.mobileBgMode;
    if (color !== null && isLegacyMobileCardBackground(color)) {
        style.setProperty(customBackgroundProperty, "1");
    } else {
        style.removeProperty(customBackgroundProperty);
    }

    return () => {
        style.setProperty("background-color", originalColor, originalPriority);
        if (originalMarker) style.setProperty(customBackgroundProperty, originalMarker);
        else style.removeProperty(customBackgroundProperty);
        if (originalMode) dataset.mobileBgMode = originalMode;
        else delete dataset.mobileBgMode;
    };
}

export function readMobileCardSize(style: Pick<CSSStyleDeclaration, "gridColumn" | "gridRow">): number {
    const span = (axis: string) => Number(axis.match(/\bspan\s+(\d+)\b/)?.[1]) || 1;
    const rows = span(style.gridRow);
    const columns = span(style.gridColumn);
    if (columns > 2 || rows > 4 || (columns === 1 && rows > 2)) return 11;
    return rows * 10 + columns;
}

export function applyMobileCardBorder(block: HTMLElement, color: string, width: number): void {
    block.style.borderStyle = width > 0 ? "solid" : "none";
    block.style.borderColor = color;
    block.style.borderWidth = width + "px";
}
