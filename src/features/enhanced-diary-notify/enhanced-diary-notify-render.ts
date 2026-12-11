import { getHostI18n } from "@/i18n/pluginI18n";
import type { EnhancedDiaryNotifySettings } from "./types";
import type { EnhancedDiaryWorkspaceProject } from "@/components/utils/widgetBlock/widget/enhancedDiary/workspace/enhancedDiaryWorkspaceData";
import type { EnhancedDiaryWorkspaceTask } from "@/components/utils/widgetBlock/widget/enhancedDiary/workspace/enhancedDiaryWorkspaceTaskService";

export function renderTodayDiaryMissingContent(): string {
  return getHostI18n().t("notifications.business.takeFiveMinutesToRecordTodaySHighlightsInEnhanced");
}

export function renderYesterdayReviewMissingContent(): string {
  return getHostI18n().t("notifications.business.yesterdaySReviewIsIncompleteReviewTheHighlightsAndRemaining");
}

export function renderUnmigratedTasksDigestContent(
  tasks: Array<{ id: string; taskname: string }>,
  settings: EnhancedDiaryNotifySettings,
): string {
  const max = settings.maxItemsPerMessage;
  const visible = tasks.slice(0, max);
  const lines = [getHostI18n().t("notifications.business.tasksYouMayWantToMove", { value1: String(tasks.length) }), ""];
  visible.forEach((task, index) => {
    lines.push(`${index + 1}. ${task.taskname}`);
  });
  const hidden = tasks.length - visible.length;
  if (hidden > 0) {
    lines.push("", getHostI18n().t("notifications.business.moreItemsOpenSiyuanToSeeAll", { value1: String(hidden) }));
  }
  return lines.join("\n");
}

export function renderWeeklyReviewReminderContent(): string {
  return getHostI18n().t("notifications.business.itSTimeForYourWeeklyReviewTake10Minutes");
}

export function renderReviewDueContent(label: string, dateOrRange: string): string {
  return getHostI18n().t("notifications.business.isIncompleteOpenEnhancedDiaryToContinue", { value1: String(label), value2: String(dateOrRange) });
}

export function renderWorkspaceTasksContent(tasks: EnhancedDiaryWorkspaceTask[], settings: EnhancedDiaryNotifySettings): string {
  const visible = tasks.slice(0, settings.maxItemsPerMessage);
  const lines = [getHostI18n().t("notifications.business.workspaceTasksToReview", { value1: String(tasks.length) }), ""];
  visible.forEach((task, index) => lines.push(`${index + 1}. ${task.taskname}${task.sourceDate ? `（来源 ${task.sourceDate}）` : ""}`));
  if (tasks.length > visible.length) lines.push("", getHostI18n().t("notifications.business.moreItems", { value1: String(tasks.length - visible.length) }));
  return lines.join("\n");
}

function projectLine(project: EnhancedDiaryWorkspaceProject, settings: EnhancedDiaryNotifySettings): string {
  const pathText = project.documentPath || project.path.join(" / ");
  const path = settings.includeProjectPath && pathText ? getHostI18n().t("notifications.business.path", { value1: String(pathText) }) : "";
  const activity = project.lastActivityDate || getHostI18n().t("notifications.business.none");
  const inactive = project.inactiveDays == null ? getHostI18n().t("workspaces.diary.noActivity") : getHostI18n().t("workspaces.countdown.days", { value1: String(project.inactiveDays) });
  const link = settings.includeSiyuanLink ? `｜siyuan://blocks/${project.rootProjectId}` : "";
  return getHostI18n().t("notifications.business.openOverdueLastActivityInactive", { value1: String(project.name), value2: String(project.openTaskCount), value3: String(project.overdueTaskCount), value4: String(activity), value5: String(inactive), value6: String(path), value7: String(link) });
}

export function renderProjectDigestContent(
  projects: EnhancedDiaryWorkspaceProject[],
  settings: EnhancedDiaryNotifySettings,
  completed = false,
): string {
  const visible = projects.slice(0, settings.maxItemsPerMessage);
  const lines = visible.map((project, index) => `${index + 1}. ${projectLine(project, settings)}${completed ? getHostI18n().t("notifications.business.projectCompleted") : ""}`);
  if (projects.length > visible.length) lines.push(getHostI18n().t("notifications.business.moreProjects", { value1: String(projects.length - visible.length) }));
  return lines.join("\n");
}

export function renderProjectWeeklyContent(stats: {
  activeProjects: number; activeThisWeek: number; overdueProjects: number; staleProjects: number; openTasks: number;
}): string {
  return [getHostI18n().t("notifications.business.activeProjects", { value1: String(stats.activeProjects) }), getHostI18n().t("notifications.business.activeThisWeek", { value1: String(stats.activeThisWeek) }), getHostI18n().t("notifications.business.projectsWithOverdueTasks", { value1: String(stats.overdueProjects) }), getHostI18n().t("notifications.business.inactiveProjectsDetail2", { value1: String(stats.staleProjects) }), getHostI18n().t("notifications.business.openTasks", { value1: String(stats.openTasks) })].join("\n");
}

export function buildSiyuanLink(docId: string | undefined, include: boolean): string | undefined {
  if (!include || !docId) return undefined;
  return `siyuan://blocks/${docId}`;
}
