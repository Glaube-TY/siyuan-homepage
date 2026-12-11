const FORMAT_NAMES: Readonly<Record<string, string>> = {
    "header:1": "一级标题",
    "header:2": "二级标题",
    "header:3": "三级标题",
    bold: "加粗",
    italic: "斜体",
    underline: "下划线",
    strike: "删除线",
    "list:ordered": "有序列表",
    "list:bullet": "无序列表",
    "script:sub": "下标",
    "script:super": "上标",
    color: "文字颜色",
    background: "文字高亮",
    blockquote: "引用",
    "code-block": "代码块",
    link: "插入链接",
    image: "插入图片",
    clean: "清除格式",
};

export function stikynotToolbarLabel(format: string, value?: string): string | undefined {
    return FORMAT_NAMES[value ? `${format}:${value}` : format];
}

export function trackStikynotPalette(toolbar: HTMLElement): (() => void) | undefined {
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
                swatch.setAttribute("aria-label", swatch.dataset.value ?? "默认颜色");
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
