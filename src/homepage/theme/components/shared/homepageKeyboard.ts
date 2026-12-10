export function homepageNavigationIndex(key: string, index: number, count: number, vertical: boolean): number | undefined {
    if (count < 1) return;
    if (key === "Home") return 0;
    if (key === "End") return count - 1;
    if (key === (vertical ? "ArrowDown" : "ArrowRight")) return (index + 1) % count;
    if (key === (vertical ? "ArrowUp" : "ArrowLeft")) return (index < 0 ? count - 1 : (index + count - 1) % count);
}

export function homepageTabIndex(id: string, activeId: string | undefined, firstId: string | undefined): 0 | -1 {
    return id === (activeId ?? firstId) ? 0 : -1;
}

export function dismissHomepageMenu(trigger: Pick<HTMLButtonElement, "focus"> | undefined, restoreFocus: boolean): void {
    if (restoreFocus) trigger?.focus({ preventScroll: true });
}
