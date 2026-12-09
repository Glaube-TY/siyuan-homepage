import { scheduleIdleTask } from "./idleTask";

export interface DeferredAppearance<T> {
    initial: T;
    key?: string;
    load?: (signal: AbortSignal) => Promise<T | undefined>;
}

export function createDeferredAppearanceUpdater<T>(cache: Map<string, T>) {
    let controller: AbortController | undefined;
    let cancelIdle: (() => void) | undefined;

    function cancel(): void {
        controller?.abort();
        controller = undefined;
        cancelIdle?.();
        cancelIdle = undefined;
    }

    function prepare(plan: DeferredAppearance<T>, apply: (value: T) => void): () => void {
        cancel();
        const { initial, key, load } = plan;
        apply(key === undefined ? initial : cache.get(key) ?? initial);
        if (!key || !load) return () => undefined;

        controller = new AbortController();
        const { signal } = controller;
        let started = false;
        return () => {
            if (signal.aborted || started) return;
            started = true;
            cancelIdle = scheduleIdleTask(() => {
                cancelIdle = undefined;
                void Promise.resolve().then(() => signal.aborted ? undefined : load(signal)).then((value) => {
                    if (signal.aborted || value === undefined) return;
                    cache.delete(key);
                    cache.set(key, value);
                    if (cache.size > 4) cache.delete(cache.keys().next().value!);
                    apply(value);
                }).catch(() => undefined);
            });
        };
    }

    return { prepare, cancel };
}

export function canDisplayHomepageImage(src: string, signal: AbortSignal, cors = false): Promise<boolean> {
    if (!src || signal.aborted) return Promise.resolve(false);
    return new Promise((resolve) => {
        const image = new Image();
        const finish = (loaded: boolean) => {
            signal.removeEventListener("abort", abort);
            image.onload = null;
            image.onerror = null;
            resolve(loaded);
        };
        const abort = () => {
            finish(false);
            image.removeAttribute("src");
        };
        signal.addEventListener("abort", abort, { once: true });
        if (cors) image.crossOrigin = "anonymous";
        image.onload = () => finish(true);
        image.onerror = () => finish(false);
        image.src = src;
    });
}
