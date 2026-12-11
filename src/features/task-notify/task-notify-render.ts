import { getHostI18n } from "@/i18n/pluginI18n";
import type { TaskNotifySettings, TaskNotifyTask } from "./types";

function taskSiyuanUrl(task: TaskNotifyTask): string {
  return `siyuan://blocks/${task.id}`;
}

export function renderTaskReminderContent(task: TaskNotifyTask, scheduledAt: string, settings: TaskNotifySettings): string {
  const lines = [
    getHostI18n().t("notifications.business.reminderFor", { value1: String(task.taskname) }),
    getHostI18n().t("notifications.business.scheduled", { value1: String(scheduledAt) }),
    task.parsed.deadline ? getHostI18n().t("notifications.business.dueDetail", { value1: String(task.parsed.deadline) }) : "",
    task.parsed.priority ? getHostI18n().t("notifications.business.priority", { value1: String(task.parsed.priority) }) : "",
    settings.includeSourcePath && task.hpath ? getHostI18n().t("notifications.business.source", { value1: String(task.hpath) }) : "",
    settings.includeSiyuanLink ? getHostI18n().t("notifications.center.link", { value1: String(taskSiyuanUrl(task)) }) : "",
  ].filter(Boolean);
  return lines.join("\n");
}

export function renderTaskDigestContent(tasks: TaskNotifyTask[], settings: TaskNotifySettings): string {
  const max = settings.maxTasksPerMessage;
  const visible = tasks.slice(0, max);
  const lines = [getHostI18n().t("notifications.business.tasksTotalShowing", { value1: String(tasks.length), value2: String(visible.length) }), ""];
  visible.forEach((task, index) => {
    lines.push(`${index + 1}. ${task.taskname}`);
    const meta = [
      task.parsed.deadline ? getHostI18n().t("notifications.business.dueDetail", { value1: String(task.parsed.deadline) }) : "",
      task.parsed.priority ? getHostI18n().t("notifications.business.priority", { value1: String(task.parsed.priority) }) : "",
      settings.includeSourcePath && task.hpath ? getHostI18n().t("notifications.business.source", { value1: String(task.hpath) }) : "",
      settings.includeSiyuanLink ? getHostI18n().t("notifications.center.link", { value1: String(taskSiyuanUrl(task)) }) : "",
    ].filter(Boolean);
    if (meta.length > 0) lines.push(`   ${meta.join(getHostI18n().t("notifications.business.joinFields"))}`);
  });
  const hidden = tasks.length - visible.length;
  if (hidden > 0) {
    lines.push("", getHostI18n().t("notifications.business.moreTasksOpenSiyuanToSeeAll", { value1: String(hidden) }));
  }
  return lines.join("\n");
}
