import { withHomepageFileMutation } from "@/utils/runtime/homepageReadScope";
/**
 * Copyright (c) 2023 frostime. All rights reserved.
 * https://github.com/frostime/sy-plugin-template-vite
 * 
 * See API Document in [API.md](https://github.com/siyuan-note/siyuan/blob/master/API.md)
 * API 文档见 [API_zh_CN.md](https://github.com/siyuan-note/siyuan/blob/master/API_zh_CN.md)
 * 
 * 【约定】
 * - 本文件是仓库中唯一允许直接调用 kernel API (/api/...) 的入口
 * - 后续新增思源 API 调用，优先在本文件补充 wrapper，组件层不要再直接 fetchSyncPost("/api/...")
 * - 所有 wrapper 统一返回口径，组件层不再处理 res.data / res.code 等原始响应结构
 * - 参考 router.go: https://github.com/siyuan-note/siyuan/blob/master/kernel/api/router.go
 */

import type { IWebSocketData } from "siyuan";
import { getSiyuanRuntimePort } from "./runtime/siyuan-runtime-port";

async function fetchSyncPost(url: string, data: unknown): Promise<IWebSocketData> {
    return await getSiyuanRuntimePort().post(url, data) as IWebSocketData;
}

function isIdLikeParameterName(name: string): boolean {
    return name === "id"
        || name === "ids"
        || /(?:ID|IDs|Id|Ids)$/.test(name)
        || /[_-]ids?$/i.test(name);
}

function safeIdDiagnosticValue(value: unknown): string {
    if (value === null) return "null";
    if (value === undefined) return "undefined";
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        return String(value).slice(0, 160);
    }
    if (Array.isArray(value)) {
        return `[${value.slice(0, 20).map((item) => safeIdDiagnosticValue(item)).join(", ")}${value.length > 20 ? ", …" : ""}]`;
    }
    return `[${typeof value}]`;
}

function collectIdParameterDiagnostics(value: unknown, path = "", depth = 0): Record<string, string> {
    if (!value || typeof value !== "object" || depth > 5) return {};
    if (Array.isArray(value)) {
        return value.reduce<Record<string, string>>((result, item, index) => ({
            ...result,
            ...collectIdParameterDiagnostics(item, `${path}[${index}]`, depth + 1),
        }), {});
    }
    const result: Record<string, string> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        const itemPath = path ? `${path}.${key}` : key;
        if (isIdLikeParameterName(key)) {
            result[itemPath] = safeIdDiagnosticValue(item);
            continue;
        }
        if (/^(content|markdown|text|html|stmt)$/i.test(key)) continue;
        Object.assign(result, collectIdParameterDiagnostics(item, itemPath, depth + 1));
    }
    return result;
}

function diagnoseInvalidIdArgument(
    url: string,
    label: string,
    data: unknown,
    response: IWebSocketData,
): void {
    if (!String(response.msg || "").includes("invalid ID argument")) return;
    console.warn("[SiyuanAPI] invalid ID argument", {
        url,
        label,
        idParameters: collectIdParameterDiagnostics(data),
    });
}

export async function request(url: string, data: any) {
    let response: IWebSocketData = await fetchSyncPost(url, data);
    diagnoseInvalidIdArgument(url, "request", data, response);
    let res = response.code === 0 ? response.data : null;
    return res;
}

export async function requestRaw(url: string, data: any): Promise<IWebSocketData> {
    const response = await fetchSyncPost(url, data);
    diagnoseInvalidIdArgument(url, "requestRaw", data, response);
    return response;
}

export interface SiyuanApiErrorOptions {
    siyuanCode: number;
    siyuanMsg?: string;
    url?: string;
    label?: string;
}

export class SiyuanApiError extends Error {
    readonly code = "siyuan_api_failed";
    readonly isApiError = true;
    readonly siyuanCode: number;
    readonly siyuanMsg?: string;
    readonly url?: string;
    readonly label?: string;

    constructor(message: string, options: SiyuanApiErrorOptions) {
        super(message);
        this.name = "SiyuanApiError";
        this.siyuanCode = options.siyuanCode;
        this.siyuanMsg = options.siyuanMsg;
        this.url = options.url;
        this.label = options.label;
    }
}

export class SiyuanInvalidArgsError extends Error {
    readonly code = "invalid_args";
    constructor(message: string) {
        super(message);
        this.name = "SiyuanInvalidArgsError";
    }
}

/**
 * Checked request wrapper for Notebrain Agent API calls.
 * Throws SiyuanApiError when response.code !== 0, so callers cannot mistake API failures for success.
 * Returns response.data when code === 0 (data may be null, which is a valid success result).
 */
export async function requestChecked(url: string, data: any, label?: string): Promise<any> {
    const response: IWebSocketData = await fetchSyncPost(url, data);
    diagnoseInvalidIdArgument(url, label || "requestChecked", data, response);
    if (response.code !== 0) {
        const prefix = label ? `[${label}] ` : "";
        const message = `${prefix}思源 API 调用失败：code=${response.code}，msg=${response.msg ?? "(无)"}`;
        throw new SiyuanApiError(message, {
            siyuanCode: response.code,
            siyuanMsg: response.msg,
            url,
            label,
        });
    }
    return response.data;
}

export const WORKSPACE_STORAGE_DIRECTORIES = ["data", "repo", "history", "temp", "conf", "other"] as const;
export interface WorkspaceStorageData {
    totalSize: number;
    assetsSize: number;
    calculatedAt: number;
    directories: Array<{ name: typeof WORKSPACE_STORAGE_DIRECTORIES[number]; size: number }>;
}
export class WorkspaceStorageReadError extends Error {
    constructor(readonly kind: "permission" | "connection" | "response" | "timeout" | "unsupported", readonly httpStatus?: number, readonly siyuanCode?: number) {
        super(`Workspace storage read failed: ${kind}`);
        this.name = "WorkspaceStorageReadError";
    }
}

export function parseWorkspaceStorageData(input: unknown): WorkspaceStorageData {
    const value = input as WorkspaceStorageData;
    const validSize = (size: unknown) => typeof size === "number" && Number.isSafeInteger(size) && size >= 0;
    if (!value || typeof value !== "object" || Array.isArray(value)
        || !validSize(value.totalSize) || !validSize(value.assetsSize) || !validSize(value.calculatedAt)
        || !Number.isFinite(new Date(value.calculatedAt).getTime())
        || !Array.isArray(value.directories) || value.directories.length !== WORKSPACE_STORAGE_DIRECTORIES.length
        || value.directories.some((entry, index) => !entry || entry.name !== WORKSPACE_STORAGE_DIRECTORIES[index] || !validSize(entry.size))
        || value.directories.reduce((sum, entry) => sum + entry.size, 0) !== value.totalSize
        || value.assetsSize > value.directories[0].size) {
        throw new WorkspaceStorageReadError("response");
    }
    return value;
}

/** Manual, read-only scan of the connected Kernel; no result is persisted. */
export async function getWorkspaceStorageChecked(signal?: AbortSignal): Promise<WorkspaceStorageData> {
    const url = "/api/system/getWorkspaceStorage";
    const controller = new AbortController();
    let timedOut = false;
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    // The official scan has a two-minute limit; allow additional transport time.
    const timer = globalThis.setTimeout(() => { timedOut = true; controller.abort(); }, 150_000);
    try {
        // SDK fetchSyncPost discards HTTP status and tries JSON on an empty 403 body.
        const response = await fetch(url, { method: "POST", credentials: "same-origin", signal: controller.signal });
        let envelope: any;
        try { envelope = await response.json(); }
        catch (error) {
            if (controller.signal.aborted) throw error;
            if (response.ok) throw new WorkspaceStorageReadError("response");
        }
        if (response.status === 401 || response.status === 403) {
            throw new WorkspaceStorageReadError("permission", response.status, envelope?.code);
        }
        if (response.status === 404 || response.status === 405) throw new WorkspaceStorageReadError("unsupported", response.status, envelope?.code);
        if (envelope && Number.isInteger(envelope.code) && envelope.code !== 0) {
            throw new SiyuanApiError(`工作空间统计 API 失败：code=${envelope.code}`, {
                siyuanCode: envelope.code, siyuanMsg: envelope.msg, url, label: "getWorkspaceStorage",
            });
        }
        if (!response.ok) throw new WorkspaceStorageReadError("connection", response.status);
        if (!envelope || typeof envelope !== "object" || Array.isArray(envelope) || envelope.code !== 0
            || (envelope.msg !== undefined && typeof envelope.msg !== "string")) throw new WorkspaceStorageReadError("response");
        return parseWorkspaceStorageData(envelope.data);
    } catch (error) {
        if (timedOut) throw new WorkspaceStorageReadError("timeout");
        if (signal?.aborted || error instanceof WorkspaceStorageReadError || error instanceof SiyuanApiError) throw error;
        throw new WorkspaceStorageReadError("connection");
    } finally {
        globalThis.clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
    }
}

export interface SiyuanCloudIdentity {
    userId: string;
    userName: string;
    source: "getCloudUser" | "window.siyuan.user" | "none";
}

function normalizeIdentityValue(value: unknown): string {
    if (value === null || value === undefined) {
        return "";
    }
    return String(value).trim();
}

function readIdentityFromObject(value: unknown): Pick<SiyuanCloudIdentity, "userId" | "userName"> {
    if (!value || typeof value !== "object") {
        return { userId: "", userName: "" };
    }

    const data = value as Record<string, any>;
    return {
        userId: normalizeIdentityValue(data.userId ?? data.id),
        userName: normalizeIdentityValue(data.userName ?? data.name),
    };
}

function readCloudIdentityFromResponse(data: unknown): Pick<SiyuanCloudIdentity, "userId" | "userName"> {
    const candidates = [
        data,
        (data as any)?.user,
        (data as any)?.cloudUser,
        (data as any)?.account,
        (data as any)?.data,
        (data as any)?.data?.user,
        (data as any)?.data?.cloudUser,
    ];

    for (const candidate of candidates) {
        const identity = readIdentityFromObject(candidate);
        if (identity.userId) {
            return identity;
        }
    }

    return { userId: "", userName: "" };
}

function readWindowSiyuanIdentity(): Pick<SiyuanCloudIdentity, "userId" | "userName"> {
    const user = (globalThis as typeof globalThis & { siyuan?: { user?: unknown } }).siyuan?.user;
    return readIdentityFromObject(user);
}

export async function getSiyuanCloudIdentity(): Promise<SiyuanCloudIdentity> {
    try {
        let timer: ReturnType<typeof globalThis.setTimeout> | undefined;
        const response = await Promise.race([
            requestRaw("/api/setting/getCloudUser", {}),
            new Promise<never>((_, reject) => {
                timer = globalThis.setTimeout(() => reject(new Error("getCloudUser timeout")), 5000);
            }),
        ]).finally(() => {
            if (timer !== undefined) globalThis.clearTimeout(timer);
        });
        if (response?.code === 0) {
            const identity = readCloudIdentityFromResponse(response.data);
            if (identity.userId) {
                return {
                    ...identity,
                    source: "getCloudUser",
                };
            }
        }
    } catch (error) {
        console.warn("[Homepage] getCloudUser failed, fallback to window.siyuan.user:", error);
    }

    const fallbackIdentity = readWindowSiyuanIdentity();
    if (fallbackIdentity.userId) {
        return {
            ...fallbackIdentity,
            source: "window.siyuan.user",
        };
    }

    return {
        userId: "",
        userName: "",
        source: "none",
    };
}

// ========================================
// 思源系统配置（基于本地API实测）
// ========================================

/** 实测 /api/system/getConf 返回的 system 字段结构。思源官方不提供 arch 字段。 */
export interface SiyuanSystemConfig {
    /** 设备唯一标识（UUID），如 "96c76c9c-a969-488f-a8b1-f923c556da42" */
    id: string;
    /** 设备名称（主机名），如 "DESKTOP-NFR7FE7" */
    name: string;
    /** 内核版本，如 "3.7.3" */
    kernelVersion: string;
    /** 操作系统，如 "windows" | "linux" | "darwin" | "android" | "ios" */
    os: string;
    /** 操作系统详细描述，如 "Microsoft Windows 10 Pro" */
    osPlatform: string;
    /** 容器类型，如 "std" | "docker" */
    container: string;
    /** 是否为 Microsoft Store 版 */
    isMicrosoftStore: boolean;
    /** 是否为 Insider 版 */
    isInsider: boolean;
}

let siyuanSystemConfigCache: SiyuanSystemConfig | null = null;
let siyuanSystemConfigInitPromise: Promise<SiyuanSystemConfig> | null = null;

/**
 * 读取思源系统配置。
 * 优先从已初始化的 SiYuan runtime config 同步读取；
 * 不可用时通过项目统一 requestChecked 调用 API 一次。
 * 同一个初始化 Promise 被缓存，禁止各模块重复请求。
 * 初始化失败后清空缓存，允许下一次明确操作重新尝试。
 */
export async function getSiyuanSystemConfig(): Promise<SiyuanSystemConfig> {
    if (siyuanSystemConfigCache) return siyuanSystemConfigCache;
    if (siyuanSystemConfigInitPromise) return siyuanSystemConfigInitPromise;

    siyuanSystemConfigInitPromise = (async () => {
        try {
            // 优先从已初始化的全局配置同步读取。
            const rawValue = (globalThis as typeof globalThis & { siyuan?: { config?: { system?: unknown } } }).siyuan?.config?.system;
            const raw = rawValue !== null && typeof rawValue === "object"
                ? rawValue as Partial<SiyuanSystemConfig>
                : null;
            if (raw && typeof raw.id === "string" && raw.id) {
                siyuanSystemConfigCache = {
                    id: String(raw.id).trim(),
                    name: typeof raw.name === "string" ? String(raw.name).trim() : "",
                    kernelVersion: typeof raw.kernelVersion === "string" ? String(raw.kernelVersion).trim() : "",
                    os: typeof raw.os === "string" ? String(raw.os).trim() : "",
                    osPlatform: typeof raw.osPlatform === "string" ? String(raw.osPlatform).trim() : "",
                    container: typeof raw.container === "string" ? String(raw.container).trim() : "",
                    isMicrosoftStore: Boolean(raw.isMicrosoftStore),
                    isInsider: Boolean(raw.isInsider),
                };
                return siyuanSystemConfigCache;
            }

            // API 回退读取。
            const data = await requestChecked("/api/system/getConf", {}, "getSiyuanSystemConfig");
            const system = data?.conf?.system;
            if (!system || typeof system.id !== "string" || !system.id) {
                throw new Error("API 返回的 system.id 缺失或无效");
            }
            siyuanSystemConfigCache = {
                id: String(system.id).trim(),
                name: typeof system.name === "string" ? String(system.name).trim() : "",
                kernelVersion: typeof system.kernelVersion === "string" ? String(system.kernelVersion).trim() : "",
                os: typeof system.os === "string" ? String(system.os).trim() : "",
                osPlatform: typeof system.osPlatform === "string" ? String(system.osPlatform).trim() : "",
                container: typeof system.container === "string" ? String(system.container).trim() : "",
                isMicrosoftStore: Boolean(system.isMicrosoftStore),
                isInsider: Boolean(system.isInsider),
            };
            return siyuanSystemConfigCache;
        } catch (error) {
            // 失败后清空缓存，允许下一次调用重新尝试。
            siyuanSystemConfigCache = null;
            siyuanSystemConfigInitPromise = null;
            throw error;
        }
    })();

    return siyuanSystemConfigInitPromise;
}

/** 清空系统配置缓存（仅在需要强制刷新时使用）。 */
export function clearSiyuanSystemConfigCache(): void {
    siyuanSystemConfigCache = null;
    siyuanSystemConfigInitPromise = null;
}


// **************************************** Noteboook ****************************************

let lsNotebooksInFlight: Promise<IReslsNotebooks> | null = null;

/**
 * 获取所有笔记本列表。使用原生 fetch 而非 fetchSyncPost，
 * 避免触发 siyuan 运行时 common.js 中的 fileTree 访问异常。
 * 同一时间只允许一个 in-flight 请求。
 */
export async function lsNotebooks(): Promise<IReslsNotebooks> {
    if (lsNotebooksInFlight) return lsNotebooksInFlight;

    lsNotebooksInFlight = (async () => {
        try {
            const response = await fetch("/api/notebook/lsNotebooks", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: "{}",
            });

            if (!response.ok) {
                throw new Error(
                    `[lsNotebooks] HTTP ${response.status}: ${response.statusText}`,
                );
            }

            const contentType = response.headers.get("content-type") || "";
            if (!contentType.includes("application/json")) {
                throw new Error(
                    `[lsNotebooks] 非 JSON 响应: ${contentType}`,
                );
            }

            let body: any;
            try {
                body = await response.json();
            } catch {
                throw new Error("[lsNotebooks] 响应体 JSON 解析失败");
            }

            if (body.code !== 0) {
                throw new Error(
                    `[lsNotebooks] API 错误: code=${body.code}, msg=${body.msg ?? "(无)"}`,
                );
            }

            if (!body.data || !Array.isArray(body.data.notebooks)) {
                throw new Error(
                    `[lsNotebooks] 响应 data.notebooks 缺失或不是数组: ${JSON.stringify(body.data ?? null).slice(0, 120)}`,
                );
            }

            return { notebooks: body.data.notebooks as Notebook[] };
        } finally {
            lsNotebooksInFlight = null;
        }
    })();

    return lsNotebooksInFlight;
}


export async function openNotebook(notebook: NotebookId) {
    let url = '/api/notebook/openNotebook';
    return request(url, { notebook: notebook });
}


export async function closeNotebook(notebook: NotebookId) {
    let url = '/api/notebook/closeNotebook';
    return request(url, { notebook: notebook });
}


export async function renameNotebook(notebook: NotebookId, name: string) {
    let url = '/api/notebook/renameNotebook';
    return request(url, { notebook: notebook, name: name });
}


export async function createNotebook(name: string): Promise<{ notebook: Notebook } | null> {
    let url = '/api/notebook/createNotebook';
    return request(url, { name: name });
}


export async function removeNotebook(notebook: NotebookId) {
    let url = '/api/notebook/removeNotebook';
    return request(url, { notebook: notebook });
}


export async function getNotebookConf(notebook: NotebookId): Promise<IResGetNotebookConf> {
    let data = { notebook: notebook };
    let url = '/api/notebook/getNotebookConf';
    return request(url, data);
}


export async function setNotebookConf(notebook: NotebookId, conf: NotebookConf): Promise<NotebookConf> {
    let data = { notebook: notebook, conf: conf };
    let url = '/api/notebook/setNotebookConf';
    return request(url, data);
}


// **************************************** File Tree ****************************************
function summarizeSafeApiData(value: unknown): string {
    if (value === null) return "null";
    if (value === undefined) return "undefined";
    if (typeof value === "string") return `string(length=${value.length})`;
    if (typeof value === "number" || typeof value === "boolean") return typeof value;
    if (Array.isArray(value)) return `array(length=${value.length})`;
    if (typeof value === "object") {
        const keys = Object.keys(value as Record<string, unknown>).slice(0, 8);
        return `object(keys=${keys.join(",") || "none"})`;
    }
    return typeof value;
}

export async function createDocWithMd(notebook: NotebookId, path: string, markdown: string): Promise<DocumentId> {
    let data = {
        notebook: notebook,
        path: path,
        markdown: markdown,
    };
    let url = '/api/filetree/createDocWithMd';
    const response = await requestRaw(url, data);
    if (response.code !== 0) {
        throw new SiyuanApiError(`[createDocWithMd] 思源 API 调用失败：code=${response.code}，msg=${response.msg ?? "(无)"}`, { siyuanCode: response.code, siyuanMsg: response.msg, url, label: "createDocWithMd" });
    }
    if (typeof response.data !== "string" || response.data.trim() === "") {
        throw new SiyuanApiError(`[createDocWithMd] 接口成功但 data 不是有效文档 ID：received=${summarizeSafeApiData(response.data)}`, { siyuanCode: 0, url, label: "createDocWithMd" });
    }
    return response.data.trim();
}

export async function createDailyNote(notebook: string, app: string): Promise<any> {
    return request("/api/filetree/createDailyNote", { notebook, app });
}


export async function renameDoc(notebook: NotebookId, path: string, title: string): Promise<null> {
    let data = {
        notebook: notebook,
        path: path,
        title: title
    };
    let url = '/api/filetree/renameDoc';
    const response = await requestRaw(url, data);
    if (response.code !== 0) {
        throw new Error(response.msg || 'renameDoc failed');
    }
    return null;
}

export async function renameDocByID(id: DocumentId, title: string): Promise<null> {
    let data = {
        id: id,
        title: title
    };
    let url = '/api/filetree/renameDocByID';
    const response = await requestRaw(url, data);
    if (response.code !== 0) {
        throw new Error(response.msg || 'renameDocByID failed');
    }
    return null;
}


export async function removeDoc(notebook: NotebookId, path: string): Promise<null> {
    let data = {
        notebook: notebook,
        path: path,
    };
    let url = '/api/filetree/removeDoc';
    const response = await requestRaw(url, data);
    if (response.code !== 0) {
        throw new Error(response.msg || 'removeDoc failed');
    }
    return null;
}

export async function removeDocByID(id: DocumentId): Promise<null> {
    let data = {
        id: id,
    };
    let url = '/api/filetree/removeDocByID';
    const response = await requestRaw(url, data);
    if (response.code !== 0) {
        throw new Error(response.msg || 'removeDocByID failed');
    }
    return null;
}


export async function moveDocs(fromPaths: string[], toNotebook: NotebookId, toPath: string) {
    let data = {
        fromPaths: fromPaths,
        toNotebook: toNotebook,
        toPath: toPath
    };
    let url = '/api/filetree/moveDocs';
    return request(url, data);
}


export async function getHPathByPath(notebook: NotebookId, path: string): Promise<string> {
    let data = {
        notebook: notebook,
        path: path
    };
    let url = '/api/filetree/getHPathByPath';
    return request(url, data);
}


export async function getHPathByID(id: BlockId): Promise<string> {
    let data = {
        id: id
    };
    let url = '/api/filetree/getHPathByID';
    return request(url, data);
}


export async function getIDsByHPath(notebook: NotebookId, path: string): Promise<BlockId[]> {
    let data = {
        notebook: notebook,
        path: path
    };
    let url = '/api/filetree/getIDsByHPath';
    return request(url, data);
}

export async function listDocsByPath(notebook: NotebookId, path: string): Promise<IResListDocsByPath> {
    let data = {
        notebook: notebook,
        path: path,
    };
    let url = '/api/filetree/listDocsByPath';
    return request(url, data);
}

// **************************************** Asset Files ****************************************

export async function upload(assetsDirPath: string, files: any[]): Promise<IResUpload> {
    let form = new FormData();
    form.append('assetsDirPath', assetsDirPath);
    for (let file of files) {
        form.append('file[]', file);
    }
    let url = '/api/asset/upload';
    return request(url, form);
}

// **************************************** Block ****************************************
type DataType = "markdown" | "dom";
export async function insertBlock(
    dataType: DataType, data: string,
    nextID?: BlockId, previousID?: BlockId, parentID?: BlockId
): Promise<IResdoOperations[]> {
    let payload = {
        dataType: dataType,
        data: data,
        nextID: nextID,
        previousID: previousID,
        parentID: parentID
    }
    let url = '/api/block/insertBlock';
    return request(url, payload);
}


export async function prependBlock(dataType: DataType, data: string, parentID: BlockId | DocumentId): Promise<IResdoOperations[]> {
    let payload = {
        dataType: dataType,
        data: data,
        parentID: parentID
    }
    let url = '/api/block/prependBlock';
    return request(url, payload);
}


export async function appendBlock(dataType: DataType, data: string, parentID: BlockId | DocumentId): Promise<IResdoOperations[]> {
    let payload = {
        dataType: dataType,
        data: data,
        parentID: parentID
    }
    let url = '/api/block/appendBlock';
    return request(url, payload);
}


export async function updateBlock(dataType: DataType, data: string, id: BlockId): Promise<IResdoOperations[]> {
    let payload = {
        dataType: dataType,
        data: data,
        id: id
    }
    let url = '/api/block/updateBlock';
    return request(url, payload);
}


export async function deleteBlock(id: BlockId): Promise<IResdoOperations[]> {
    let data = {
        id: id
    }
    let url = '/api/block/deleteBlock';
    return request(url, data);
}


export async function moveBlock(id: BlockId, previousID?: PreviousID, parentID?: ParentID): Promise<IResdoOperations[]> {
    let data = {
        id: id,
        previousID: previousID,
        parentID: parentID
    }
    let url = '/api/block/moveBlock';
    return request(url, data);
}

/**
 * moveBlock 专用 raw wrapper，返回完整 IWebSocketData。
 * /api/block/moveBlock 成功时 data 可能为 null，
 * 旧 request() 口径会把 code=0+data=null 误判为失败。
 */
export async function moveBlockRaw(id: BlockId, previousID?: PreviousID, parentID?: ParentID): Promise<IWebSocketData> {
    let data = {
        id: id,
        previousID: previousID,
        parentID: parentID
    };
    return requestRaw('/api/block/moveBlock', data);
}

// **************************************** Checked Block Wrappers ****************************************
// Throws Error when response.code !== 0, so callers cannot mistake API failures for success.

export async function insertBlockChecked(
    dataType: DataType, data: string,
    nextID?: BlockId, previousID?: BlockId, parentID?: BlockId
): Promise<IResdoOperations[]> {
    let payload = { dataType, data, nextID, previousID, parentID };
    return requestChecked('/api/block/insertBlock', payload, 'insertBlock');
}

export async function appendBlockChecked(dataType: DataType, data: string, parentID: BlockId | DocumentId): Promise<IResdoOperations[]> {
    return requestChecked('/api/block/appendBlock', { dataType, data, parentID }, 'appendBlock');
}

export async function updateBlockChecked(dataType: DataType, data: string, id: BlockId): Promise<IResdoOperations[]> {
    return requestChecked('/api/block/updateBlock', { dataType, data, id }, 'updateBlock');
}

export async function deleteBlockChecked(id: BlockId): Promise<IResdoOperations[]> {
    return requestChecked('/api/block/deleteBlock', { id }, 'deleteBlock');
}

export async function moveBlockChecked(id: BlockId, previousID?: PreviousID, parentID?: ParentID): Promise<IResdoOperations[]> {
    return requestChecked('/api/block/moveBlock', { id, previousID, parentID }, 'moveBlock');
}

export async function foldBlock(id: BlockId) {
    let data = {
        id: id
    }
    let url = '/api/block/foldBlock';
    return request(url, data);
}


export async function unfoldBlock(id: BlockId) {
    let data = {
        id: id
    }
    let url = '/api/block/unfoldBlock';
    return request(url, data);
}


export async function getBlockKramdown(id: BlockId): Promise<IResGetBlockKramdown> {
    let data = {
        id: id
    }
    let url = '/api/block/getBlockKramdown';
    return request(url, data);
}


export async function getChildBlocks(id: BlockId): Promise<IResGetChildBlock[]> {
    let data = {
        id: id
    }
    let url = '/api/block/getChildBlocks';
    return request(url, data);
}

export async function transferBlockRef(fromID: BlockId, toID: BlockId, refIDs: BlockId[]) {
    let data = {
        fromID: fromID,
        toID: toID,
        refIDs: refIDs
    }
    let url = '/api/block/transferBlockRef';
    return request(url, data);
}

// **************************************** Attributes ****************************************
export async function setBlockAttrs(id: BlockId, attrs: { [key: string]: string }) {
    let data = {
        id: id,
        attrs: attrs
    }
    let url = '/api/attr/setBlockAttrs';
    return request(url, data);
}

export async function setBlockAttrsChecked(id: BlockId, attrs: { [key: string]: string }): Promise<void> {
    await requestChecked('/api/attr/setBlockAttrs', { id, attrs }, 'setBlockAttrs');
}


export async function getBlockAttrs(id: BlockId): Promise<{ [key: string]: string }> {
    let data = {
        id: id
    }
    let url = '/api/attr/getBlockAttrs';
    return request(url, data);
}

// **************************************** SQL ****************************************

export async function sql(sql: string): Promise<any[]> {
    let sqldata = {
        stmt: sql,
    };
    let url = '/api/query/sql';
    return request(url, sqldata);
}

export async function getBlockByID(blockId: string): Promise<Block> {
    let sqlScript = `select * from blocks where id ='${blockId}'`;
    let data = await sql(sqlScript);
    return data[0];
}

export async function flushTransaction(): Promise<null> {
    const url = '/api/sqlite/flushTransaction';
    const response = await requestRaw(url, {});
    if (response.code !== 0) {
        throw new Error(response.msg || 'flushTransaction failed');
    }
    return null;
}

// **************************************** Search ****************************************

export interface FullTextSearchBlockResult {
    id: string;
    rootID: string;
    box: string;
    path: string;
    hPath?: string;
    type: string;
    content: string;
    score?: number;
}

export interface FullTextSearchBlockOptions {
    page?: number;
    pageSize?: number;
    method?: number;
    orderBy?: number;
    groupBy?: number;
    types?: Record<string, boolean>;
    subTypes?: Record<string, boolean>;
    paths?: string[];
}

export interface FullTextSearchResponse {
    blocks: FullTextSearchBlockResult[];
    matchCount?: number;
    docCount?: number;
    matchedBlockCount?: number;
    matchedRootCount?: number;
    pageCount?: number;
    docMode?: boolean;
}

function normalizeSearchPage(page: number | undefined): number {
    if (!Number.isFinite(page) || (page ?? 0) <= 0) {
        return 1;
    }
    return Math.floor(page as number);
}

export async function fullTextSearchBlock(
    query: string,
    pageOrOptions: number | FullTextSearchBlockOptions = 1,
): Promise<FullTextSearchResponse | null> {
    const options: FullTextSearchBlockOptions =
        typeof pageOrOptions === "number" ? { page: pageOrOptions } : pageOrOptions;

    if (options.method === 2) {
        throw new Error("fullTextSearchBlock 禁止使用 method=2 SQL 模式");
    }

    const data: Record<string, unknown> = {
        query: query,
        page: normalizeSearchPage(options.page),
    };
    if (typeof options.pageSize === "number") data.pageSize = options.pageSize;
    if (typeof options.method === "number") data.method = options.method;
    if (typeof options.orderBy === "number") data.orderBy = options.orderBy;
    if (typeof options.groupBy === "number") data.groupBy = options.groupBy;
    if (options.types) data.types = options.types;
    if (options.subTypes) data.subTypes = options.subTypes;
    if (options.paths) data.paths = options.paths;
    const url = '/api/search/fullTextSearchBlock';
    return request(url, data);
}

// **************************************** References ****************************************

export interface GetBacklinkPayload {
    id: string;
    k?: string;
    mk?: string;
    beforeLen?: number;
    containChildren?: boolean;
}

export async function getBacklink(payload: GetBacklinkPayload): Promise<any> {
    return request('/api/ref/getBacklink', payload);
}

// **************************************** Template ****************************************

export async function render(id: DocumentId, path: string): Promise<IResGetTemplates> {
    let data = {
        id: id,
        path: path
    }
    let url = '/api/template/render';
    return request(url, data);
}


export async function renderSprig(template: string): Promise<string> {
    let url = '/api/template/renderSprig';
    return request(url, { template: template });
}

// **************************************** File ****************************************

export async function getFile(path: string): Promise<any> {
    const port = getSiyuanRuntimePort();
    if (!port.getFile) throw new Error("当前运行时不支持读取工作区文件。");
    return await port.getFile(path);
}


/**
 * fetchPost will secretly convert data into json, this func merely return Blob
 * @param endpoint 
 * @returns 
 */
export const getFileBlob = async (path: string): Promise<Blob | null> => {
    const endpoint = '/api/file/getFile'
    let response = await fetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
            path: path
        })
    });
    if (!response.ok) {
        return null;
    }
    let data = await response.blob();
    return data;
}


export async function putFile(path: string, isDir: boolean, file: any) {
    return withHomepageFileMutation([path], async () => {
        const runtime = getSiyuanRuntimePort();
        if (runtime.putFile) {
            const response = await runtime.putFile(path, isDir, file);
            return response.code === 0 ? response.data : null;
        }
        let form = new FormData();
        form.append('path', path);
        form.append('isDir', isDir.toString());
        // Copyright (c) 2023, terwer.
        // https://github.com/terwer/siyuan-plugin-importer/blob/v1.4.1/src/api/kernel-api.ts
        // 思源内核通过 millisecond2Time 解析 modTime，必须传 Unix 毫秒时间戳。
        // 传秒会把 2026 年的文件错误写成 1970 年，导致多设备同步无法可靠判断新旧。
        form.append('modTime', Date.now().toString());
        form.append('file', file);
        let url = '/api/file/putFile';
        return request(url, form);
    });
}

export async function removeFile(path: string) {
    return withHomepageFileMutation([path], async () => {
        let data = {
            path: path
        }
        let url = '/api/file/removeFile';
        return request(url, data);
    });
}



export async function readDir(path: string): Promise<IResReadDir[] | null> {
    let data = {
        path: path
    }
    let url = '/api/file/readDir';
    return request(url, data);
}


// **************************************** Export ****************************************

export async function exportMdContent(id: DocumentId): Promise<IResExportMdContent> {
    let data = {
        id: id
    }
    let url = '/api/export/exportMdContent';
    return request(url, data);
}

export async function exportResources(paths: string[], name: string): Promise<IResExportResources> {
    let data = {
        paths: paths,
        name: name
    }
    let url = '/api/export/exportResources';
    return request(url, data);
}

// **************************************** Convert ****************************************

export type PandocArgs = string;
export async function pandoc(args: PandocArgs[]) {
    let data = {
        args: args
    }
    let url = '/api/convert/pandoc';
    return request(url, data);
}

// **************************************** Notification ****************************************

// /api/notification/pushMsg
// {
//     "msg": "test",
//     "timeout": 7000
//   }
export async function pushMsg(msg: string, timeout: number = 7000) {
    let payload = {
        msg: msg,
        timeout: timeout
    };
    let url = "/api/notification/pushMsg";
    return request(url, payload);
}

export async function pushErrMsg(msg: string, timeout: number = 7000) {
    let payload = {
        msg: msg,
        timeout: timeout
    };
    let url = "/api/notification/pushErrMsg";
    return request(url, payload);
}

export async function pushMsgChecked(msg: string, timeout: number = 7000): Promise<void> {
    await requestChecked("/api/notification/pushMsg", { msg, timeout }, "pushMsg");
}

export async function pushErrMsgChecked(msg: string, timeout: number = 7000): Promise<void> {
    await requestChecked("/api/notification/pushErrMsg", { msg, timeout }, "pushErrMsg");
}

export function isInMobileApp(): boolean {
    const runtime = globalThis as typeof globalThis & {
        siyuan?: { config?: { system?: { container?: unknown } } };
        JSHarmony?: unknown;
    };
    const container = String(runtime.siyuan?.config?.system?.container ?? "").toLowerCase();
    if (container === "harmony" || Boolean(runtime.JSHarmony)) return true;
    try {
        return Boolean(
            getSiyuanRuntimePort().platform?.isInAndroid?.()
            || getSiyuanRuntimePort().platform?.isInIOS?.()
            || getSiyuanRuntimePort().platform?.isHuawei?.()
        );
    } catch {
        return false;
    }
}

export interface MobileLocalNotificationParams {
    channel: string;
    title: string;
    body: string;
    scheduledAt?: string;
    delayInSeconds?: number;
    timeoutType?: "default" | "never";
}

export async function sendMobileLocalNotification(params: MobileLocalNotificationParams): Promise<number> {
    if (!isInMobileApp()) {
        throw new Error("当前环境不是思源原生移动应用，无法发送系统通知。");
    }
    let delayInSeconds = params.delayInSeconds;
    if (params.scheduledAt !== undefined) {
        const scheduledAt = new Date(params.scheduledAt);
        if (Number.isNaN(scheduledAt.getTime())) {
            throw new Error("移动通知计划时间无效。");
        }
        delayInSeconds = Math.max(0, Math.ceil((scheduledAt.getTime() - Date.now()) / 1000));
    }
    if (delayInSeconds !== undefined && (!Number.isFinite(delayInSeconds) || delayInSeconds < 0)) {
        throw new Error("移动通知延迟时间无效。");
    }
    const sendNotification = getSiyuanRuntimePort().platform?.sendNotification;
    if (!sendNotification) throw new Error("当前运行时不支持移动系统通知。");
    const notificationId = await sendNotification({
        channel: params.channel,
        title: params.title,
        body: params.body,
        delayInSeconds: delayInSeconds === undefined ? 0 : Math.round(delayInSeconds),
        timeoutType: params.timeoutType ?? "default",
    });
    if (!Number.isFinite(notificationId)) {
        throw new Error("移动通知接口未返回有效通知 ID。");
    }
    return notificationId;
}

export function cancelMobileLocalNotification(id: number): void {
    if (!Number.isFinite(id)) throw new Error("移动通知 ID 无效。");
    const cancelNotification = getSiyuanRuntimePort().platform?.cancelNotification;
    if (!cancelNotification) throw new Error("当前运行时不支持取消移动系统通知。");
    cancelNotification(id);
}

// **************************************** Network ****************************************
export interface HttpProxyTextResponse {
    status: number;
    body: string;
    bodyEncoding: "text";
    contentType: string;
    headers: Record<string, string>;
    url: string;
}

function encodeBase64Url(value: string): string {
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function httpProxyGetText(
    url: string,
    headers: Record<string, string> = {},
    timeoutMs: number = 7000,
    signal?: AbortSignal,
): Promise<HttpProxyTextResponse> {
    const proxyHeaders = Object.fromEntries(
        Object.entries(headers).map(([name, value]) => [name, [value]]),
    );
    const params = new URLSearchParams({
        u: encodeBase64Url(url),
        h: encodeBase64Url(JSON.stringify(proxyHeaders)),
        t: `${Math.max(1, Math.ceil(timeoutMs / 1000))}s`,
    });
    const response = await fetch(`/api/network/proxy?${params.toString()}`, { method: "GET", signal });
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, name) => { responseHeaders[name] = value; });
    return {
        status: response.status,
        body: await response.text(),
        bodyEncoding: "text",
        contentType: response.headers.get("Siyuan-Proxy-Content-Type")
            ?? response.headers.get("content-type")
            ?? "",
        headers: responseHeaders,
        url,
    };
}

export async function forwardProxy(
    url: string, method: string = 'GET', payload: any = {},
    headers: any[] = [], timeout: number = 7000, contentType: string = "text/html",
    payloadEncoding?: string, responseEncoding?: string, redirect?: boolean
): Promise<IResForwardProxy> {
    let data: any = {
        url: url,
        method: method,
        timeout: timeout,
        contentType: contentType,
        headers: headers,
        payload: payload
    };
    if (payloadEncoding) {
        data.payloadEncoding = payloadEncoding;
    }
    if (responseEncoding) {
        data.responseEncoding = responseEncoding;
    }
    if (typeof redirect === "boolean") {
        data.redirect = redirect;
    }
    let url1 = '/api/network/forwardProxy';
    return request(url1, data);
}

/**
 * Raw forwardProxy wrapper — returns the full IWebSocketData response.
 * Caller must check response.code and response.data itself.
 */
export async function forwardProxyRaw(
    url: string, method: string = 'GET', payload: any = {},
    headers: any[] = [], timeout: number = 7000, contentType: string = "text/html",
    payloadEncoding?: string, responseEncoding?: string, redirect?: boolean
): Promise<IWebSocketData> {
    let data: any = {
        url: url,
        method: method,
        timeout: timeout,
        contentType: contentType,
        headers: headers,
        payload: payload
    };
    if (payloadEncoding) {
        data.payloadEncoding = payloadEncoding;
    }
    if (responseEncoding) {
        data.responseEncoding = responseEncoding;
    }
    if (typeof redirect === "boolean") {
        data.redirect = redirect;
    }
    return requestRaw('/api/network/forwardProxy', data);
}

/**
 * Checked forwardProxy wrapper for Notebrain web_fetch tools.
 * Throws a structured Error when the kernel proxy call fails or returns empty data,
 * so callers cannot mistake API failures for success and cannot crash on null.
 */
export async function forwardProxyChecked(
    url: string, method: string = 'GET', payload: any = {},
    headers: any[] = [], timeout: number = 7000, contentType: string = "text/html",
    payloadEncoding?: string, responseEncoding?: string, redirect?: boolean
): Promise<IResForwardProxy> {
    const response = await forwardProxyRaw(
        url, method, payload, headers, timeout, contentType, payloadEncoding, responseEncoding, redirect
    );
    if (response.code !== 0) {
        const error: Error & { code?: string; siyuanCode?: number } = new Error(
            response.msg ? `思源 forwardProxy 调用失败：${response.msg}` : "思源 forwardProxy 调用失败"
        ) as Error & { code?: string; siyuanCode?: number };
        error.code = "proxy_request_failed";
        error.siyuanCode = response.code;
        throw error;
    }
    if (!response.data) {
        const error: Error & { code?: string } = new Error("思源 forwardProxy 返回空响应体。") as Error & { code?: string };
        error.code = "proxy_empty_response";
        throw error;
    }
    return response.data as IResForwardProxy;
}

// endpoint: /api/network/forwardProxy (图片专用封装)
// 返回口径: 直接返回 data:image/...;base64,... 字符串
export async function getImageAsBase64(url: string, timeout: number = 10000): Promise<string | null> {
    try {
        let referer = "";
        try {
            const parsed = new URL(url);
            referer = parsed.origin + "/";
        } catch {
            // URL 解析失败，不中断流程
        }

        const headersObj: { [key: string]: string } = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        };
        if (referer) {
            headersObj['Referer'] = referer;
        }

        const res = await forwardProxy(
            url,
            'GET',
            {},
            [headersObj],
            timeout,
            'application/octet-stream',
            'text',
            'base64'
        );

        if (!res || !res.body) {
            console.warn('getImageAsBase64: 响应为空或 body 为空', url);
            return null;
        }

        if (typeof res.status === 'number' && (res.status < 200 || res.status >= 300)) {
            console.warn('getImageAsBase64: 非 2xx 状态码', res.status, url);
            return null;
        }

        // 已经是 data URL，直接返回
        if (res.body.startsWith('data:image/')) {
            return res.body;
        }

        // 检查编码，如果不是 base64 则拒绝
        if (res.bodyEncoding && res.bodyEncoding !== 'base64' && res.bodyEncoding !== 'base64-std') {
            console.warn('getImageAsBase64: 非 base64 编码', res.bodyEncoding, url);
            return null;
        }

        // 提取 content-type
        let contentType = 'image/png';
        if (res.contentType) {
            contentType = res.contentType.split(';')[0].trim();
        } else if (res.headers) {
            const ct = res.headers['content-type'] || res.headers['Content-Type'] || '';
            if (ct) {
                contentType = ct.split(';')[0].trim();
            }
        }

        // 如果不是 image/* 类型，fallback 到 image/png
        if (!contentType.startsWith('image/')) {
            if (contentType === 'application/octet-stream') {
                contentType = 'image/png';
            } else {
                console.warn('getImageAsBase64: 非图片 content-type', contentType, url);
                return null;
            }
        }

        // 清理空白字符
        const cleanBody = res.body.replace(/\s/g, '');

        return `data:${contentType};base64,${cleanBody}`;
    } catch (error) {
        console.warn('getImageAsBase64: 异常', error);
        return null;
    }
}


// **************************************** System ****************************************

export async function bootProgress(): Promise<IResBootProgress> {
    return request('/api/system/bootProgress', {});
}


export async function version(): Promise<string> {
    return request('/api/system/version', {});
}


export async function currentTime(): Promise<number> {
    return request('/api/system/currentTime', {});
}


// **************************************** Tag ****************************************
// endpoint: /api/tag/getTag
// 返回口径: 直接返回 Tag[] 数组，无需再取 res.data

export interface Tag {
    name?: string;
    label: string;
    children?: Tag[];
    type?: string;
    depth?: number;
    count: number;
}

export interface GetTagPayload {
    sort?: number;
    ignoreMaxListHint?: boolean;
    app?: string;
}

export interface SearchTagResponse {
    k: string;
    tags: string[];
}

export async function getTag(
    sortOrPayload: number | GetTagPayload = {},
    ignoreMaxListHint: boolean = true,
    app?: string,
): Promise<Tag[]> {
    const data: GetTagPayload = typeof sortOrPayload === "number"
        ? {
            sort: sortOrPayload,
            ignoreMaxListHint,
            ...(app ? { app } : {}),
        }
        : sortOrPayload;
    const res = await request('/api/tag/getTag', data);
    return Array.isArray(res) ? res : [];
}

export async function searchTag(k: string = ""): Promise<SearchTagResponse> {
    const res = await request('/api/search/searchTag', { k });
    return {
        k: typeof res?.k === "string" ? res.k : k,
        tags: Array.isArray(res?.tags) ? res.tags.filter((item: unknown): item is string => typeof item === "string") : [],
    };
}


// **************************************** Attribute View (Database) ****************************************
// endpoint: /api/av/getAttributeViewKeysByAvID, /api/av/getAttributeView
// 返回口径: 
//   - getAttributeViewKeysByAvID: 直接返回原始数据（各调用方需求不一，暂不统一）
//   - getAttributeView: 返回 { id, name, keyValues }，内部处理 res.av / res.data.av 嵌套差异

export interface AttributeViewKeyValue {
    key: {
        id: string;
        name: string;
        type: string;
    };
    values: any[];
}

export interface AttributeView {
    id: string;
    name: string;
    keyValues: AttributeViewKeyValue[];
    views?: any[];
    raw?: any;
}

export async function getAttributeViewKeysByAvID(avID: string): Promise<any> {
    const res = await request('/api/av/getAttributeViewKeysByAvID', { avID });
    return res || {};
}

export async function searchAttributeView(keyword: string = "", excludes: string[] = []): Promise<any> {
    const res = await request('/api/av/searchAttributeView', { keyword, excludes });
    return res || { results: [] };
}

export const ATTRIBUTE_VIEW_SEARCH_LIMIT = 12;
export interface AttributeViewSearchResult {
    avID: string;
    avName: string;
    blockID: string;
    hPath: string;
    viewID: string;
    viewName: string;
    viewLayout: string;
    children: AttributeViewSearchResult[];
}

/** Name search only: an empty keyword must never enumerate databases. */
export async function searchAttributeViewChecked(
    keyword: string,
    context: { avID?: string; blockID?: string } = {},
): Promise<AttributeViewSearchResult[]> {
    const validID = (value: unknown): value is string => typeof value === "string" && /^[0-9]{14}-[a-z0-9]{7}$/.test(value);
    if (typeof keyword !== "string") throw new SiyuanInvalidArgsError("数据库搜索关键词必须为字符串。");
    keyword = keyword.trim();
    if (Array.from(keyword).length < 2) return [];
    for (const id of [context.avID, context.blockID]) {
        if (id !== undefined && !validID(id)) throw new SiyuanInvalidArgsError("数据库搜索上下文 ID 无效。");
    }
    const data = await requestChecked('/api/av/searchAttributeView', {
        keyword, ...context, includeViewMatches: false,
    }, 'searchAttributeView');
    const invalid = (): never => { throw new Error("数据库搜索响应结构异常或结果不完整，请重试。"); };
    if (!data || !Array.isArray(data.results) || data.results.length > ATTRIBUTE_VIEW_SEARCH_LIMIT) invalid();
    const parse = (item: any, parent?: AttributeViewSearchResult): AttributeViewSearchResult => {
        if (!item || typeof item !== "object" || Array.isArray(item) || !validID(item.avID)
            || typeof item.avName !== "string" || typeof item.hPath !== "string") invalid();
        const optionalText = (key: string): string => {
            if (item[key] == null) return "";
            if (typeof item[key] !== "string") invalid();
            return item[key];
        };
        const blockID = optionalText("blockID"), viewID = optionalText("viewID");
        const viewName = optionalText("viewName"), viewLayout = optionalText("viewLayout");
        if ((blockID && !validID(blockID)) || (viewID && !validID(viewID))
            || !["", "table", "list", "gallery", "kanban", "calendar"].includes(viewLayout)
            || (viewID && !viewLayout) || (!viewID && (viewName || viewLayout))) invalid();
        if (item.children != null && !Array.isArray(item.children)) invalid();
        if (parent && (item.avID !== parent.avID || blockID !== parent.blockID || !viewID || item.children?.length)) invalid();
        const result: AttributeViewSearchResult = { avID: item.avID, avName: item.avName, hPath: item.hPath, blockID, viewID, viewName, viewLayout, children: [] };
        const seenViews = new Set<string>();
        result.children = (item.children || []).map((child: unknown) => {
            const parsed = parse(child, result);
            if (seenViews.has(parsed.viewID)) invalid();
            seenViews.add(parsed.viewID);
            return parsed;
        });
        return result;
    };
    const seenDatabases = new Set<string>();
    return data.results.map((item: unknown) => {
        const result = parse(item);
        if (seenDatabases.has(result.avID)) invalid();
        seenDatabases.add(result.avID);
        return result;
    });
}

export interface RenderAttributeViewPayload {
    id: string;
    blockID?: string;
    viewID?: string;
    page?: number;
    pageSize?: number;
    query?: string;
    groupPaging?: Record<string, any>;
    createIfNotExist?: boolean;
    persistView?: boolean;
}

export async function renderAttributeView(payload: RenderAttributeViewPayload): Promise<any> {
    const res = await request('/api/av/renderAttributeView', payload);
    return res || null;
}

export async function renderAttributeViewReadonly(payload: RenderAttributeViewPayload): Promise<any> {
    return requestChecked('/api/av/renderAttributeView', {
        ...payload, createIfNotExist: false, persistView: false,
    }, 'renderAttributeView');
}

export async function getAttributeView(id: string, options: { checked?: boolean } = {}): Promise<AttributeView | null> {
    const res = await (options.checked ? requestChecked : request)('/api/av/getAttributeView', { id });
    if (!res) return null;
    if (typeof res !== 'object' || Array.isArray(res)) throw new Error('数据库响应不完整：数据库定义不是对象。');

    // 处理不同可能的响应结构：res.av / res.data.av / res
    const av = 'av' in res ? res.av : res.data && typeof res.data === 'object' && 'av' in res.data ? res.data.av : res;
    if (av === null) return null;
    if (!av || typeof av.id !== 'string' || av.id !== id || !Array.isArray(av.keyValues)) {
        throw new Error('数据库响应不完整：缺少有效的数据库定义或 keyValues。');
    }
    const keyValues = av.keyValues.map((column: AttributeViewKeyValue) => {
        if (!column?.key || typeof column.key.id !== 'string' || !column.key.id || typeof column.key.name !== 'string' || typeof column.key.type !== 'string' || !column.key.type) {
            throw new Error('数据库字段响应不完整：缺少有效的字段定义。');
        }
        // SiYuan KeyValues.Values uses json:"values,omitempty": an empty field is omitted.
        if (column.values != null && !Array.isArray(column.values)) {
            throw new Error(`数据库字段响应异常：${column.key.id}（${column.key.type}）的 values 不是数组。`);
        }
        return { ...column, values: column.values ?? [] };
    });

    return {
        id: av.id,
        name: av.name || '',
        keyValues,
        views: av.views || [],
        raw: av,
    };
}

export async function appendAttributeViewDetachedBlocksWithValues(
    avID: string,
    blocksValues: any[][]
): Promise<any> {
    return request('/api/av/appendAttributeViewDetachedBlocksWithValues', {
        avID,
        blocksValues,
    });
}

export async function addAttributeViewKey(
    avID: string,
    keyID: string,
    keyName: string,
    keyType: string = "text",
    keyIcon: string = "",
    previousKeyID: string = ""
): Promise<any> {
    return request('/api/av/addAttributeViewKey', {
        avID,
        keyID,
        keyName,
        keyType,
        keyIcon,
        previousKeyID,
    });
}

export async function removeAttributeViewKey(
    avID: string,
    keyID: string,
    removeRelationDest: boolean = false
): Promise<any> {
    return request('/api/av/removeAttributeViewKey', {
        avID,
        keyID,
        removeRelationDest,
    });
}

export async function setAttributeViewBlockAttr(
    avID: string,
    keyID: string,
    itemID: string,
    value: any
): Promise<any> {
    return request('/api/av/setAttributeViewBlockAttr', {
        avID,
        keyID,
        itemID,
        value,
    });
}

export async function getAttributeViewItemIDsByBoundIDs(
    avID: string,
    blockIDs: string[]
): Promise<any> {
    return request('/api/av/getAttributeViewItemIDsByBoundIDs', {
        avID,
        blockIDs,
    });
}

export interface AddAttributeViewBlocksPayload {
    avID: string;
    /** Existing SiYuan block ids to attach as database rows. */
    blockIDs: string[];
    /** Optional database block id/context required by some SiYuan versions. */
    blockID?: string;
    viewID?: string;
    groupID?: string;
    previousID?: string;
    ignoreDefaultFill?: boolean;
}

// **************************************** Attribute View (Database) - Checked Wrappers ****************************************
// 与上面 appendAttributeViewDetachedBlocksWithValues / setAttributeViewBlockAttr / addAttributeViewKey 对应
// 区别：使用 requestRaw 保留完整 IWebSocketData 响应，code !== 0 时直接抛错

export async function appendAttributeViewDetachedBlocksWithValuesChecked(
    avID: string,
    blocksValues: any[][]
): Promise<void> {
    await requestChecked('/api/av/appendAttributeViewDetachedBlocksWithValues', {
        avID,
        blocksValues,
    }, 'appendAttributeViewDetachedBlocksWithValues');
}

export async function setAttributeViewBlockAttrChecked(
    avID: string,
    keyID: string,
    itemID: string,
    value: any
): Promise<void> {
    await requestChecked('/api/av/setAttributeViewBlockAttr', {
        avID,
        keyID,
        itemID,
        value,
    }, 'setAttributeViewBlockAttr');
}

export async function setAttributeViewBlockAttrWithCellChecked(params: {
    avID: string;
    keyID: string;
    /** 真实条目 ID（itemID）。 */
    itemID: string;
    cellID?: string;
    value: any;
}): Promise<void> {
    const resolvedItemId = params.itemID.trim();
    if (!resolvedItemId) {
        throw new Error('setAttributeViewBlockAttrWithCellChecked: itemID 为空，必须提供真实条目 ID。');
    }
    const payload: any = {
        avID: params.avID,
        keyID: params.keyID,
        itemID: resolvedItemId,
        value: params.value,
    };
    if (params.cellID) {
        payload.cellID = params.cellID;
    }
    await requestChecked('/api/av/setAttributeViewBlockAttr', payload, 'setAttributeViewBlockAttrWithCell');
}

export async function addAttributeViewKeyChecked(
    avID: string,
    keyID: string,
    keyName: string,
    keyType: string = "text",
    keyIcon: string = "",
    previousKeyID: string = ""
): Promise<void> {
    await requestChecked('/api/av/addAttributeViewKey', {
        avID,
        keyID,
        keyName,
        keyType,
        keyIcon,
        previousKeyID,
    }, 'addAttributeViewKey');
}

export async function removeAttributeViewKeyChecked(
    avID: string,
    keyID: string,
    removeRelationDest: boolean = false
): Promise<void> {
    await requestChecked('/api/av/removeAttributeViewKey', {
        avID,
        keyID,
        removeRelationDest,
    }, 'removeAttributeViewKey');
}

export async function addAttributeViewBlocksChecked(params: AddAttributeViewBlocksPayload): Promise<any> {
    const payload: any = {
        avID: params.avID,
        srcs: params.blockIDs.map((id) => ({ id, isDetached: false })),
        ignoreDefaultFill: params.ignoreDefaultFill ?? false,
    };
    if (params.blockID) payload.blockID = params.blockID;
    if (params.viewID) payload.viewID = params.viewID;
    if (params.groupID) payload.groupID = params.groupID;
    if (params.previousID) payload.previousID = params.previousID;

    return requestChecked('/api/av/addAttributeViewBlocks', payload, 'addAttributeViewBlocks');
}

// **************************************** Transactions ****************************************
// endpoint: /api/transactions
// 用于执行原子操作：insertAttrViewBlock、removeAttrViewBlock、addAttrViewCol、removeAttrViewCol 等

export interface TransactionOperation {
    action: string;
    id?: string;
    avID?: string;
    blockID?: string;
    viewID?: string;
    groupID?: string;
    previousID?: string;
    ignoreDefaultFill?: boolean;
    srcs?: Array<{ itemID?: string; id: string; isDetached: boolean }>;
    srcIDs?: string[];
    keyID?: string;
    name?: string;
    type?: string;
    [key: string]: any;
}

export interface TransactionBatch {
    doOperations: TransactionOperation[];
    undoOperations?: TransactionOperation[];
}

export async function performTransactionsChecked(
    transactions: TransactionBatch[],
    options?: { reqId?: string | number; app?: string; session?: string }
): Promise<void> {
    const reqId = typeof options?.reqId === "number"
        ? options.reqId
        : typeof options?.reqId === "string" && !isNaN(Number(options.reqId))
            ? Number(options.reqId)
            : Date.now();
    const payload = {
        transactions,
        reqId,
        app: options?.app ?? "",
        session: options?.session ?? "",
    };
    await requestChecked('/api/transactions', payload, 'transactions');
}

// **************************************** Attribute View ID Mapping ****************************************
// endpoint: /api/av/getAttributeViewItemIDsByBoundIDs, /api/av/getAttributeViewBoundBlockIDsByItemIDs

export async function getAttributeViewBoundBlockIDsByItemIDs(
    avID: string,
    itemIDs: string[]
): Promise<any> {
    return request('/api/av/getAttributeViewBoundBlockIDsByItemIDs', {
        avID,
        itemIDs,
    });
}

export async function getAttributeViewItemIDsByBoundIDsChecked(
    avID: string,
    blockIDs: string[]
): Promise<any> {
    return requestChecked('/api/av/getAttributeViewItemIDsByBoundIDs', {
        avID,
        blockIDs,
    }, 'getAttributeViewItemIDsByBoundIDs');
}

export async function getAttributeViewBoundBlockIDsByItemIDsChecked(
    avID: string,
    itemIDs: string[]
): Promise<any> {
    return requestChecked('/api/av/getAttributeViewBoundBlockIDsByItemIDs', {
        avID,
        itemIDs,
    }, 'getAttributeViewBoundBlockIDsByItemIDs');
}


// **************************************** Tabs ****************************************
// endpoint: /api/tab/getAllTabs
// v3.6.4+ 支持 type 参数，可按类型精确获取 tabs
// 返回口径: 直接返回 tabs 数组，无需再取 res.data

export interface Tab {
    id: string;
    type: string;
    title?: string;
    icon?: string;
    [key: string]: any;
}

/**
 * 获取所有 tabs，支持按类型筛选（v3.6.4+）
 * @param type - 可选，tab 类型（如 "homepage_tab"）
 * @returns Tab[] 数组
 */
export async function getAllTabs(type?: string): Promise<Tab[]> {
    const data: { type?: string } = {};
    if (type) {
        data.type = type;
    }
    const res = await request('/api/tab/getAllTabs', data);
    return res || [];
}


// **************************************** Task List Item Marker ****************************************
// endpoint: /api/block/updateTaskListItemMarker, /api/block/batchUpdateTaskListItemMarker
// v3.6.4+ 新增任务状态更新 API，支持单独或批量更新任务列表项的 marker 状态
// 返回口径: 直接返回操作结果，无需再取 res.data

export type TaskMarker = " " | "X" | "x" | "?" | "!" | "@" | "-" | "";

/**
 * 更新单个任务列表项的 marker 状态（v3.6.4+）
 * @param id - 任务块 ID
 * @param marker - 任务状态标记（如 " " 未完成，"X" 已完成）
 * @returns 操作结果
 */
export async function updateTaskListItemMarker(id: BlockId, marker: TaskMarker): Promise<boolean> {
    const url = '/api/block/updateTaskListItemMarker';
    const data = { id, marker };
    const res = await request(url, data);
    return res?.code === 0 || false;
}

/**
 * 批量更新任务列表项的 marker 状态（v3.6.4+）
 * @param ids - 任务块 ID 数组
 * @param marker - 任务状态标记（如 " " 未完成，"X" 已完成）
 * @returns 操作结果
 */
export async function batchUpdateTaskListItemMarker(ids: BlockId[], marker: TaskMarker): Promise<boolean> {
    const url = '/api/block/batchUpdateTaskListItemMarker';
    const data = { items: ids.map((id) => ({ id, marker })) };
    const res = await request(url, data);
    return res?.code === 0 || false;
}

// **************************************** Strict API Operations ****************************************
// Canonical checked operations for writes and integrity-sensitive reads.
// They prevent API failures from being mistaken for success while the permissive request()
// helpers remain available for current best-effort UI reads.
// All functions delegate to requestChecked so that code !== 0 throws with "思源 API 调用失败",
// which GenericSiyuanTool recognizes as siyuan_api_failed.

export async function foldBlockChecked(id: BlockId): Promise<void> {
    await requestChecked('/api/block/foldBlock', { id }, 'foldBlock');
}

export async function unfoldBlockChecked(id: BlockId): Promise<void> {
    await requestChecked('/api/block/unfoldBlock', { id }, 'unfoldBlock');
}

export async function updateTaskListItemMarkerChecked(id: BlockId, marker: TaskMarker): Promise<void> {
    await requestChecked('/api/block/updateTaskListItemMarker', { id, marker }, 'updateTaskListItemMarker');
}

export async function batchUpdateTaskListItemMarkerChecked(
    idsOrItems: BlockId[] | Array<{ id: BlockId; marker?: TaskMarker }>,
    marker: TaskMarker = "x",
): Promise<void> {
    const items = idsOrItems.map((item) => (
        typeof item === "string"
            ? { id: item, marker }
            : { id: item.id, marker: item.marker ?? marker }
    ));
    await requestChecked('/api/block/batchUpdateTaskListItemMarker', { items }, 'batchUpdateTaskListItemMarker');
}

export async function getBlockAttrsChecked(id: BlockId): Promise<{ [key: string]: string }> {
    return (await requestChecked('/api/attr/getBlockAttrs', { id }, 'getBlockAttrs')) || {};
}

export async function getBlockKramdownChecked(id: BlockId): Promise<IResGetBlockKramdown> {
    return await requestChecked('/api/block/getBlockKramdown', { id }, 'getBlockKramdown');
}

export async function getChildBlocksChecked(id: BlockId): Promise<IResGetChildBlock[]> {
    const blocks = await requestChecked('/api/block/getChildBlocks', { id }, 'getChildBlocks');
    if (!Array.isArray(blocks)) throw new Error('getChildBlocks 返回结构异常：块列表不是数组。');
    return blocks;
}

export async function transferBlockRefChecked(fromID: BlockId, toID: BlockId, refIDs: BlockId[]): Promise<void> {
    await requestChecked('/api/block/transferBlockRef', { fromID, toID, refIDs }, 'transferBlockRef');
}

export async function getBacklinkChecked(payload: GetBacklinkPayload): Promise<any> {
    return await requestChecked('/api/ref/getBacklink', payload, 'getBacklink');
}

export async function sqlChecked(stmt: string): Promise<any[]> {
    const rows = await requestChecked('/api/query/sql', { stmt }, 'sql');
    if (!Array.isArray(rows)) throw new Error('SQL 读取响应结构异常：查询结果不是数组。');
    return rows;
}

export async function getTagChecked(
    sortOrPayload: number | GetTagPayload = {},
    ignoreMaxListHint: boolean = true,
    app?: string,
): Promise<Tag[]> {
    const data: GetTagPayload = typeof sortOrPayload === "number"
        ? { sort: sortOrPayload, ignoreMaxListHint, ...(app ? { app } : {}) }
        : sortOrPayload;
    return (await requestChecked('/api/tag/getTag', data, 'getTag')) || [];
}

export async function searchTagChecked(k: string = ""): Promise<SearchTagResponse> {
    const res = await requestChecked('/api/search/searchTag', { k }, 'searchTag');
    return {
        k: typeof res?.k === "string" ? res.k : k,
        tags: Array.isArray(res?.tags) ? res.tags.filter((item: unknown): item is string => typeof item === "string") : [],
    };
}

export async function listDocsByPathChecked(notebook: NotebookId, path: string): Promise<IResListDocsByPath> {
    return await requestChecked('/api/filetree/listDocsByPath', { notebook, path }, 'listDocsByPath');
}

export async function moveDocsChecked(fromPaths: string[], toNotebook: NotebookId, toPath: string): Promise<void> {
    await requestChecked('/api/filetree/moveDocs', { fromPaths, toNotebook, toPath }, 'moveDocs');
}

export async function lsNotebooksChecked(): Promise<IReslsNotebooks> {
    return await requestChecked('/api/notebook/lsNotebooks', {}, 'lsNotebooks');
}

export async function openNotebookChecked(notebook: NotebookId): Promise<void> {
    await requestChecked('/api/notebook/openNotebook', { notebook }, 'openNotebook');
}

export async function closeNotebookChecked(notebook: NotebookId): Promise<void> {
    await requestChecked('/api/notebook/closeNotebook', { notebook }, 'closeNotebook');
}

export async function renameNotebookChecked(notebook: NotebookId, name: string): Promise<void> {
    await requestChecked('/api/notebook/renameNotebook', { notebook, name }, 'renameNotebook');
}

export async function createNotebookChecked(name: string): Promise<{ notebook: Notebook }> {
    return await requestChecked('/api/notebook/createNotebook', { name }, 'createNotebook');
}

export async function removeNotebookChecked(notebook: NotebookId): Promise<void> {
    await requestChecked('/api/notebook/removeNotebook', { notebook }, 'removeNotebook');
}

export async function getNotebookConfChecked(notebook: NotebookId): Promise<IResGetNotebookConf> {
    return await requestChecked('/api/notebook/getNotebookConf', { notebook }, 'getNotebookConf');
}

export async function setNotebookConfChecked(notebook: NotebookId, conf: NotebookConf): Promise<NotebookConf> {
    return await requestChecked('/api/notebook/setNotebookConf', { notebook, conf }, 'setNotebookConf');
}

export async function getHPathByIDChecked(id: BlockId): Promise<string> {
    return await requestChecked('/api/filetree/getHPathByID', { id }, 'getHPathByID');
}

export async function getHPathByPathChecked(notebook: NotebookId, path: string): Promise<string> {
    return await requestChecked('/api/filetree/getHPathByPath', { notebook, path }, 'getHPathByPath');
}

export async function getIDsByHPathChecked(notebook: NotebookId, path: string): Promise<BlockId[]> {
    return (await requestChecked('/api/filetree/getIDsByHPath', { notebook, path }, 'getIDsByHPath')) || [];
}

export async function getAttributeViewKeysByAvIDChecked(avID: string): Promise<any> {
    return (await requestChecked('/api/av/getAttributeViewKeysByAvID', { avID }, 'getAttributeViewKeysByAvID')) || {};
}

export async function putFileChecked(path: string, isDir: boolean, file: any): Promise<void> {
    return withHomepageFileMutation([path], async () => {
        const runtime = getSiyuanRuntimePort();
        if (runtime.putFile) {
            const response = await runtime.putFile(path, isDir, file);
            if (response.code !== 0) {
                throw new SiyuanApiError(`[putFile] 思源 API 调用失败：code=${response.code}，msg=${response.msg ?? "(无)"}`, { siyuanCode: response.code, siyuanMsg: response.msg, url: path, label: "putFile" });
            }
            return;
        }
        const form = new FormData();
        form.append('path', path);
        form.append('isDir', isDir.toString());
        // 与 /api/file/putFile 的内核实现保持一致：modTime 使用 Unix 毫秒时间戳。
        form.append('modTime', Date.now().toString());
        form.append('file', file);
        await requestChecked('/api/file/putFile', form, 'putFile');
    });
}

export async function removeFileChecked(path: string): Promise<void> {
    return withHomepageFileMutation([path], async () => {
        await requestChecked('/api/file/removeFile', { path }, 'removeFile');
    });
}

export async function readDirChecked(path: string): Promise<IResReadDir[]> {
    return await requestChecked('/api/file/readDir', { path }, 'readDir');
}

export async function readDirOrNullChecked(path: string): Promise<IResReadDir[] | null> {
    const response: IWebSocketData = await fetchSyncPost('/api/file/readDir', { path });
    if (response.code === 404) return null;
    if (response.code !== 0) {
        throw new SiyuanApiError(`[readDir] 思源 API 调用失败：code=${response.code}，msg=${response.msg ?? "(无)"}`, { siyuanCode: response.code, siyuanMsg: response.msg, url: path, label: "readDir" });
    }
    if (!Array.isArray(response.data)) {
        throw new SiyuanApiError(`[readDir] 思源 API 返回了无效目录数据，路径: ${path}`, { siyuanCode: 0, url: path, label: "readDir" });
    }
    return response.data as IResReadDir[];
}

export async function copyFileChecked(params: { path: string; targetPath: string }): Promise<void> {
    // /api/file/copyFile 使用资产路径语义，不能复制 /data/storage/petal 下的插件文件。
    // 插件存储备份统一通过严格读取后重新写入目标路径完成。
    const content = await getFileChecked(params.path);
    let file: Blob;
    if (content instanceof Blob) {
        file = content;
    } else if (typeof content === "string") {
        file = new Blob([content], { type: "application/octet-stream" });
    } else if (content instanceof ArrayBuffer) {
        file = new Blob([content], { type: "application/octet-stream" });
    } else if (ArrayBuffer.isView(content)) {
        const view = content as ArrayBufferView;
        const bytes = new Uint8Array(view.byteLength);
        bytes.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
        file = new Blob([bytes.buffer], { type: "application/octet-stream" });
    } else {
        const serialized = JSON.stringify(content);
        if (!serialized) throw new Error(`无法序列化待复制文件，路径: ${params.path}`);
        file = new Blob([serialized], { type: "application/json;charset=utf-8" });
    }
    await putFileChecked(params.targetPath, false, file);
}

export async function renameFileChecked(path: string, newPath: string): Promise<void> {
    return withHomepageFileMutation([path, newPath], async () => {
        await requestChecked('/api/file/renameFile', { path, newPath }, 'renameFile');
    });
}

export async function getUniqueFilenameChecked(path: string): Promise<string> {
    return await requestChecked('/api/file/getUniqueFilename', { path }, 'getUniqueFilename');
}

/**
 * getFile uses fetchPost (not fetchSyncPost), so it doesn't follow standard code response.
 * We wrap it to give a meaningful error when the response indicates failure.
 */
export async function getFileChecked(path: string): Promise<any> {
    const content = await getFile(path);
    // null/undefined is failure; empty string, Blob, ArrayBuffer, plain text are all valid success
    if (content === null || content === undefined) {
        throw new Error(`getFile 返回 null/undefined，路径: ${path}`);
    }
    // If the response has a code field and it's non-zero, treat as failure
    if (content?.code !== undefined && content.code !== 0) {
        throw new SiyuanApiError(`[getFile] 思源 API 调用失败：code=${content.code}，msg=${content.msg ?? "(无)"}`, { siyuanCode: content.code, siyuanMsg: content.msg, url: path, label: "getFile" });
    }
    return content;
}

/**
 * Reads a file without enumerating its parent directory. Only the kernel's
 * explicit "file does not exist" response is normalized to null; every other
 * API failure remains an error so damaged or temporarily unavailable data is
 * never mistaken for an empty file.
 */
export async function getFileOrNullChecked(path: string): Promise<any | null> {
    const content = await getFile(path);
    if (content === null || content === undefined) {
        throw new Error(`getFile 返回 null/undefined，路径: ${path}`);
    }
    if (content?.code === 404) return null;
    if (content?.code !== undefined && content.code !== 0) {
        throw new SiyuanApiError(`[getFile] 思源 API 调用失败：code=${content.code}，msg=${content.msg ?? "(无)"}`, { siyuanCode: content.code, siyuanMsg: content.msg, url: path, label: "getFile" });
    }
    return content;
}

// **************************************** Notebrain Agent Built-in Siyuan API wrappers ****************************************
// These wrappers are intentionally named and scoped. Do not expose a generic /api/* executor to Agent tools.

export type SiyuanApiPayload = Record<string, any>;

export async function getDocOutline(id: string): Promise<any> {
    return requestChecked('/api/outline/getDocOutline', { id }, 'getDocOutline');
}

export async function searchTemplate(k: string): Promise<any> {
    return requestChecked('/api/search/searchTemplate', { k }, 'searchTemplate');
}

export async function searchWidget(k: string): Promise<any> {
    return requestChecked('/api/search/searchWidget', { k }, 'searchWidget');
}

export async function searchRefBlock(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/search/searchRefBlock', params, 'searchRefBlock');
}

export async function searchEmbedBlock(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/search/searchEmbedBlock', params, 'searchEmbedBlock');
}

export async function getEmbedBlock(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/search/getEmbedBlock', params, 'getEmbedBlock');
}

export async function searchAsset(k: string): Promise<any> {
    return requestChecked('/api/search/searchAsset', { k }, 'searchAsset');
}

export async function fullTextSearchAssetContent(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/search/fullTextSearchAssetContent', params, 'fullTextSearchAssetContent');
}

export interface SiyuanAssetContent {
    id: string;
    name: string;
    ext: string;
    path: string;
    size: number;
    hSize: string;
    updated: number;
    content: string;
}

function isSiyuanAssetContent(value: unknown): value is SiyuanAssetContent {
    if (!value || typeof value !== 'object') return false;
    const asset = value as Record<string, unknown>;
    return typeof asset.id === 'string'
        && typeof asset.name === 'string'
        && typeof asset.ext === 'string'
        && typeof asset.path === 'string'
        && typeof asset.size === 'number'
        && Number.isFinite(asset.size)
        && typeof asset.hSize === 'string'
        && typeof asset.updated === 'number'
        && Number.isFinite(asset.updated)
        && typeof asset.content === 'string';
}

export async function getAssetContentByPath(path: string): Promise<SiyuanAssetContent | null> {
    const data = await requestChecked('/api/search/getAssetContentByPath', { path }, 'getAssetContentByPath');
    if (!data || typeof data !== 'object' || !Object.prototype.hasOwnProperty.call(data, 'assetContent')) {
        throw new Error('[getAssetContentByPath] 思源 API 返回了无效资源内容。');
    }
    const assetContent = (data as { assetContent: unknown }).assetContent;
    if (assetContent === null) return null;
    if (!isSiyuanAssetContent(assetContent)) {
        throw new Error('[getAssetContentByPath] 思源 API 返回了无效资源内容。');
    }
    return assetContent;
}

export async function listInvalidBlockRefs(): Promise<any> {
    return requestChecked('/api/search/listInvalidBlockRefs', {}, 'listInvalidBlockRefs');
}

export async function getBacklinkDoc(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/ref/getBacklinkDoc', params, 'getBacklinkDoc');
}

export async function getBackmentionDoc(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/ref/getBackmentionDoc', params, 'getBackmentionDoc');
}

export async function refreshBacklink(): Promise<any> {
    return requestChecked('/api/ref/refreshBacklink', {}, 'refreshBacklink');
}

export async function getBlockInfo(id: string): Promise<any> {
    return requestChecked('/api/block/getBlockInfo', { id }, 'getBlockInfo');
}

export async function getBlockDOM(id: string): Promise<any> {
    return requestChecked('/api/block/getBlockDOM', { id }, 'getBlockDOM');
}

export async function getBlockDOMs(ids: string[]): Promise<any> {
    return requestChecked('/api/block/getBlockDOMs', { ids }, 'getBlockDOMs');
}

export async function getBlockDOMWithEmbed(id: string): Promise<any> {
    return requestChecked('/api/block/getBlockDOMWithEmbed', { id }, 'getBlockDOMWithEmbed');
}

export async function getBlockKramdowns(ids: string[]): Promise<any> {
    return requestChecked('/api/block/getBlockKramdowns', { ids }, 'getBlockKramdowns');
}

export async function getTailChildBlocks(id: string): Promise<any> {
    return requestChecked('/api/block/getTailChildBlocks', { id }, 'getTailChildBlocks');
}

export async function getBlockBreadcrumb(id: string): Promise<any> {
    return requestChecked('/api/block/getBlockBreadcrumb', { id }, 'getBlockBreadcrumb');
}

export async function getBlockIndex(id: string): Promise<any> {
    return requestChecked('/api/block/getBlockIndex', { id }, 'getBlockIndex');
}

export async function getBlocksIndexes(ids: string[]): Promise<any> {
    return requestChecked('/api/block/getBlocksIndexes', { ids }, 'getBlocksIndexes');
}

export async function getRefIDs(id: string): Promise<any> {
    return requestChecked('/api/block/getRefIDs', { id }, 'getRefIDs');
}

export async function getBlockDefIDsByRefText(anchor: string): Promise<any> {
    return requestChecked('/api/block/getBlockDefIDsByRefText', { anchor }, 'getBlockDefIDsByRefText');
}

export async function getRefText(id: string): Promise<any> {
    return requestChecked('/api/block/getRefText', { id }, 'getRefText');
}

export async function getDOMText(id: string): Promise<any> {
    return requestChecked('/api/block/getDOMText', { id }, 'getDOMText');
}

export async function getTreeStat(id: string): Promise<any> {
    return requestChecked('/api/block/getTreeStat', { id }, 'getTreeStat');
}

export async function getBlocksWordCount(ids: string[]): Promise<any> {
    return requestChecked('/api/block/getBlocksWordCount', { ids }, 'getBlocksWordCount');
}

export async function getContentWordCount(content: string): Promise<any> {
    return requestChecked('/api/block/getContentWordCount', { content }, 'getContentWordCount');
}

export async function getRecentUpdatedBlocks(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/block/getRecentUpdatedBlocks', params, 'getRecentUpdatedBlocks');
}

export async function getRecentDocs(params: SiyuanApiPayload = {}): Promise<any> {
    return requestChecked('/api/storage/getRecentDocs', params, 'getRecentDocs');
}

export async function checkBlockExist(id: string): Promise<any> {
    return requestChecked('/api/block/checkBlockExist', { id }, 'checkBlockExist');
}

export async function checkBlocksExist(ids: string[]): Promise<Record<string, boolean>> {
    return (await requestChecked('/api/block/checkBlocksExist', { ids }, 'checkBlocksExist')) || {};
}

export async function getBlockSiblingID(id: string): Promise<any> {
    return requestChecked('/api/block/getBlockSiblingID', { id }, 'getBlockSiblingID');
}

export async function getBlockRelevantIDs(id: string): Promise<any> {
    return requestChecked('/api/block/getBlockRelevantIDs', { id }, 'getBlockRelevantIDs');
}

export interface SiyuanBlockTreeInfo {
    id: string;
    type?: string;
    parentID?: string;
    parentType?: string;
    previousID?: string;
    previousType?: string;
    nextID?: string;
    nextType?: string;
}

export async function getBlockTreeInfos(ids: string[]): Promise<Partial<Record<string, SiyuanBlockTreeInfo>>> {
    return requestChecked('/api/block/getBlockTreeInfos', { ids }, 'getBlockTreeInfos');
}

export async function checkBlockRef(ids: string[]): Promise<any> {
    return requestChecked('/api/block/checkBlockRef', { ids }, 'checkBlockRef');
}

export async function swapBlockRef(params: { refID: string; defID: string; includeChildren: boolean }): Promise<any> {
    return requestChecked('/api/block/swapBlockRef', params, 'swapBlockRef');
}

export async function batchGetBlockAttrs(ids: string[]): Promise<any> {
    return requestChecked('/api/attr/batchGetBlockAttrs', { ids }, 'batchGetBlockAttrs');
}

export async function batchSetBlockAttrs(items: Array<{ id: string; attrs: Record<string, string> }>): Promise<any> {
    return requestChecked('/api/attr/batchSetBlockAttrs', { blockAttrs: items }, 'batchSetBlockAttrs');
}

export async function setBlockReminder(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/block/setBlockReminder', params, 'setBlockReminder');
}

export async function setNotebookIcon(notebook: string, icon: string): Promise<any> {
    return requestChecked('/api/notebook/setNotebookIcon', { notebook, icon }, 'setNotebookIcon');
}

export async function getPathByID(id: string): Promise<any> {
    return requestChecked('/api/filetree/getPathByID', { id }, 'getPathByID');
}

export async function getFullHPathByID(id: string): Promise<any> {
    return requestChecked('/api/filetree/getFullHPathByID', { id }, 'getFullHPathByID');
}

export async function getHPathsByPaths(paths: string[]): Promise<any> {
    return requestChecked('/api/filetree/getHPathsByPaths', { paths }, 'getHPathsByPaths');
}

export async function duplicateDoc(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/filetree/duplicateDoc', params, 'duplicateDoc');
}

export async function listDocTree(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/filetree/listDocTree', params, 'listDocTree');
}

export async function moveDocsByID(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/filetree/moveDocsByID', params, 'moveDocsByID');
}

export async function changeSort(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/filetree/changeSort', params, 'changeSort');
}

export async function doc2Heading(params: SiyuanApiPayload): Promise<any> {
  return requestChecked('/api/filetree/doc2Heading', params, 'doc2Heading');
}

/**
 * 结构转换 API 依赖目标块所在文档已经进入内核块树缓存。
 * 传入任意真实文档/块 ID，getDoc 会加载其所属文档，并返回编辑器数据。
 */
export async function loadDocumentTreeByBlockID(id: string): Promise<any> {
  return requestChecked('/api/filetree/getDoc', { id }, 'getDoc');
}

export async function heading2Doc(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/filetree/heading2Doc', params, 'heading2Doc');
}

export async function li2Doc(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/filetree/li2Doc', params, 'li2Doc');
}

export async function renameTag(oldLabel: string, newLabel: string): Promise<any> {
    return requestChecked('/api/tag/renameTag', { oldLabel, newLabel }, 'renameTag');
}

export async function removeTag(label: string): Promise<any> {
    return requestChecked('/api/tag/removeTag', { label }, 'removeTag');
}

export async function getBookmark(): Promise<any> {
    return requestChecked('/api/bookmark/getBookmark', {}, 'getBookmark');
}

export async function renameBookmark(oldBookmark: string, newBookmark: string): Promise<any> {
    return requestChecked('/api/bookmark/renameBookmark', { oldBookmark, newBookmark }, 'renameBookmark');
}

export async function removeBookmark(bookmark: string): Promise<any> {
    return requestChecked('/api/bookmark/removeBookmark', { bookmark }, 'removeBookmark');
}

export async function resolveAssetPath(path: string): Promise<any> {
    return requestChecked('/api/asset/resolveAssetPath', { path }, 'resolveAssetPath');
}

export interface SiyuanFileAnnotationPage {
    index: number;
    positions: number[][];
}

export interface SiyuanFileAnnotation {
    pages: SiyuanFileAnnotationPage[];
    color: string;
    type: string;
    content: string;
    mode: string;
    ids?: string[];
}

export type SiyuanFileAnnotationMap = Record<string, SiyuanFileAnnotation>;

export type SiyuanFileAnnotationReadResult =
    | { exists: false; valid: true; annotation: SiyuanFileAnnotationMap }
    | { exists: true; valid: true; annotation: SiyuanFileAnnotationMap }
    | { exists: true; valid: false; rawData: string; reason: 'legacy_or_invalid_annotation_json' };

export type SiyuanFileAnnotationWrite =
    | { clear: true }
    | { annotation: SiyuanFileAnnotationMap };

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSiyuanFileAnnotation(value: unknown): value is SiyuanFileAnnotation {
    if (!isRecord(value)
        || !Array.isArray(value.pages)
        || typeof value.color !== 'string'
        || typeof value.type !== 'string'
        || typeof value.content !== 'string'
        || typeof value.mode !== 'string') {
        return false;
    }
    if (value.ids !== undefined && (!Array.isArray(value.ids) || !value.ids.every((id) => typeof id === 'string'))) {
        return false;
    }
    return value.pages.every((page) => {
        if (!isRecord(page) || !Number.isInteger(page.index) || (page.index as number) < 0 || !Array.isArray(page.positions)) {
            return false;
        }
        return page.positions.every((position) =>
            Array.isArray(position) && position.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate)));
    });
}

function isSiyuanFileAnnotationMap(value: unknown): value is SiyuanFileAnnotationMap {
    return isRecord(value)
        && Object.entries(value).every(([key, annotation]) => key.length > 0 && isSiyuanFileAnnotation(annotation));
}

export async function getFileAnnotation(path: string): Promise<SiyuanFileAnnotationReadResult> {
    const response = await requestRaw('/api/asset/getFileAnnotation', { path });
    if (response.code === 1 && !String(response.msg ?? '').trim()) {
        return { exists: false, valid: true, annotation: {} };
    }
    if (response.code !== 0) {
        throw new SiyuanApiError(`[getFileAnnotation] 思源 API 调用失败：code=${response.code}，msg=${response.msg ?? '(无)'}`, { siyuanCode: response.code, siyuanMsg: response.msg, url: '/api/asset/getFileAnnotation', label: "getFileAnnotation" });
    }
    const rawData = isRecord(response.data) ? response.data.data : undefined;
    if (typeof rawData !== 'string') {
        throw new SiyuanApiError('[getFileAnnotation] 思源 API 返回了无效标注数据。', { siyuanCode: 0, url: '/api/asset/getFileAnnotation', label: "getFileAnnotation" });
    }
    try {
        const parsed = JSON.parse(rawData);
        return isSiyuanFileAnnotationMap(parsed)
            ? { exists: true, valid: true, annotation: parsed }
            : { exists: true, valid: false, rawData, reason: 'legacy_or_invalid_annotation_json' };
    } catch {
        return { exists: true, valid: false, rawData, reason: 'legacy_or_invalid_annotation_json' };
    }
}

export async function setFileAnnotation(path: string, write: SiyuanFileAnnotationWrite): Promise<any> {
    let data: string;
    if (isRecord(write) && 'clear' in write) {
        if (write.clear !== true || 'annotation' in write) {
            throw new Error('[invalid_args] set_annotation 只能传 annotation 对象或 clear:true，不能同时传入两者。');
        }
        data = '{}';
    } else if (isRecord(write) && 'annotation' in write && isSiyuanFileAnnotationMap(write.annotation) && Object.keys(write.annotation).length > 0) {
        data = JSON.stringify(write.annotation);
    } else {
        throw new Error('[invalid_args] set_annotation 需要非空 annotation 对象，或 clear:true。');
    }
    return requestChecked('/api/asset/setFileAnnotation', { path, data }, 'setFileAnnotation');
}

export async function getUnusedAssets(): Promise<any> {
    return requestChecked('/api/asset/getUnusedAssets', {}, 'getUnusedAssets');
}

export async function getMissingAssets(): Promise<any> {
    return requestChecked('/api/asset/getMissingAssets', {}, 'getMissingAssets');
}

export async function removeUnusedAsset(path: string): Promise<any> {
    return requestChecked('/api/asset/removeUnusedAsset', { path }, 'removeUnusedAsset');
}

export async function getDocImageAssets(id: string): Promise<any> {
    return requestChecked('/api/asset/getDocImageAssets', { id }, 'getDocImageAssets');
}

export async function getDocAssets(id: string): Promise<any> {
    return requestChecked('/api/asset/getDocAssets', { id }, 'getDocAssets');
}

export async function renameAsset(oldPath: string, newName: string): Promise<any> {
    return requestChecked('/api/asset/renameAsset', { oldPath, newName }, 'renameAsset');
}

export async function getImageOCRText(path: string): Promise<any> {
    return requestChecked('/api/asset/getImageOCRText', { path }, 'getImageOCRText');
}

export async function setImageOCRText(path: string, text: string): Promise<any> {
    return requestChecked('/api/asset/setImageOCRText', { path, text }, 'setImageOCRText');
}

export async function ocrAsset(path: string): Promise<any> {
    return requestChecked('/api/asset/ocr', { path }, 'ocrAsset');
}

export async function fullReindexAssetContent(): Promise<any> {
    return requestChecked('/api/asset/fullReindexAssetContent', {}, 'fullReindexAssetContent');
}

export async function statAsset(path: string): Promise<any> {
    return requestChecked('/api/asset/statAsset', { path }, 'statAsset');
}

export async function copyFile(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/file/copyFile', params, 'copyFile');
}

export async function renameFile(path: string, newPath: string): Promise<any> {
    return requestChecked('/api/file/renameFile', { path, newPath }, 'renameFile');
}

export async function getUniqueFilename(path: string): Promise<any> {
    return requestChecked('/api/file/getUniqueFilename', { path }, 'getUniqueFilename');
}

export async function getAttributeViewFilterSort(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/av/getAttributeViewFilterSort', params, 'getAttributeViewFilterSort');
}

export async function getAttributeViewKeys(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/av/getAttributeViewKeys', params, 'getAttributeViewKeys');
}

export async function getAttributeViewPrimaryKeyValues(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/av/getAttributeViewPrimaryKeyValues', params, 'getAttributeViewPrimaryKeyValues');
}

export async function getMirrorDatabaseBlocks(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/av/getMirrorDatabaseBlocks', params, 'getMirrorDatabaseBlocks');
}

export async function getCurrentAttrViewImages(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/av/getCurrentAttrViewImages', params, 'getCurrentAttrViewImages');
}

export async function getUnusedAttributeViews(): Promise<any> {
    return requestChecked('/api/av/getUnusedAttributeViews', {}, 'getUnusedAttributeViews');
}

export async function setDatabaseBlockView(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/av/setDatabaseBlockView', params, 'setDatabaseBlockView');
}

export async function sortAttributeViewKey(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/av/sortAttributeViewKey', params, 'sortAttributeViewKey');
}

export async function sortAttributeViewViewKey(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/av/sortAttributeViewViewKey', params, 'sortAttributeViewViewKey');
}

export async function changeAttrViewLayout(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/av/changeAttrViewLayout', params, 'changeAttrViewLayout');
}

export async function setAttrViewGroup(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/av/setAttrViewGroup', params, 'setAttrViewGroup');
}

export async function createRiffDeck(name: string): Promise<any> {
    return requestChecked('/api/riff/createRiffDeck', { name }, 'createRiffDeck');
}

export async function renameRiffDeck(deckID: string, name: string): Promise<any> {
    return requestChecked('/api/riff/renameRiffDeck', { deckID, name }, 'renameRiffDeck');
}

export async function removeRiffDeck(deckID: string): Promise<any> {
    return requestChecked('/api/riff/removeRiffDeck', { deckID }, 'removeRiffDeck');
}

export async function getRiffDecks(): Promise<any> {
    return requestChecked('/api/riff/getRiffDecks', {}, 'getRiffDecks');
}

export async function addRiffCards(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/addRiffCards', params, 'addRiffCards');
}

export async function removeRiffCards(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/removeRiffCards', params, 'removeRiffCards');
}

export async function getRiffDueCards(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/getRiffDueCards', params, 'getRiffDueCards');
}

export async function getTreeRiffDueCards(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/getTreeRiffDueCards', params, 'getTreeRiffDueCards');
}

export async function getNotebookRiffDueCards(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/getNotebookRiffDueCards', params, 'getNotebookRiffDueCards');
}

export async function reviewRiffCard(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/reviewRiffCard', params, 'reviewRiffCard');
}

export async function skipReviewRiffCard(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/skipReviewRiffCard', params, 'skipReviewRiffCard');
}

export async function getRiffCards(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/getRiffCards', params, 'getRiffCards');
}

export async function getTreeRiffCards(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/getTreeRiffCards', params, 'getTreeRiffCards');
}

export async function getNotebookRiffCards(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/getNotebookRiffCards', params, 'getNotebookRiffCards');
}

export async function resetRiffCards(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/resetRiffCards', params, 'resetRiffCards');
}

export async function batchSetRiffCardsDueTime(params: SiyuanApiPayload): Promise<any> {
    return requestChecked('/api/riff/batchSetRiffCardsDueTime', params, 'batchSetRiffCardsDueTime');
}

export async function getRiffCardsByBlockIDs(blockIDs: string[]): Promise<any> {
    return requestChecked('/api/riff/getRiffCardsByBlockIDs', { blockIDs }, 'getRiffCardsByBlockIDs');
}
