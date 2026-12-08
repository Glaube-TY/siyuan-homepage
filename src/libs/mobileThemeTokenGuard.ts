type InlineDeclaration = { value: string; priority: string };
type Override = { original: InlineDeclaration; applied: string };

const hosts = new Map<HTMLElement, Map<string, Override>>();
const themeListeners = new Set<() => void>();
let probe: HTMLElement | undefined;
let observer: MutationObserver | undefined;
let frame = 0;

export function resolveMobileThemeOverrides(
    read: (name: string) => string,
    isColor: (value: string) => boolean,
    foregroundFor: (background: string) => string,
    dark: boolean,
): Map<string, string> {
    const valid = (name: string, fallback: string) => {
        const value = read(name);
        return value && isColor(value) ? value : fallback;
    };
    const ink = valid("--b3-theme-on-background", dark ? "#e1e4ec" : "#202735");
    const primary = valid("--b3-theme-primary",
        valid("--b3-theme-accent", dark ? "#8ab4f8" : "#3575f0"));
    const surface = valid("--b3-theme-surface", dark ? "#232a36" : "#f5f6f8");
    const mix = (color: string, weight: number, other = "transparent") =>
        "color-mix(in srgb, " + color + " " + weight + "%, " + other + ")";
    const fallbacks = {
        "--b3-theme-primary": primary,
        "--b3-theme-on-primary": foregroundFor(primary),
        "--b3-theme-primary-light": mix(primary, 75, surface),
        "--b3-theme-primary-lighter": mix(primary, 35, surface),
        "--b3-theme-primary-lightest": mix(primary, 18, surface),
        "--b3-theme-on-surface": ink,
        "--b3-theme-on-surface-light": mix(ink, 75, surface),
        "--b3-theme-secondary": primary,
        "--b3-border-color": mix(ink, 32, surface),
        "--b3-border-color-trans": mix(ink, 32),
        "--b3-list-hover": mix(ink, 10, surface),
        "--b3-list-active": mix(primary, 22, surface),
        "--b3-theme-error": dark ? "#ff9a90" : "#a92e27",
        "--b3-theme-success": dark ? "#80dca6" : "#176a3e",
        "--b3-theme-warning": dark ? "#f3c174" : "#835000",
    };
    return new Map(Object.entries(fallbacks).filter(([name]) => {
        const value = read(name);
        return value && !isColor(value);
    }));
}

function foregroundFor(background: string): string {
    const painter = document.createElement("canvas").getContext("2d");
    if (!painter) return "#0f172a";
    painter.fillStyle = background;
    painter.fillRect(0, 0, 1, 1);
    const rgb = painter.getImageData(0, 0, 1, 1).data;
    const linear = (index: number) => {
        const srgb = rgb[index] / 255;
        return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * linear(0) + 0.7152 * linear(1) + 0.0722 * linear(2);
    if (1.05 / (luminance + 0.05) >= 4.5) return "#ffffff";
    return (luminance + 0.05) / 0.058 >= 4.5 ? "#0f172a" : "#000000";
}

function clearOverride(host: HTMLElement, name: string, override: Override): void {
    if (host.style.getPropertyValue(name) !== override.applied) return;
    if (override.original.value) {
        host.style.setProperty(name, override.original.value, override.original.priority);
    } else {
        host.style.removeProperty(name);
    }
}

function applyTheme(): void {
    if (probe) {
        const style = getComputedStyle(probe);
        const values = resolveMobileThemeOverrides(
            (name) => style.getPropertyValue(name).trim(),
            (value) => CSS.supports("color", value),
            foregroundFor,
            document.documentElement.dataset.themeMode === "dark",
        );
        for (const [host, overrides] of hosts) {
            for (const [name, override] of overrides) {
                if (values.has(name)) continue;
                clearOverride(host, name, override);
                overrides.delete(name);
            }
            for (const [name, value] of values) {
                const current = overrides.get(name);
                if (current?.applied === value) continue;
                const original = current?.original ?? {
                    value: host.style.getPropertyValue(name),
                    priority: host.style.getPropertyPriority(name),
                };
                host.style.setProperty(name, value);
                overrides.set(name, { original, applied: value });
            }
        }
    }
    for (const listener of themeListeners) listener();
}

function scheduleTheme(): void {
    if (frame) return;
    frame = requestAnimationFrame(() => {
        frame = 0;
        applyTheme();
    });
}

function isThemeLink(node: EventTarget | null): boolean {
    return node instanceof HTMLLinkElement &&
        (node.id === "themeStyle" || node.id === "themeDefaultStyle" ||
            node.getAttribute("href")?.startsWith("/appearance/themes/") === true);
}

function onThemeLoad(event: Event): void {
    if (isThemeLink(event.target)) scheduleTheme();
}

function observeTheme(): void {
    if (observer) return;
    observer = new MutationObserver((records) => {
        if (records.some((record) => record.target === document.documentElement ||
            isThemeLink(record.target) ||
            [...record.addedNodes, ...record.removedNodes].some(isThemeLink))) scheduleTheme();
    });
    observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme-mode", "data-light-theme", "data-dark-theme"],
    });
    observer.observe(document.head, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["href", "id"],
    });
    document.head.addEventListener("load", onThemeLoad, true);
    document.head.addEventListener("error", onThemeLoad, true);
}

function stopIfUnused(): void {
    if (!hosts.size) {
        probe?.remove();
        probe = undefined;
    }
    if (hosts.size || themeListeners.size || !observer) return;

    observer.disconnect();
    observer = undefined;
    document.head.removeEventListener("load", onThemeLoad, true);
    document.head.removeEventListener("error", onThemeLoad, true);
    cancelAnimationFrame(frame);
    frame = 0;
}

function releaseHost(host: HTMLElement): void {
    const overrides = hosts.get(host);
    if (!overrides) return;
    for (const [name, override] of overrides) clearOverride(host, name, override);
    hosts.delete(host);
    stopIfUnused();
}

export function bindMobileThemeTokenGuard(host: HTMLElement): () => void {
    if (typeof CSS === "undefined" || CSS.supports("color", "oklch(from white l c h)")) {
        return () => undefined;
    }
    if (!probe) {
        probe = document.createElement("span");
        probe.hidden = true;
        probe.setAttribute("aria-hidden", "true");
        document.body.appendChild(probe);
    }
    hosts.set(host, new Map());
    observeTheme();
    applyTheme();
    return () => releaseHost(host);
}

export function subscribeMobileTheme(listener: () => void): () => void {
    themeListeners.add(listener);
    observeTheme();
    return () => {
        themeListeners.delete(listener);
        stopIfUnused();
    };
}

export function disposeMobileThemeTokenGuard(): void {
    themeListeners.clear();
    for (const host of hosts.keys()) releaseHost(host);
    stopIfUnused();
}
