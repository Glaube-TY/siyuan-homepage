import { getHostI18n } from "@/i18n/pluginI18n";
import { setKbSensitiveSecretCryptoPlugin } from "@/features/kb/services/settings/kb-sensitive-secret-crypto";
import { isHomepageEntitlementGranted } from "@/features/entitlement/homepage-entitlement";

let pluginInstance: any = null;

export function getNotificationCenterPremiumRequiredMessage(): string {
  return getHostI18n().t("notifications.center.vipRequired");
}

export function setNotificationCenterPlugin(plugin: any): void {
  pluginInstance = plugin;
  setKbSensitiveSecretCryptoPlugin(plugin);
}

export function getNotificationCenterPlugin(): any {
  if (!pluginInstance) throw new Error(getHostI18n().t("notifications.center.notificationCenterIsNotInitialized"));
  return pluginInstance;
}

export function isNotificationCenterFeatureAvailable(): boolean {
  return pluginInstance !== null && isHomepageEntitlementGranted();
}

export function assertNotificationCenterFeatureAvailable(): void {
  if (isNotificationCenterFeatureAvailable()) return;
  throw Object.assign(new Error(getNotificationCenterPremiumRequiredMessage()), {
    code: "premium_required",
  });
}
