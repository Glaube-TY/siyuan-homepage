import type { I18n, StaticMessageKey } from "@/i18n/createI18n";
const FORMAT_NAMES: Readonly<Partial<Record<string, StaticMessageKey>>> = {
    "header:1": "widget.tasks.heading1",
    "header:2": "widget.tasks.heading2",
    "header:3": "widget.tasks.heading3",
    bold: "widget.tasks.bold",
    italic: "widget.tasks.italic",
    underline: "widget.tasks.underline",
    strike: "widget.tasks.strikethrough",
    "list:ordered": "widget.tasks.numberedList",
    "list:bullet": "widget.tasks.bulletedList",
    "script:sub": "widget.tasks.subscript",
    "script:super": "widget.tasks.superscript",
    color: "widget.tasks.textColor",
    background: "widget.tasks.highlight",
    blockquote: "widget.tasks.blockQuote",
    "code-block": "widget.tasks.codeBlock",
    link: "widget.tasks.insertLink",
    image: "widget.tasks.insertImage",
    clean: "widget.tasks.clearFormatting",
};

export function stikynotToolbarLabel(t: I18n["t"], format: string, value?: string): string | undefined {
    const key = FORMAT_NAMES[value ? format + ":" + value : format];
    return key && t(key);
}

export function trackStikynotPalette(toolbar: HTMLElement, t: I18n["t"]): (() => void) | undefined {
    if (typeof toolbar.showPopover !== "function" || !toolbar.closest('.widget-block[data-widget-placement="homepage"]')) return;

    let palette: HTMLElement | undefined;
    const positionPalette = () => {
        if (!palette) return;
        const anchor = toolbar.getBoundingClientRect();
        const above = anchor.top - palette.offsetHeight - 4;
        const trigger = palette.previousElementSibling?.getBoundingClientRect() ?? anchor;
        const left = Math.max(8, Math.min(trigger.left, innerWidth - palette.offsetWidth - 8));
        const top = above >= 8 ? above : Math.max(8, Math.min(anchor.bottom + 4, innerHeight - palette.offsetHeight - 8));
        palette.style.setProperty("--hp-stikynot-picker-left", `${left}px`);
        palette.style.setProperty("--hp-stikynot-picker-top", `${top}px`);
    };
    const closePalette = () => {
        if (!palette) return;
        palette.hidePopover();
        palette.removeAttribute("popover");
        palette = undefined;
        window.removeEventListener("scroll", positionPalette, true);
        window.removeEventListener("resize", positionPalette);
    };
    const observer = new MutationObserver((changes) => {
        for (const { target } of changes) {
            if (!(target instanceof HTMLElement) || !target.matches(".ql-color-picker > .ql-picker-label")) continue;
            const options = target.nextElementSibling;
            if (!(options instanceof HTMLElement) || !options.matches(".ql-picker-options")) continue;
            if (target.getAttribute("aria-expanded") !== "true") {
                if (palette === options) closePalette();
                continue;
            }
            if (palette === options || !toolbar.closest(".homepage-container[data-hp-compact-widgets]")) continue;
            closePalette();
            palette = options;
            palette.querySelectorAll<HTMLElement>(".ql-picker-item").forEach((swatch) => {
                swatch.setAttribute("aria-label", swatch.dataset.value ?? t("widget.tasks.defaultColor"));
            });
            palette.setAttribute("popover", "manual");
            palette.showPopover();
            positionPalette();
            window.addEventListener("scroll", positionPalette, { capture: true, passive: true });
            window.addEventListener("resize", positionPalette);
        }
    });
    observer.observe(toolbar, { subtree: true, attributes: true, attributeFilter: ["aria-expanded"] });
    return () => {
        observer.disconnect();
        closePalette();
    };
}
