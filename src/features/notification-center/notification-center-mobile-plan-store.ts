import { getHostI18n } from "@/i18n/pluginI18n";
import { z } from "zod";
import { getNotificationDeviceId, getSafeNotificationDeviceFileName } from "./notification-center-device";
import { readPluginJsonFileChecked, writePluginJsonFileChecked } from "@/components/utils/widgetBlock/widget/sharedLocalStorage/sharedLocalStorage";
import { getNotificationCenterPlugin } from "./notification-center-plugin";
import type { MobileNotificationPlanFile, MobileNotificationPlanRecord } from "./types";

export function getCurrentDeviceMobilePlanKey(): string {
  return `notification-center/mobile-plans/${getSafeNotificationDeviceFileName()}.json`;
}

function emptyFile(): MobileNotificationPlanFile {
  return {
    schema: "siyuan-homepage-notification-mobile-plans",
    version: 1,
    revision: 0,
    updatedAt: new Date().toISOString(),
    deviceId: getNotificationDeviceId(),
    plans: {},
  };
}

const mobilePlanRecordSchema: z.ZodSchema<MobileNotificationPlanRecord> = z.object({
  planKey: z.string().min(1),
  source: z.string().min(1),
  ruleId: z.string().min(1),
  occurrenceKey: z.string().min(1),
  scheduledAt: z.string().min(1),
  notificationId: z.number(),
  payloadHash: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const mobilePlanFileSchema: z.ZodSchema<MobileNotificationPlanFile> = z.object({
  schema: z.literal("siyuan-homepage-notification-mobile-plans"),
  version: z.literal(1),
  revision: z.number(),
  updatedAt: z.string(),
  deviceId: z.string(),
  plans: z.record(z.string(), mobilePlanRecordSchema),
  pendingCancellationIds: z.array(z.number()).optional(),
});

function assertCurrentDevice(file: MobileNotificationPlanFile): void {
  if (file.deviceId !== getNotificationDeviceId()) {
    throw new Error(getHostI18n().t("notifications.center.fileBelongsToAnotherDeviceAndWasKeptBackUp"));
  }
}

export async function loadCurrentDeviceMobilePlans(): Promise<MobileNotificationPlanFile> {
  const raw = await readPluginJsonFileChecked(getNotificationCenterPlugin(), getCurrentDeviceMobilePlanKey());
  if (raw === null) return emptyFile();
  const parsed = mobilePlanFileSchema.safeParse(raw);
  if (!parsed.success) throw new Error(getHostI18n().t("notifications.center.invalidMobilePlanFileBackUpPluginDataBeforeRepairing"));
  assertCurrentDevice(parsed.data);
  return parsed.data;
}

export async function saveCurrentDeviceMobilePlans(file: MobileNotificationPlanFile): Promise<MobileNotificationPlanFile> {
  assertCurrentDevice(file);
  const next = mobilePlanFileSchema.parse({ ...file, revision: file.revision + 1, updatedAt: new Date().toISOString() });
  await writePluginJsonFileChecked(getNotificationCenterPlugin(), getCurrentDeviceMobilePlanKey(), next);
  return next;
}
