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

export function applyMobileCardBackground(block: HTMLElement, color: string): void {
    block.style.backgroundColor = color;
    delete block.dataset.mobileBgMode;
    if (isLegacyMobileCardBackground(color)) {
        block.style.setProperty(customBackgroundProperty, "1");
    } else {
        block.style.removeProperty(customBackgroundProperty);
    }
}

export function applyMobileCardBorder(block: HTMLElement, color: string, width: number): void {
    block.style.borderStyle = width > 0 ? "solid" : "none";
    block.style.borderColor = color;
    block.style.borderWidth = width + "px";
}
