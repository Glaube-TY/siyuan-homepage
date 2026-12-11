interface LayoutPoint {
    x: number;
    y: number;
}

type LayoutBounds = Pick<DOMRectReadOnly, "left" | "top" | "right" | "bottom" | "width" | "height">;

const dragStartDistance = 4;
const swapHysteresis = 16;
const scrollEdge = 40;

export function getHomepageDragPreviewPosition(pointer: LayoutPoint, grabOffset: LayoutPoint): LayoutPoint {
    return { x: pointer.x - grabOffset.x, y: pointer.y - grabOffset.y };
}

export function getHomepageLayoutDropIndex(
    pointer: LayoutPoint,
    bounds: readonly LayoutBounds[],
    lastSwap: { pointer: LayoutPoint; bounds: LayoutBounds } | null,
): number | null {
    if (lastSwap) {
        if (Math.hypot(pointer.x - lastSwap.pointer.x, pointer.y - lastSwap.pointer.y) < swapHysteresis) return null;
        const { left, right, top, bottom } = lastSwap.bounds;
        if (pointer.x >= left && pointer.x <= right && pointer.y >= top && pointer.y <= bottom) return null;
    }
    return bounds.findIndex(({ left, right, top, bottom, width, height }) => {
        const insetX = Math.min(24, width * .2);
        const insetY = Math.min(24, height * .2);
        return pointer.x >= left + insetX && pointer.x <= right - insetX
            && pointer.y >= top + insetY && pointer.y <= bottom - insetY;
    });
}

export function moveHomepageLayoutWidget(container: HTMLElement, widget: HTMLElement, before: Node | null): void {
    if (before === widget || before === widget.nextSibling) return;
    const grid = container as HTMLElement & { moveBefore?: (element: Element, child: Node | null) => void };
    if (grid.moveBefore) grid.moveBefore(widget, before);
    else grid.insertBefore(widget, before);
}

function createDragPreview(overlay: HTMLElement, source: DOMRect): HTMLElement {
    const label = overlay.querySelector<HTMLElement>(".hp-widget-edit-label")!;
    const labelStyle = getComputedStyle(label);
    const preview = overlay.ownerDocument.createElement("div");
    preview.className = "hp-layout-drag-image";
    preview.setAttribute("aria-hidden", "true");
    preview.inert = true;
    preview.style.width = `${source.width}px`;
    preview.style.height = `${source.height}px`;
    preview.style.borderRadius = getComputedStyle(overlay).borderRadius;
    preview.style.backgroundColor = labelStyle.backgroundColor;
    preview.style.borderColor = labelStyle.borderColor;
    preview.style.color = labelStyle.color;
    preview.append(label.cloneNode(true));
    overlay.ownerDocument.body.append(preview);
    return preview;
}

function findScrollParent(container: HTMLElement): HTMLElement | null {
    for (let parent = container.parentElement; parent; parent = parent.parentElement) {
        if (/^(auto|scroll)$/.test(getComputedStyle(parent).overflowY)) return parent;
    }
    const rootScroller = container.ownerDocument.scrollingElement;
    return rootScroller instanceof HTMLElement ? rootScroller : null;
}

function scrollNearEdge(scroller: HTMLElement | null, pointer: LayoutPoint): boolean {
    if (!scroller) return false;
    const rect = scroller.getBoundingClientRect();
    const top = Math.max(0, rect.top);
    const bottom = Math.min(window.innerHeight, rect.bottom);
    if (pointer.x < rect.left || pointer.x > rect.right || pointer.y < top || pointer.y > bottom) return false;
    const direction = pointer.y < top + scrollEdge ? -1 : pointer.y > bottom - scrollEdge ? 1 : 0;
    if (!direction) return false;
    const previous = scroller.scrollTop;
    scroller.scrollTop += direction * 14;
    return scroller.scrollTop !== previous;
}

interface LayoutDragOptions {
    getWidgets: () => HTMLElement[];
    canReorder: () => boolean;
    onDragChange: (dragging: boolean) => void;
    saveOrder: (previousOrder: readonly HTMLElement[]) => void;
}

function createDragOrderStyle(container: HTMLElement, widgets: readonly HTMLElement[]): HTMLStyleElement {
    const style = container.ownerDocument.createElement("style");
    style.textContent = widgets.map((widget, index) => {
        widget.dataset.hpLayoutDragRank = String(index);
        return `.homepage-container .custom-content[data-hp-layout-dragging="true"] > `
            + `.widget-block[data-hp-layout-drag-rank="${index}"] { order: ${index} !important; }`;
    }).join("\n");
    container.ownerDocument.body.append(style);
    return style;
}

export function bindHomepageLayoutDrag(container: HTMLElement, options: LayoutDragOptions): () => void {
    const listeners = new AbortController();
    const signal = listeners.signal;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animations = new Map<HTMLElement, { animation: Animation; dx: number; dy: number }>();
    let press: { pointerId: number; widget: HTMLElement; overlay: HTMLElement; point: LayoutPoint; rect: DOMRect } | null = null;
    let drag: {
        preview: HTMLElement;
        initialOrder: HTMLElement[];
        orderStyle: HTMLStyleElement;
        scroller: HTMLElement | null;
        gridWidth: number;
        grabOffset: LayoutPoint;
        point: LayoutPoint;
        targets: HTMLElement[];
        bounds: LayoutBounds[];
        lastSwap: { pointer: LayoutPoint; bounds: LayoutBounds } | null;
    } | null = null;
    let frame = 0;

    function cancelAnimations(): void {
        for (const { animation } of animations.values()) animation.cancel();
        animations.clear();
    }

    function measureTargets(): void {
        if (!drag) return;
        const grid = container.getBoundingClientRect();
        drag.gridWidth = container.clientWidth;
        drag.bounds = drag.targets.map((widget) => {
            const { left, top, right, bottom, width, height } = widget.getBoundingClientRect();
            return { left: left - grid.left, top: top - grid.top, right: right - grid.left, bottom: bottom - grid.top, width, height };
        });
    }

    function shiftWidget(widget: HTMLElement, index: number): void {
        const activeDrag = drag;
        if (!activeDrag) return;
        const previousPositions = new Map<HTMLElement, LayoutPoint>();
        if (!reducedMotion.matches) {
            activeDrag.targets.forEach((neighbor, index) => {
                if (neighbor === widget) return;
                const bounds = activeDrag.bounds[index];
                const active = animations.get(neighbor);
                const progress = active?.animation.effect?.getComputedTiming().progress ?? 1;
                previousPositions.set(neighbor, {
                    x: bounds.left + (active?.dx ?? 0) * (1 - progress),
                    y: bounds.top + (active?.dy ?? 0) * (1 - progress),
                });
            });
        }
        cancelAnimations();
        const previousIndex = activeDrag.targets.indexOf(widget);
        activeDrag.targets.splice(previousIndex, 1);
        activeDrag.targets.splice(index, 0, widget);
        for (let rank = Math.min(previousIndex, index); rank <= Math.max(previousIndex, index); rank += 1) {
            activeDrag.targets[rank].dataset.hpLayoutDragRank = String(rank);
        }
        measureTargets();
        if (reducedMotion.matches) return;
        const { targets, bounds } = activeDrag;
        targets.forEach((neighbor, index) => {
            const previous = previousPositions.get(neighbor);
            if (!previous) return;
            const dx = previous.x - bounds[index].left;
            const dy = previous.y - bounds[index].top;
            if (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) return;
            const animation = neighbor.animate([
                { transform: `translate3d(${dx}px, ${dy}px, 0)` },
                { transform: "translate3d(0px, 0px, 0px)" },
            ], {
                duration: 180,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            });
            animations.set(neighbor, { animation, dx, dy });
        });
    }

    function updateDrop(allowScroll: boolean): void {
        if (!press || !drag) return;
        if (!options.canReorder() || drag.targets.some((widget) => widget.parentElement !== container)
            || options.getWidgets().length !== drag.targets.length) {
            finishDrag(false);
            return;
        }
        if (container.clientWidth !== drag.gridWidth) {
            cancelAnimations();
            measureTargets();
        }
        const didScroll = allowScroll && scrollNearEdge(drag.scroller, drag.point);
        const grid = container.getBoundingClientRect();
        const pointer = { x: drag.point.x - grid.left, y: drag.point.y - grid.top };
        const index = getHomepageLayoutDropIndex(pointer, drag.bounds, drag.lastSwap);
        if (index !== null) {
            drag.lastSwap = null;
            const target = drag.targets[index];
            if (target && target !== press.widget) {
                drag.lastSwap = { pointer, bounds: drag.bounds[index] };
                shiftWidget(press.widget, index);
            }
        }
        if (didScroll) scheduleDrop();
    }

    function scheduleDrop(): void {
        if (!drag || frame) return;
        frame = window.requestAnimationFrame(() => {
            frame = 0;
            updateDrop(true);
        });
    }

    function beginDrag(point: LayoutPoint): void {
        if (!press || !options.canReorder()) return;
        cancelAnimations();
        const { point: origin, overlay, widget, rect } = press;
        const initialOrder = options.getWidgets();
        drag = {
            preview: createDragPreview(overlay, rect),
            initialOrder,
            orderStyle: createDragOrderStyle(container, initialOrder),
            scroller: findScrollParent(container),
            gridWidth: container.clientWidth,
            grabOffset: { x: origin.x - rect.left, y: origin.y - rect.top },
            point,
            targets: [...initialOrder],
            bounds: [],
            lastSwap: null,
        };
        widget.classList.add("hp-layout-drag-placeholder");
        container.dataset.hpLayoutDragging = "true";
        options.onDragChange(true);
        measureTargets();
    }

    function finishDrag(save: boolean): void {
        const initialPress = press;
        const activeDrag = drag;
        press = null;
        drag = null;
        if (frame) window.cancelAnimationFrame(frame);
        frame = 0;
        if (!initialPress || !activeDrag) return;
        const { widget } = initialPress;
        activeDrag.preview.remove();
        widget.classList.remove("hp-layout-drag-placeholder");
        delete container.dataset.hpLayoutDragging;
        activeDrag.orderStyle.remove();
        for (const card of activeDrag.initialOrder) delete card.dataset.hpLayoutDragRank;
        const index = activeDrag.targets.indexOf(widget);
        const reordered = save && activeDrag.initialOrder.indexOf(widget) !== index;
        if (reordered) moveHomepageLayoutWidget(container, widget, activeDrag.targets[index + 1] ?? null);
        if (!save) cancelAnimations();
        options.onDragChange(false);
        if (reordered) options.saveOrder(activeDrag.initialOrder);
    }

    container.addEventListener("pointerdown", (event) => {
        if (press || !event.isPrimary || event.button !== 0 || !options.canReorder()) return;
        const overlay = event.target instanceof Element ? event.target.closest<HTMLElement>(".hp-widget-edit-overlay") : null;
        const widget = overlay?.parentElement;
        if (!overlay || !widget || widget.parentElement !== container) return;
        press = { pointerId: event.pointerId, widget, overlay, point: { x: event.clientX, y: event.clientY }, rect: widget.getBoundingClientRect() };
    }, { signal });
    window.addEventListener("pointermove", (event) => {
        if (event.pointerId !== press?.pointerId) return;
        if (event.pointerType === "mouse" && !(event.buttons & 1)) {
            finishDrag(false);
            return;
        }
        const point = { x: event.clientX, y: event.clientY };
        if (!drag && Math.hypot(point.x - press.point.x, point.y - press.point.y) >= dragStartDistance) beginDrag(point);
        if (!drag) return;
        if (event.cancelable) event.preventDefault();
        drag.point = point;
        const { x, y } = getHomepageDragPreviewPosition(point, drag.grabOffset);
        drag.preview.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        scheduleDrop();
    }, { signal, capture: true });
    window.addEventListener("pointerup", (event) => {
        if (event.pointerId !== press?.pointerId) return;
        if (drag) {
            drag.point = { x: event.clientX, y: event.clientY };
            updateDrop(false);
        }
        finishDrag(true);
    }, { signal, capture: true });
    function cancelPointer(event: PointerEvent): void {
        if (event.pointerId === press?.pointerId) finishDrag(false);
    }
    window.addEventListener("pointercancel", cancelPointer, { signal, capture: true });
    window.addEventListener("blur", () => finishDrag(false), { signal });
    window.addEventListener("scroll", scheduleDrop, { signal, capture: true });

    return () => {
        listeners.abort();
        finishDrag(false);
        cancelAnimations();
    };
}
