import type { I18n } from "@/i18n/createI18n";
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

export function desktopReviewStatus(item: Pick<ReviewItem, "dueStatus" | "overdueDays">, daysUntilReview: number, translate: I18n["t"]) {
    if (item.dueStatus === "overdue") return { label: translate("workspaces.review.overdue"), detail: translate("workspaces.review.daysUntil", { value1: item.overdueDays }) };
    if (item.dueStatus === "today") return { label: translate("workspaces.review.today"), detail: "" };
    return { label: translate("workspaces.review.upcoming"), detail: daysUntilReview > 0 ? translate("workspaces.review.daysUntil", { value1: daysUntilReview }) : "" };
}
