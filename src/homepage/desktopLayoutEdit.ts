import Sortable from "sortablejs";
import type { IMenu } from "siyuan";
import { renderSiyuanIcon } from "@/components/tools/siyuanIcon";
import { getWidgetDefinition } from "@/components/utils/widgetBlock/widgetDefinitionRegistry";

const widgetSelector = '.widget-block[data-widget-placement="homepage"]:not(.hp-layout-drag-image)';
const menuEntries = new WeakMap<HTMLElement, () => IMenu | undefined>();

export function registerHomepageLayoutEditMenu(container: HTMLElement, getItem: () => IMenu | undefined): () => void {
    menuEntries.set(container, getItem);
    return () => { menuEntries.delete(container); };
}

export function getHomepageLayoutEditMenuItem(target: Element): IMenu | undefined {
    const container = target.closest<HTMLElement>(".custom-content");
    return container ? menuEntries.get(container)?.() : undefined;
}

function getLayoutWidgets(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(`:scope > ${widgetSelector}`));
}

interface LayoutOverlay {
    element: HTMLElement;
    newlyInert: Set<HTMLElement>;
}

function createLayoutOverlay(): LayoutOverlay {
    const element = document.createElement("div");
    element.className = "hp-widget-edit-overlay";
    element.tabIndex = 0;
    element.setAttribute("role", "group");
    element.innerHTML = `<span class="hp-widget-edit-label">${renderSiyuanIcon("drag", 14)}<span></span></span>`;
    for (const type of ["click", "dblclick", "auxclick", "wheel"]) {
        element.addEventListener(type, (event) => event.stopPropagation());
    }
    return { element, newlyInert: new Set() };
}

function syncLayoutOverlay(widget: HTMLElement, overlay: LayoutOverlay): void {
    const title = getWidgetDefinition(widget.dataset.widgetType ?? "")?.semanticLabel
        ?? (widget.dataset.widgetDraft === "true" ? "新组件" : "组件");
    overlay.element.querySelector(".hp-widget-edit-label > span")!.textContent = title;
    overlay.element.setAttribute("aria-label", `${title}，用方向键调整顺序`);
    for (const child of overlay.newlyInert) {
        if (child.parentElement === widget) continue;
        child.inert = false;
        overlay.newlyInert.delete(child);
    }
    for (const child of widget.children) {
        if (!(child instanceof HTMLElement) || child === overlay.element || child.inert) continue;
        overlay.newlyInert.add(child);
        child.inert = true;
    }
    if (overlay.element.parentElement !== widget) widget.append(overlay.element);
}

function removeLayoutOverlay(overlay: LayoutOverlay): void {
    overlay.element.remove();
    for (const element of overlay.newlyInert) element.inert = false;
}

interface LayoutEditOptions {
    canReorder: () => boolean;
    onDragChange: (dragging: boolean) => void;
    onAppearanceChange: () => void;
    saveOrder: (previousOrder: readonly HTMLElement[]) => void;
}

export function restoreHomepageLayoutOrder(container: HTMLElement, previousOrder: readonly HTMLElement[]): void {
    for (const widget of [...previousOrder].reverse()) {
        if (widget.parentElement === container) container.prepend(widget);
    }
}

export function startHomepageLayoutEdit(container: HTMLElement, options: LayoutEditOptions): () => void {
    const overlays = new Map<HTMLElement, LayoutOverlay>();
    let previousOrder: HTMLElement[] | null = null;
    let closing = false;

    function refreshOverlays(): void {
        const widgets = new Set(getLayoutWidgets(container));
        for (const [widget, overlay] of overlays) {
            if (widgets.has(widget)) continue;
            removeLayoutOverlay(overlay);
            overlays.delete(widget);
        }
        for (const widget of widgets) {
            const overlay = overlays.get(widget) ?? createLayoutOverlay();
            overlays.set(widget, overlay);
            syncLayoutOverlay(widget, overlay);
        }
    }

    function canReorder(): boolean {
        return options.canReorder() && !container.querySelector(':scope > .widget-block[data-widget-draft="true"]');
    }

    function reorderWithKeyboard(event: KeyboardEvent): void {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const overlay = event.target;
        if (!(overlay instanceof HTMLElement) || !overlay.matches(".hp-widget-edit-overlay")) return;
        if (!canReorder()) return;
        const direction = ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1
            : ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : 0;
        if (!direction) return;
        const order = getLayoutWidgets(container);
        const widget = overlay.parentElement;
        if (!widget) return;
        const adjacent = order[order.indexOf(widget) + direction];
        event.preventDefault();
        event.stopPropagation();
        if (!adjacent) return;
        if (direction < 0) adjacent.before(widget);
        else adjacent.after(widget);
        overlay.focus();
        options.saveOrder(order);
    }

    const sortable = new Sortable(container, {
        animation: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 150,
        draggable: `>${widgetSelector}`,
        handle: ".hp-widget-edit-overlay",
        forceFallback: true,
        fallbackTolerance: 4,
        fallbackClass: "hp-layout-drag-image",
        ghostClass: "hp-layout-drag-placeholder",
        filter: () => !canReorder(),
        preventOnFilter: false,
        onStart: () => {
            previousOrder = getLayoutWidgets(container);
            container.dataset.hpLayoutDragging = "true";
            options.onDragChange(true);
        },
        onEnd: (event) => {
            const order = previousOrder;
            previousOrder = null;
            delete container.dataset.hpLayoutDragging;
            options.onDragChange(false);
            if (!order || closing) return;
            if (event.originalEvent?.type.endsWith("cancel")) {
                restoreHomepageLayoutOrder(container, order);
                return;
            }
            if (event.oldIndex !== event.newIndex) options.saveOrder(order);
        },
    });

    container.dataset.hpLayoutEditMode = "true";
    refreshOverlays();
    const observer = new MutationObserver((changes) => {
        if (changes.some(({ type }) => type === "attributes")) {
            options.onAppearanceChange();
            return;
        }
        if (changes.some(({ target }) => target === container || (target instanceof HTMLElement && target.parentElement === container && target.matches(widgetSelector)))) {
            refreshOverlays();
        }
    });
    observer.observe(container, { childList: true, subtree: true });
    observer.observe(container.ownerDocument.documentElement, { attributes: true, attributeFilter: ["data-theme-mode", "data-theme"] });
    container.addEventListener("keydown", reorderWithKeyboard);

    return () => {
        closing = true;
        const order = previousOrder;
        if (order) {
            container.ownerDocument.dispatchEvent(new PointerEvent("pointercancel", { cancelable: true }));
            restoreHomepageLayoutOrder(container, order);
            options.onDragChange(false);
        }
        observer.disconnect();
        container.removeEventListener("keydown", reorderWithKeyboard);
        const draggableChildren = Array.from(container.querySelectorAll(".widget-block [draggable]"),
            (element) => [element, element.getAttribute("draggable")!] as const);
        sortable.destroy();
        for (const [element, value] of draggableChildren) element.setAttribute("draggable", value);
        for (const overlay of overlays.values()) removeLayoutOverlay(overlay);
        delete container.dataset.hpLayoutDragging;
        delete container.dataset.hpLayoutEditMode;
    };
}
