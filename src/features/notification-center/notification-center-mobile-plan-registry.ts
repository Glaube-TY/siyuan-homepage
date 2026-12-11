import { getHostI18n } from "@/i18n/pluginI18n";
import type { MobileNotificationPlanProvider } from "./types";

const providers = new Map<string, MobileNotificationPlanProvider>();

export function registerMobileNotificationPlanProvider(provider: MobileNotificationPlanProvider): () => void {
  if (!provider.id.trim()) throw new Error(getHostI18n().t("notifications.center.mobilePlanProviderNeedsAnId"));
  if (!provider.source.trim()) throw new Error(getHostI18n().t("notifications.center.mobilePlanProviderNeedsASource"));
  providers.set(provider.id, provider);
  return () => {
    if (providers.get(provider.id) === provider) providers.delete(provider.id);
  };
}

export function getMobileNotificationPlanProviders(): MobileNotificationPlanProvider[] {
  return [...providers.values()];
}

export function clearMobileNotificationPlanProviders(): void {
  providers.clear();
}
