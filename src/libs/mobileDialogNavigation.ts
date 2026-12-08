export type MobileBackRequest = () => boolean | void | Promise<boolean | void>;

type HostBack = (this: unknown, ...args: unknown[]) => unknown;
type MobileHost = Window & { JSAndroid?: object; goBack?: HostBack };

interface MobileDialogEntry {
    order: number;
    element?: HTMLElement;
    close: () => void;
    request: MobileBackRequest;
}

const dialogStack: MobileDialogEntry[] = [];
const pendingClosures = new Set<number>();
let sequence = 0;
let listenerInstalled = false;
let removeHostWrapper: (() => void) | undefined;
let viewportBeforeFocus = 0;

function rememberViewport(event: FocusEvent): void {
    if (!(event.relatedTarget instanceof HTMLElement) || !isEditable(event.relatedTarget)) {
        viewportBeforeFocus = window.innerHeight;
    }
}

function isEditable(element: Element): boolean {
    return element instanceof HTMLElement && (element.isContentEditable ||
        element.matches("textarea, input:not([type]), input:is([type=text], [type=search], [type=email], [type=tel], [type=url], [type=password], [type=number])"));
}

function hostOwnsBack(entry: MobileDialogEntry): boolean {
    const active = document.activeElement;
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    if (active && isEditable(active) && viewportBeforeFocus - viewportHeight > 120) return true;
    const owner = entry.element;
    if (!owner || typeof document.elementsFromPoint !== "function") return false;

    return Array.from(document.querySelectorAll<HTMLElement>(
        ".b3-dialog__scrim--progress, .b3-dialog, .b3-menu--fullscreen, .av__mask, .av__panel",
    )).some((overlay) => {
        if (owner.contains(overlay) || !overlay.getClientRects().length) return false;
        const rect = overlay.getBoundingClientRect();
        const hits = document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        const hostIndex = hits.findIndex((element) => overlay.contains(element));
        const portal = owner.closest(".siyuan-homepage-mobile-dialog-portal");
        const pluginIndex = portal ? hits.findIndex((element) => portal.contains(element)) : -1;
        return hostIndex >= 0 && (pluginIndex < 0 || hostIndex < pluginIndex);
    });
}

function consumeBack(nativeBack: boolean): boolean {
    const top = dialogStack[dialogStack.length - 1];
    if ([...pendingClosures].some((order) => !top || order >= top.order)) return true;
    if (!top || (nativeBack && hostOwnsBack(top))) return false;

    pendingClosures.add(top.order);
    try {
        const result = top.request();
        if (typeof result === "object" && result !== null) {
            void result.catch((error: unknown) => console.error("[Homepage] 移动端返回失败", error))
                .finally(() => pendingClosures.delete(top.order));
            return true;
        }
    } catch (error) {
        console.error("[Homepage] 移动端返回失败", error);
    }
    pendingClosures.delete(top.order);
    return true;
}

function handleBackKey(event: KeyboardEvent): void {
    const isBackKey = event.key === "Escape" || event.key === "BrowserBack" ||
        event.key === "GoBack" || (event.altKey && event.key === "ArrowLeft");
    if (!isBackKey || event.defaultPrevented || !consumeBack(false)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
}

function installNavigation(): void {
    if (typeof window === "undefined") return;
    if (!listenerInstalled) {
        listenerInstalled = true;
        window.addEventListener("keydown", handleBackKey, true);
        window.addEventListener("focusin", rememberViewport, true);
    }
    const host = window as MobileHost;
    const original = host.goBack;
    if (removeHostWrapper || !host.JSAndroid || typeof original !== "function") return;

    let disposed = false;
    const wrapper: HostBack = function (...args) {
        if (!disposed && consumeBack(true)) return;
        return original.apply(this, args);
    };
    host.goBack = wrapper;
    removeHostWrapper = () => {
        disposed = true;
        if (host.goBack === wrapper) host.goBack = original;
    };
}

export function registerMobileDialogNavigation(
    closeNative: () => void,
    requestBack?: MobileBackRequest,
    element?: HTMLElement,
): { close: () => void; unregister: () => void } {
    installNavigation();
    const unregister = () => {
        const index = dialogStack.indexOf(entry);
        if (index >= 0) dialogStack.splice(index, 1);
    };
    const close = () => {
        if (!dialogStack.includes(entry)) return;
        unregister();
        closeNative();
    };
    const entry = { order: ++sequence, element, close, request: requestBack ?? close };
    dialogStack.push(entry);
    return { close, unregister };
}

export function closeOnMobileBack(element: HTMLElement, close: () => void) {
    if (!element.closest(".siyuan-homepage-mobile-overlay-layer")) return;
    return { destroy: registerMobileDialogNavigation(close, undefined, element).unregister };
}

export function disposeMobileDialogNavigation(): void {
    removeHostWrapper?.();
    removeHostWrapper = undefined;
    if (listenerInstalled) {
        window.removeEventListener("keydown", handleBackKey, true);
        window.removeEventListener("focusin", rememberViewport, true);
        listenerInstalled = false;
    }
    viewportBeforeFocus = 0;
    pendingClosures.clear();
    for (const entry of [...dialogStack].reverse()) {
        try {
            entry.close();
        } catch (error) {
            console.error("[Homepage] 移动端弹层卸载失败", error);
        }
    }
}
