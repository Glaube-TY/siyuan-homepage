import { getHostI18n } from "@/i18n/pluginI18n";
import {
  formatCountdownOccurrenceDate,
  formatCountdownOriginalDate,
  resolveCountdownOccurrence,
} from "@/components/utils/widgetBlock/widget/countdown/countdownDateEngine";
import {
  DEFAULT_COUNTDOWN_DISPLAY_PREFERENCES,
  type CountdownDisplayPreferences,
  type CountdownEventRecord,
} from "@/components/utils/widgetBlock/widget/countdown/countdownTypes";
import type {
  AdvanceEventMatch,
  UpcomingEventMatch,
} from "./countdown-notify-rules";

function suffix(event: CountdownEventRecord): string {
  const { t, language } = getHostI18n();
  const marker = event.kind === "birthday"
    ? t("notifications.business.birthday")
    : event.kind === "anniversary"
      ? t("notifications.business.anniversary")
      : "";
  return marker && (language === "en" ? " " : "") + marker;
}
export function renderTodayEventContent(
  event: CountdownEventRecord,
  now = new Date(),
  preferences: CountdownDisplayPreferences =
    DEFAULT_COUNTDOWN_DISPLAY_PREFERENCES,
): string {
  const occurrence = resolveCountdownOccurrence(event, now);
  const date = occurrence
    ? formatCountdownOccurrenceDate(occurrence, preferences)
    : formatCountdownOriginalDate(event, preferences);
  return `${event.name} — ${date}${suffix(event)}`;
}
export function renderAdvanceEventContent(
  match: AdvanceEventMatch,
  preferences: CountdownDisplayPreferences =
    DEFAULT_COUNTDOWN_DISPLAY_PREFERENCES,
): string {
  return getHostI18n().t("notifications.business.daysToGoOn", { value1: String(match.event.name), value2: getHostI18n().t("notifications.business.daysRemaining", { count: match.daysLeft }), value3: String(formatCountdownOccurrenceDate(match.occurrence, preferences)), value4: String(suffix(match.event)) });
}
export function renderUpcomingDigestContent(
  matches: UpcomingEventMatch[],
  maxEvents: number,
  preferences: CountdownDisplayPreferences =
    DEFAULT_COUNTDOWN_DISPLAY_PREFERENCES,
): string {
  const shown = matches.slice(0, maxEvents);
  const lines = shown.map(
    (match) =>
      getHostI18n().t("notifications.business.on", { value1: String(match.event.name), value2: String(match.daysLeft === 0 ? getHostI18n().t("workspaces.calendar.today") : getHostI18n().t("notifications.business.daysRemaining", { count: match.daysLeft })), value3: String(formatCountdownOccurrenceDate(match.occurrence, preferences)), value4: String(suffix(match.event)) }),
  );
  const remaining = matches.length - shown.length;
  if (remaining > 0)
    lines.push(getHostI18n().t("notifications.business.moreEventsOpenSiyuanToSeeAll", { value1: String(remaining) }));
  return getHostI18n().t("notifications.business.anniversaryDigest", { value1: String(matches.length), value2: String(lines.join("\n")) });
}
