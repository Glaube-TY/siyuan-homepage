import type { IMenu } from "siyuan";
import type { I18n } from "@/i18n/createI18n";
import { renderSiyuanIcon } from "@/components/tools/siyuanIcon";
import { getWidgetDefinition } from "@/components/utils/widgetBlock/widgetDefinitionRegistry";
import { bindHomepageLayoutDrag, moveHomepageLayoutWidget } from "./desktopLayoutDrag";
import { getWidgetDisplayName } from "./widgetDisplayNames";

const widgetSelector = '.widget-block[data-widget-placement="homepage"]';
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
    title: HTMLElement;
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
    return { element, title: element.querySelector<HTMLElement>(".hp-widget-edit-label > span")!, newlyInert: new Set() };
}

function syncLayoutOverlay(widget: HTMLElement, overlay: LayoutOverlay, t: I18n["t"]): void {
    const type = widget.dataset.widgetType ?? "";
    const title = getWidgetDisplayName(type, t) ?? getWidgetDefinition(type)?.semanticLabel
        ?? t(widget.dataset.widgetDraft === "true" ? "shell.widget.new" : "shell.widget.generic");
    if (overlay.title.textContent !== title) {
        overlay.title.textContent = title;
        overlay.element.setAttribute("aria-label", t("shell.layout.reorder", { title }));
    }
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
    t: I18n["t"];
    canReorder: () => boolean;
    onDragChange: (dragging: boolean) => void;
    onAppearanceChange: () => void;
    saveOrder: (previousOrder: readonly HTMLElement[]) => void;
}

export function restoreHomepageLayoutOrder(container: HTMLElement, previousOrder: readonly HTMLElement[]): void {
    for (const widget of [...previousOrder].reverse()) {
        if (widget.parentElement === container) moveHomepageLayoutWidget(container, widget, container.firstChild);
    }
}

export function startHomepageLayoutEdit(container: HTMLElement, options: LayoutEditOptions): () => void {
    const overlays = new Map<HTMLElement, LayoutOverlay>();

    function applyOverlay(widget: HTMLElement): void {
        const overlay = overlays.get(widget) ?? createLayoutOverlay();
        overlays.set(widget, overlay);
        syncLayoutOverlay(widget, overlay, options.t);
    }

    function canReorder(): boolean {
        return options.canReorder() && !container.querySelector(':scope > .widget-block[data-widget-draft="true"]');
    }

    function reorderWithKeyboard(event: KeyboardEvent): void {
        if (container.dataset.hpLayoutDragging === "true") return;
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
        moveHomepageLayoutWidget(container, widget, direction < 0 ? adjacent : adjacent.nextSibling);
        overlay.focus();
        options.saveOrder(order);
    }

    const disposeDrag = bindHomepageLayoutDrag(container, {
        getWidgets: () => getLayoutWidgets(container),
        canReorder,
        onDragChange: options.onDragChange,
        saveOrder: options.saveOrder,
    });

    container.dataset.hpLayoutEditMode = "true";
    getLayoutWidgets(container).forEach(applyOverlay);
    const observer = new MutationObserver((changes) => {
        if (changes.some(({ type }) => type === "attributes")) {
            options.onAppearanceChange();
            return;
        }
        const changedWidgets = new Set<HTMLElement>();
        for (const { target, addedNodes, removedNodes } of changes) {
            if (target === container) {
                for (const node of [...addedNodes, ...removedNodes]) {
                    if (!(node instanceof HTMLElement)) continue;
                    const belongsToGrid = node.parentElement === container && node.matches(widgetSelector);
                    if (belongsToGrid !== overlays.has(node)) changedWidgets.add(node);
                }
            } else if (target instanceof HTMLElement && overlays.has(target)) {
                changedWidgets.add(target);
            }
        }
        for (const widget of changedWidgets) {
            if (widget.parentElement === container && widget.matches(widgetSelector)) {
                applyOverlay(widget);
            } else {
                const overlay = overlays.get(widget);
                if (overlay) removeLayoutOverlay(overlay);
                overlays.delete(widget);
            }
        }
    });
    observer.observe(container, { childList: true, subtree: true });
    observer.observe(container.ownerDocument.documentElement, { attributes: true, attributeFilter: ["data-theme-mode", "data-theme"] });
    container.addEventListener("keydown", reorderWithKeyboard);

    return () => {
        observer.disconnect();
        container.removeEventListener("keydown", reorderWithKeyboard);
        disposeDrag();
        for (const overlay of overlays.values()) removeLayoutOverlay(overlay);
        delete container.dataset.hpLayoutEditMode;
    };
}
