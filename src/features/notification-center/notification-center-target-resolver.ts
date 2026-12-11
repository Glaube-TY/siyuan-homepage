import { getHostI18n } from "@/i18n/pluginI18n";
import {
  getNotificationDeviceId,
  isDesktopNotificationRuntime,
  isMobileNotificationRuntime,
} from "./notification-center-device";
import { loadNotificationCenterSettings } from "./notification-center-settings-store";
import type {
  NotificationCenterSettings,
  NotificationDeliveryError,
  NotificationDeliveryTarget,
  NotificationResolvedTarget,
  NotificationTargetOption,
} from "./types";

export function normalizeNotificationDeliveryTargets(value: unknown): NotificationDeliveryTarget[] {
  if (!Array.isArray(value)) return [];
  const result: NotificationDeliveryTarget[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const item = raw as Record<string, unknown>;
    let target: NotificationDeliveryTarget | undefined;
    if (item.kind === "desktop") target = { kind: "desktop" };
    else if (item.kind === "mobile") target = { kind: "mobile" };
    else if (item.kind === "external-default") target = { kind: "external-default" };
    else if (item.kind === "external" && typeof item.channelId === "string" && item.channelId.trim()) {
      target = { kind: "external", channelId: item.channelId.trim() };
    }
    if (!target) continue;
    const key = target.kind === "external" ? `external:${target.channelId}` : target.kind;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(target);
    }
  }
  return result;
}

function unavailable(targetKey: string, targetKind: "desktop" | "mobile" | "external", title: string, code: string, message: string, channelId?: string): NotificationDeliveryError {
  return { targetKey, targetKind, targetTitle: title, channelId, status: "skipped", code, message };
}

export function resolveNotificationTargets(
  requested: NotificationDeliveryTarget[],
  settings: NotificationCenterSettings,
): { resolved: NotificationResolvedTarget[]; unresolved: NotificationDeliveryError[] } {
  const normalized = normalizeNotificationDeliveryTargets(requested);
  const deviceId = getNotificationDeviceId();
  const resolved: NotificationResolvedTarget[] = [];
  const unresolved: NotificationDeliveryError[] = [];
  const addExternal = (channelId: string): void => {
    const channel = settings.external.channels.find((item) => item.id === channelId);
    const key = `external:${channelId}`;
    if (!channel) {
      unresolved.push(unavailable(key, "external", getHostI18n().t("notifications.center.unavailableExternalChannel", { value1: String(channelId) }), "channel_not_found", getHostI18n().t("notifications.center.notificationChannelNotFound"), channelId));
    } else if (!settings.external.enabled) {
      unresolved.push(unavailable(key, "external", channel.title, "external_disabled", getHostI18n().t("notifications.center.externalNotificationsAreOff"), channelId));
    } else if (!channel.enabled) {
      unresolved.push(unavailable(key, "external", channel.title, "channel_disabled", getHostI18n().t("notifications.center.thisNotificationChannelIsDisabled"), channelId));
    } else if (!resolved.some((item) => item.targetKey === key)) {
      resolved.push({ targetKey: key, targetKind: "external", targetTitle: channel.title, channelId, channel });
    }
  };

  for (const target of normalized) {
    if (target.kind === "desktop") {
      const key = `desktop:${deviceId}`;
      if (!settings.desktop.enabled) unresolved.push(unavailable(key, "desktop", getHostI18n().t("notifications.center.desktopNotifications"), "desktop_disabled", getHostI18n().t("notifications.center.desktopNotificationsAreOff")));
      else if (!isDesktopNotificationRuntime()) unresolved.push(unavailable(key, "desktop", getHostI18n().t("notifications.center.desktopNotifications"), "desktop_unavailable", getHostI18n().t("notifications.center.thisDeviceDoesNotSupportDesktopNotifications")));
      else resolved.push({ targetKey: key, targetKind: "desktop", targetTitle: getHostI18n().t("notifications.center.desktopNotifications"), deviceId });
    } else if (target.kind === "mobile") {
      const key = `mobile:${deviceId}`;
      if (!settings.mobile.enabled) unresolved.push(unavailable(key, "mobile", getHostI18n().t("notifications.center.mobileNotifications"), "mobile_disabled", getHostI18n().t("notifications.center.mobileNotificationsAreOff")));
      else if (!isMobileNotificationRuntime()) unresolved.push(unavailable(key, "mobile", getHostI18n().t("notifications.center.mobileNotifications"), "mobile_unavailable", getHostI18n().t("notifications.center.openSiyuanOnAMobileDeviceToUseThisChannel")));
      else resolved.push({ targetKey: key, targetKind: "mobile", targetTitle: getHostI18n().t("notifications.center.mobileNotifications"), deviceId });
    } else if (target.kind === "external") {
      addExternal(target.channelId);
    } else {
      const ids = settings.external.defaultChannelIds.length > 0
        ? settings.external.defaultChannelIds
        : settings.external.channels.filter((item) => item.enabled).map((item) => item.id);
      if (ids.length === 0) unresolved.push(unavailable("external:default", "external", getHostI18n().t("notifications.center.defaultExternalChannels"), "no_enabled_channels", getHostI18n().t("notifications.center.noEnabledDefaultExternalChannels")));
      else ids.forEach(addExternal);
    }
  }
  return { resolved, unresolved };
}

export async function getNotificationTargetOptions(selected: NotificationDeliveryTarget[] = []): Promise<NotificationTargetOption[]> {
  const settings = await loadNotificationCenterSettings();
  const selectedUnknownIds = normalizeNotificationDeliveryTargets(selected)
    .filter((target): target is { kind: "external"; channelId: string } => target.kind === "external")
    .map((target) => target.channelId)
    .filter((id) => !settings.external.channels.some((channel) => channel.id === id));
  return [
    {
      key: "desktop",
      kind: "desktop",
      title: getHostI18n().t("notifications.center.desktopNotifications"),
      enabled: settings.desktop.enabled,
      availableOnCurrentDevice: isDesktopNotificationRuntime(),
      reason: settings.desktop.enabled ? undefined : getHostI18n().t("notifications.center.disabledInNotificationCenter"),
    },
    {
      key: "mobile",
      kind: "mobile",
      title: getHostI18n().t("notifications.center.mobileNotifications"),
      enabled: settings.mobile.enabled,
      availableOnCurrentDevice: isMobileNotificationRuntime(),
      reason: settings.mobile.enabled ? undefined : getHostI18n().t("notifications.center.disabledInNotificationCenter"),
    },
    {
      key: "external-default",
      kind: "external-default",
      title: getHostI18n().t("notifications.center.defaultExternalChannels"),
      enabled: settings.external.enabled,
      availableOnCurrentDevice: true,
      reason: settings.external.enabled ? undefined : getHostI18n().t("notifications.center.disabledInNotificationCenter"),
    },
    ...settings.external.channels.map((channel) => ({
      key: `external:${channel.id}`,
      kind: "external" as const,
      channelId: channel.id,
      title: getHostI18n().t("notifications.center.externalChannelName", {
        channel: channel.type === "feishu" ? getHostI18n().t("notifications.center.feishu") : "Webhook",
        name: channel.title,
      }),
      enabled: settings.external.enabled && channel.enabled,
      availableOnCurrentDevice: true,
      reason: settings.external.enabled && channel.enabled ? undefined : getHostI18n().t("notifications.center.disabledInNotificationCenter"),
    })),
    ...selectedUnknownIds.map((channelId) => ({
      key: `external:${channelId}`,
      kind: "external" as const,
      channelId,
      title: getHostI18n().t("notifications.center.unavailableExternalChannel", { value1: String(channelId) }),
      enabled: false,
      availableOnCurrentDevice: false,
      reason: getHostI18n().t("notifications.center.channelNotFound"),
    })),
  ];
}

export async function hasResolvableTargetsForCurrentRuntime(targets: NotificationDeliveryTarget[]): Promise<boolean> {
  const settings = await loadNotificationCenterSettings();
  return resolveNotificationTargets(targets, settings).resolved.length > 0;
}

