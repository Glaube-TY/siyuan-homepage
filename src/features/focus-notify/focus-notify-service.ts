import { getHostI18n } from "@/i18n/pluginI18n";
import { notificationCenter } from "@/features/notification-center";
import { loadFocusNotifySettings } from "./focus-notify-settings-store";
import type {
  BreakCompletedNotificationInput,
  FocusCompletedNotificationInput,
  FocusNotifyRuleType,
} from "./types";

function formatDuration(seconds: number): string {
  const safeSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = safeSeconds % 60;
  if (minutes === 0) return getHostI18n().t("notifications.business.s", { value1: String(remainder) });
  return remainder === 0 ? getHostI18n().t("widget.time.min3", { value1: String(minutes) }) : getHostI18n().t("notifications.business.minS", { value1: String(minutes), value2: String(remainder) });
}

async function loadEnabledRule(type: FocusNotifyRuleType) {
  const settings = await loadFocusNotifySettings();
  if (!settings.enabled) return null;
  const rule = settings.rules.find((item) => item.type === type);
  return rule?.enabled && rule.deliveryTargets.length > 0 ? rule : null;
}

export async function sendFocusCompletedNotification(input: FocusCompletedNotificationInput): Promise<void> {
  const rule = await loadEnabledRule("focus_completed");
  if (!rule) return;
  const result = await notificationCenter.notify({
    source: "focus",
    sourceId: input.sessionId,
    type: "focus_completed",
    title: rule.title || getHostI18n().t("notifications.business.focusFinished"),
    content: getHostI18n().t("notifications.business.plannedFocusTimeActualFocusTime", { value1: String(formatDuration(input.plannedSeconds)), value2: String(formatDuration(input.actualFocusSeconds)) }),
    level: "success",
    occurrenceKey: `focus:completed:${input.sessionId}`,
    extra: {
      type: "focus_completed",
      plannedSeconds: input.plannedSeconds,
      actualFocusSeconds: input.actualFocusSeconds,
    },
  }, { targets: rule.deliveryTargets, reason: "focus-completed" });
  if (!result.ok) console.warn("[focus-notify] 专注结束通知未完成投递", result.errors);
}

export async function sendBreakCompletedNotification(input: BreakCompletedNotificationInput): Promise<void> {
  const rule = await loadEnabledRule("break_completed");
  if (!rule) return;
  const result = await notificationCenter.notify({
    source: "focus",
    sourceId: input.cycleId,
    type: "break_completed",
    title: rule.title || getHostI18n().t("notifications.business.breakFinished"),
    content: getHostI18n().t("notifications.business.breakDuration", { value1: String(formatDuration(input.breakSeconds)) }),
    level: "info",
    occurrenceKey: `focus:break-completed:${input.cycleId}`,
    extra: { type: "break_completed", breakSeconds: input.breakSeconds },
  }, { targets: rule.deliveryTargets, reason: "focus-break-completed" });
  if (!result.ok) console.warn("[focus-notify] 休息结束通知未完成投递", result.errors);
}
