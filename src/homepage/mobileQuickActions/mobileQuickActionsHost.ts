const modalSelector = "#model, .b3-menu--fullscreen, .b3-dialog, .b3-dialog__scrim--progress, .side-mask, .siyuan-homepage-mobile-overlay-layer";
const noticeSelector = "#message, .b3-snackbar";
const observedSelector = `${modalSelector}, ${noticeSelector}`;

const layoutRect = (element: HTMLElement): DOMRect | null => {
    const style = getComputedStyle(element);
    if (element.closest("[hidden], [aria-hidden=true]") || style.visibility !== "visible" || Number(style.opacity) === 0) return null;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 ? rect : null;
};

function intersectsViewport(rect: DOMRect): boolean {
    return rect.left < window.innerWidth && rect.right > 0 && rect.top < window.innerHeight && rect.bottom > 0;
}

export function observeMobileQuickActionsHost(update: (modalOpen: boolean, notices: DOMRect[]) => void) {
    let pendingFrame = 0;
    const refresh = () => {
        pendingFrame = 0;
        const modalOpen = Array.from(document.querySelectorAll<HTMLElement>(modalSelector)).some((element) => {
            const rect = layoutRect(element);
            return rect !== null && (intersectsViewport(rect) ||
                (element.matches("#model, #menu") && element.style.transform === "translateX(0px)"));
        });
        const notices = Array.from(document.querySelectorAll<HTMLElement>(noticeSelector))
            .map(layoutRect)
            .filter((rect): rect is DOMRect => rect !== null && intersectsViewport(rect));
        update(modalOpen, notices);
    };
    const scheduleRefresh = () => {
        if (!pendingFrame) pendingFrame = requestAnimationFrame(refresh);
    };
    const isRelevant = (node: Node) => node instanceof Element &&
        (node.matches(observedSelector) || node.querySelector(observedSelector) !== null);
    const observer = new MutationObserver((mutations) => {
        if (mutations.some((mutation) => {
            const target = mutation.target;
            if (target instanceof Element && target.closest(observedSelector)) return true;
            return mutation.type === "childList" &&
                (Array.from(mutation.addedNodes).some(isRelevant) || Array.from(mutation.removedNodes).some(isRelevant));
        })) scheduleRefresh();
    });
    const onTransition = (event: TransitionEvent) => {
        if (event.target instanceof Element && event.target.closest(observedSelector)) scheduleRefresh();
    };
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden", "aria-hidden"] });
    document.addEventListener("transitionend", onTransition, true);
    document.addEventListener("transitioncancel", onTransition, true);
    window.addEventListener("resize", scheduleRefresh);
    window.visualViewport?.addEventListener("resize", scheduleRefresh);
    scheduleRefresh();
    return () => {
        observer.disconnect();
        document.removeEventListener("transitionend", onTransition, true);
        document.removeEventListener("transitioncancel", onTransition, true);
        window.removeEventListener("resize", scheduleRefresh);
        window.visualViewport?.removeEventListener("resize", scheduleRefresh);
        if (pendingFrame) cancelAnimationFrame(pendingFrame);
    };
}
