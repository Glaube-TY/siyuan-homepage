export type TaskBlockVerificationStatus = "exists" | "inactive" | "missing" | "unknown";

export interface VerifiableTaskBlock {
    id: string;
    root_id?: string;
    rootID?: string;
    indexedAt?: string;
}

export interface TaskBlockVerificationDeps {
    checkBlockExist: (id: string) => Promise<unknown>;
    getBlockInfo: (id: string) => Promise<{ rootID?: string } | null | undefined>;
    getBlockTreeInfos: (ids: string[]) => Promise<Partial<Record<string, { type?: string }>> | null | undefined>;
    getBlockKramdowns: (ids: string[]) => Promise<Record<string, unknown> | null | undefined>;
    isTaskType: (type: string) => boolean;
    isTaskMarkdown: (markdown: string) => boolean;
    sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function isBlockNotFoundError(error: unknown): boolean {
    if (!error || typeof error !== "object") return false;
    const candidate = error as { siyuanMsg?: unknown; message?: unknown };
    const text = `${String(candidate.siyuanMsg || "")} ${String(candidate.message || "")}`;
    return /未找到\s*ID\s*为|block\s+not\s+found|getBlockInfo.*not\s+found/i.test(text);
}

export async function verifyIndexedTaskBlockWithDeps(
    task: VerifiableTaskBlock,
    deps: TaskBlockVerificationDeps,
): Promise<TaskBlockVerificationStatus> {
    const expectedRootId = task.root_id || task.rootID || "";
    const sleep = deps.sleep ?? defaultSleep;
    let confirmedMissing = 0;
    let sawReadableBlock = false;

    for (const waitMs of [0, 100, 300] as const) {
        if (waitMs > 0) await sleep(waitMs);
        let blockExists = false;
        try {
            const exists = await deps.checkBlockExist(task.id);
            if (exists === false) {
                confirmedMissing += 1;
                // 已确认块不存在时不要继续读取块详情，否则思源会弹出“内容块不存在”提示。
                continue;
            }
            blockExists = exists === true;
        } catch {
            // checkBlockExist 异常时不能直接回退调用 getBlockInfo，避免对已删除块触发思源错误弹窗。
            continue;
        }

        if (!blockExists) continue;

        try {
            const info = await deps.getBlockInfo(task.id);
            if (typeof info?.rootID !== "string" || !info.rootID) continue;
            sawReadableBlock = true;
            if (expectedRootId && expectedRootId !== task.id && info.rootID !== expectedRootId) return "missing";
            const [treeInfos, kramdowns] = await Promise.all([
                deps.getBlockTreeInfos([task.id]),
                deps.getBlockKramdowns([task.id]),
            ]);
            const treeInfo = treeInfos?.[task.id];
            const hasKramdown = Object.prototype.hasOwnProperty.call(kramdowns || {}, task.id);
            if (treeInfo && typeof treeInfo.type === "string" && hasKramdown && typeof kramdowns?.[task.id] === "string") {
                return deps.isTaskType(treeInfo.type) &&
                    deps.isTaskMarkdown(String(kramdowns[task.id] || ""))
                    ? "exists"
                    : "inactive";
            }
        } catch (error) {
            if (isBlockNotFoundError(error)) {
                confirmedMissing += 1;
            }
            // 继续有限重试；已能读取的块不会因后续类型或 Markdown API 暂时失败而删除。
        }
    }

    if (sawReadableBlock) return "unknown";
    return confirmedMissing === 3 ? "missing" : "unknown";
}

export async function preserveTasksMissingFromSqlWithDeps<T extends VerifiableTaskBlock>(
    existing: T[],
    sqlTasks: T[],
    changedRootIds: string[],
    verifyTask: (task: T) => Promise<TaskBlockVerificationStatus>,
): Promise<T[]> {
    const roots = new Set(changedRootIds);
    const returnedIds = new Set(sqlTasks.map((task) => task.id));
    const missing = existing.filter((task) => roots.has(task.root_id || task.rootID || "") && !returnedIds.has(task.id));
    if (!missing.length) return [];
    const candidates = missing.slice(0, 64);
    const unchecked = missing.slice(64);
    const statuses = await Promise.all(candidates.map(async (task) => ({
        task,
        status: await verifyTask(task),
    })));
    return [
        ...statuses
            .filter(({ status }) => status !== "missing" && status !== "inactive")
            .map(({ task }) => task),
        ...unchecked,
    ];
}

export async function ensureUnindexedTaskBlockExistsWithDeps(
    id: string,
    deps: Pick<TaskBlockVerificationDeps, "checkBlockExist" | "getBlockInfo">,
): Promise<"exists" | "missing" | "unknown"> {
    let exists: unknown;
    try {
        exists = await deps.checkBlockExist(id);
    } catch {
        return "unknown";
    }
    if (exists === false) return "missing";
    if (exists !== true) return "unknown";
    try {
        const info = await deps.getBlockInfo(id);
        return typeof info?.rootID === "string" && info.rootID ? "exists" : "unknown";
    } catch (error) {
        return isBlockNotFoundError(error) ? "missing" : "unknown";
    }
}
