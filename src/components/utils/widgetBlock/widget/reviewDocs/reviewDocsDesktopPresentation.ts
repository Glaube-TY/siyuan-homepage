import type { ReviewItem, ReviewPriority, ReviewSortBy } from "./reviewDocsTypes";

export function reviewFilterCount(
    category: string,
    priority: ReviewPriority | "all",
    sort: ReviewSortBy,
    defaultSort: ReviewSortBy,
): number {
    return Number(Boolean(category)) + Number(Boolean(priority) && priority !== "all") + Number(sort !== defaultSort);
}

export function desktopReviewTitle(item: Pick<ReviewItem, "title" | "hpath" | "path">, showPath: boolean): string {
    const path = item.hpath || item.path;
    const hasParentPath = path.split("/").filter(Boolean).length > 1 && path !== `/${item.title}`;
    return showPath && hasParentPath ? `${item.title}\n${path}` : item.title;
}

export function desktopReviewStatus(item: Pick<ReviewItem, "dueStatus" | "overdueDays">, daysUntilReview: number) {
    if (item.dueStatus === "overdue") return { label: "逾期", detail: `${item.overdueDays} 天` };
    if (item.dueStatus === "today") return { label: "今日", detail: "" };
    return { label: "未来", detail: daysUntilReview > 0 ? `${daysUntilReview} 天` : "" };
}
