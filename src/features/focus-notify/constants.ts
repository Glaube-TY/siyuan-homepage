import { getHostI18n } from "@/i18n/pluginI18n";
import type { FocusNotifySettings } from "./types";

export const FOCUS_NOTIFY_SETTINGS_KEY = "focusNotifySettings.json";
export const FOCUS_NOTIFY_SETTINGS_CHANGED_EVENT = "focus-notify-settings-changed";

export function createDefaultFocusNotifySettings(): FocusNotifySettings {
  return {
    version: 1,
    enabled: true,
    rules: [
      {
        id: "focus-completed",
        type: "focus_completed",
        enabled: true,
        title: getHostI18n().t("notifications.business.focusFinished"),
        deliveryTargets: [{ kind: "desktop" }],
      },
      {
        id: "break-completed",
        type: "break_completed",
        enabled: true,
        title: getHostI18n().t("notifications.business.breakFinished"),
        deliveryTargets: [{ kind: "desktop" }],
      },
    ],
  };
}
