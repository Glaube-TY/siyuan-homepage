import {
    clampRecentDocsLimit,
    getRecentDocumentsApi,
    normalizeRecentDocsSortBy,
    RECENT_DOCS_MAX_LIMIT,
    splitNotebookIds,
    type RecentDocsSortBy,
} from "@/components/tools/siyuanComponentDataApi";

export const LATEST_DOCS_DEFAULT_TITLE = "🕒最近文档";

export interface latestDocumentInfo {
    id: string;
    content: string;
    updated?: string;
    recentTime?: string;
    recentSortBy?: RecentDocsSortBy;
    ial?: string;
}

export async function getLatestDocuments(
    docNotebookIds?: string,
    ensureOpenDocs?: boolean,
    includeBuiltinDocIcon?: boolean,
    latestDocsSortBy?: RecentDocsSortBy,
    limit = RECENT_DOCS_MAX_LIMIT,
): Promise<latestDocumentInfo[]> {
    const fallbackSortBy: RecentDocsSortBy = ensureOpenDocs ? "openAt" : "updated";
    return getRecentDocumentsApi(
        splitNotebookIds(docNotebookIds),
        Boolean(includeBuiltinDocIcon),
        clampRecentDocsLimit(limit, RECENT_DOCS_MAX_LIMIT),
        normalizeRecentDocsSortBy(latestDocsSortBy, fallbackSortBy),
        true,
    );
}
