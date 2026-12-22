const openReadScopes = new Set<HomepageReadScope>();
const pendingFileMutations = new Map<string, number>();

function containsPath(root: string, path: string): boolean {
    return root === path || path.startsWith(`${root}/`);
}

export class HomepageReadScopeInvalidatedError extends Error {
    constructor() {
        super("主页读取期间配置已变化");
    }
}

export class HomepageReadScope {
    readonly owner: object;
    private readonly snapshots = new Map<string, { result: Promise<unknown>; invalidated: boolean }>();
    private active = true;
    private changed = false;

    constructor(owner: object) {
        this.owner = owner;
        openReadScopes.add(this);
    }

    async read<T>(path: string, load: () => Promise<T>, cacheable: (value: T) => boolean = (value) => value !== null): Promise<T> {
        if (!this.active || [...pendingFileMutations.keys()].some((root) => containsPath(root, path))) return load();
        let snapshot = this.snapshots.get(path);
        if (!snapshot) {
            snapshot = { result: Promise.resolve().then(load), invalidated: false };
            this.snapshots.set(path, snapshot);
        }
        try {
            const value = await snapshot.result as T;
            if (snapshot.invalidated) return this.read(path, load, cacheable);
            if (!cacheable(value) && this.snapshots.get(path) === snapshot) this.snapshots.delete(path);
            return structuredClone(value);
        } catch (error) {
            if (this.snapshots.get(path) === snapshot) this.snapshots.delete(path);
            throw error;
        }
    }

    forget(path: string): void {
        const snapshot = this.snapshots.get(path);
        if (snapshot) snapshot.invalidated = true;
        this.snapshots.delete(path);
    }

    invalidate(path?: string): void {
        for (const cachedPath of this.snapshots.keys()) {
            if (path !== undefined && !containsPath(path, cachedPath)) continue;
            this.forget(cachedPath);
            if (cachedPath.includes("/device-views/")) this.changed = true;
        }
        if (path === undefined) this.changed = true;
    }

    assertCurrent(): void {
        if (!this.active) throw new Error("主页读取期间配置已变化");
        if (this.changed) throw new HomepageReadScopeInvalidatedError();
    }

    close(): void {
        this.active = false;
        this.snapshots.clear();
        openReadScopes.delete(this);
    }
}

export function getHomepageReadScope(owner: object): HomepageReadScope | undefined {
    const scopes = [...openReadScopes].filter((scope) => scope.owner === owner);
    return scopes.length === 1 ? scopes[0] : undefined;
}

export function invalidateHomepageReads(path?: string): void {
    for (const scope of openReadScopes) scope.invalidate(path?.replace(/\/+$/, ""));
}

export async function withHomepageFileMutation<T>(paths: string[], mutate: () => Promise<T>): Promise<T> {
    const roots = paths.map((path) => path.replace(/\/+$/, ""));
    for (const path of roots) {
        pendingFileMutations.set(path, (pendingFileMutations.get(path) ?? 0) + 1);
        invalidateHomepageReads(path);
    }
    try {
        return await mutate();
    } finally {
        for (const path of roots) {
            const remaining = (pendingFileMutations.get(path) ?? 1) - 1;
            if (remaining > 0) pendingFileMutations.set(path, remaining);
            else pendingFileMutations.delete(path);
            invalidateHomepageReads(path);
        }
    }
}
