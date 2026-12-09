export const MOBILE_WIDGET_PRELOAD_MARGIN = 96;

export function isMobileWidgetNearViewport(
    widget: { top: number; bottom: number; height: number },
    viewport: { top: number; bottom: number },
): boolean {
    return widget.height > 0
        && widget.top < viewport.bottom + MOBILE_WIDGET_PRELOAD_MARGIN
        && widget.bottom > viewport.top - MOBILE_WIDGET_PRELOAD_MARGIN;
}

export function isMobileWidgetSectionVisible(widgetSection: string, activeSection: string, allSection: string): boolean {
    return activeSection === allSection || widgetSection === activeSection;
}
