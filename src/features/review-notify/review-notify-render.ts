import { getHostI18n } from "@/i18n/pluginI18n";
import type { StaticMessageKey } from "@/i18n/createI18n";
import type { ReviewItem, ReviewPriority } from "@/components/utils/widgetBlock/widget/reviewDocs/reviewDocsTypes";
import { reviewOverdueDays } from "./review-notify-rules";
import type { ReviewNotifySettings } from "./types";

const priorityKeys = { high: "settings.high", medium: "settings.medium", low: "settings.low", "": "notifications.business.notSet" } as const satisfies Record<ReviewPriority, StaticMessageKey>;

function itemPath(item: ReviewItem): string {
  return item.hpath || item.path || "";
}

export function renderReviewDigestContent(items: ReviewItem[], settings: ReviewNotifySettings, scheduledDate: string, overdue = false): string {
  const visible = items.slice(0, settings.maxItemsPerMessage);
  const lines = [getHostI18n().t("notifications.business.reviewItems", { value1: String(items.length) }), ""];
  visible.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.title || item.content || item.id}`);
    const meta = [
      getHostI18n().t("notifications.business.due", { value1: String(item.attrs.nextDate) }),
      getHostI18n().t("notifications.business.priority", { value1: getHostI18n().t(priorityKeys[item.attrs.priority]) }),
      overdue ? getHostI18n().t("notifications.business.daysOverdue", { value1: String(reviewOverdueDays(item, scheduledDate)) }) : "",
      settings.includePath && itemPath(item) ? getHostI18n().t("notifications.business.pathDetail", { value1: String(itemPath(item)) }) : "",
      settings.includeNote && item.attrs.note ? getHostI18n().t("notifications.business.note", { value1: String(item.attrs.note) }) : "",
    ].filter(Boolean);
    lines.push(`   ${meta.join(getHostI18n().t("notifications.business.joinFields"))}`);
  });
  const hidden = items.length - visible.length;
  if (hidden > 0) lines.push("", getHostI18n().t("notifications.business.moreItemsDetail", { value1: String(hidden) }));
  return lines.join("\n");
}

export function renderReviewItemContent(item: ReviewItem, settings: ReviewNotifySettings): string {
  return [
    getHostI18n().t("notifications.business.title", { value1: String(item.title || item.content || item.id) }),
    getHostI18n().t("notifications.business.dueDate", { value1: String(item.attrs.nextDate) }),
    getHostI18n().t("notifications.business.category", { value1: item.attrs.category || getHostI18n().t("workspaces.review.uncategorized") }),
    getHostI18n().t("notifications.business.priority", { value1: getHostI18n().t(priorityKeys[item.attrs.priority]) }),
    settings.includePath && itemPath(item) ? getHostI18n().t("notifications.business.pathDetail", { value1: String(itemPath(item)) }) : "",
    settings.includeNote && item.attrs.note ? getHostI18n().t("notifications.business.note", { value1: String(item.attrs.note) }) : "",
    settings.includeSiyuanLink ? getHostI18n().t("notifications.business.linkSiyuanBlocks", { value1: String(item.id) }) : "",
  ].filter(Boolean).join("\n");
}
