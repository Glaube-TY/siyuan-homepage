import { getHostI18n } from "@/i18n/pluginI18n";
import { cancelScheduledMobileNotification, scheduleMobileNotification } from "./channels/mobile-local-channel";
import { NOTIFICATION_CENTER_MOBILE_PLANS_CHANGED_EVENT } from "./constants";
import { getNotificationDeviceId, isMobileNotificationRuntime } from "./notification-center-device";
import { recordNotificationDelivery } from "./notification-center-history-store";
import { notificationLockName, withNotificationLock } from "./notification-center-locks";
import { getMobileNotificationPlanProviders } from "./notification-center-mobile-plan-registry";
import { loadCurrentDeviceMobilePlans, saveCurrentDeviceMobilePlans } from "./notification-center-mobile-plan-store";
import { isNotificationCenterFeatureAvailable, loadNotificationCenterSettings } from "./notification-center-settings-store";
import type {
  MobileNotificationPlanFile,
  MobileNotificationPlanRecord,
  MobileNotificationPlanRequest,
  MobilePlanRuntimeStatus,
  NotificationDeliveryResult,
  NotificationSource,
} from "./types";
import { broadcastNotificationCenterEvent } from "./notification-center-events";

let refreshTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
let reconcileRequested = false;
let forceRebuildRequested = false;
let premiumRevocationRequested = false;
let reconcileQueuePromise: Promise<MobilePlanRuntimeStatus> | null = null;
let runtimeStatus: MobilePlanRuntimeStatus = { planCount: 0 };

function payloadHash(plan: MobileNotificationPlanRequest, timeoutType: "default" | "never"): string {
  const value = JSON.stringify({
    title: plan.event.title,
    content: plan.event.content,
    scheduledAt: plan.scheduledAt,
    level: plan.event.level,
    timeoutType,
  });
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function updateStatus(file: MobileNotificationPlanFile, error?: unknown): MobilePlanRuntimeStatus {
  const plans = Object.values(file.plans).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  runtimeStatus = {
    planCount: plans.length,
    nextScheduledAt: plans[0]?.scheduledAt,
    lastReconciledAt: new Date().toISOString(),
    lastError: error ? (error instanceof Error ? error.message : String(error)) : undefined,
  };
  return { ...runtimeStatus };
}

function readableError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function emitMobilePlansChanged(file: MobileNotificationPlanFile): void {
  const detail = { planCount: Object.keys(file.plans).length };
  const runtime = globalThis as typeof globalThis & { CustomEvent?: typeof CustomEvent };
  if (typeof runtime.dispatchEvent === "function" && runtime.CustomEvent) {
    runtime.dispatchEvent(new runtime.CustomEvent(NOTIFICATION_CENTER_MOBILE_PLANS_CHANGED_EVENT, { detail }));
  }
  broadcastNotificationCenterEvent(NOTIFICATION_CENTER_MOBILE_PLANS_CHANGED_EVENT, detail);
}

function warnPlanFailure(warnings: string[], message: string, error: unknown): void {
  const warning = `${message}：${readableError(error)}`;
  warnings.push(warning);
  console.warn(`[notification-center] ${warning}`, error);
}

function tryCancelNotification(notificationId: number, warnings: string[]): boolean {
  try {
    cancelScheduledMobileNotification(notificationId);
    return true;
  } catch (error) {
    warnPlanFailure(warnings, getHostI18n().t("notifications.center.couldNotCancelMobileNotificationRetryingAtTheNextRefresh", { value1: String(notificationId) }), error);
    return false;
  }
}

async function retryPendingCancellations(
  file: MobileNotificationPlanFile,
  warnings: string[],
  onlyNotificationId?: number,
): Promise<MobileNotificationPlanFile> {
  const pendingIds = file.pendingCancellationIds ?? [];
  if (pendingIds.length === 0) return file;
  const activeIds = new Set(Object.values(file.plans).map((plan) => plan.notificationId));
  const remaining = [...new Set(pendingIds)].filter((id) => {
    if (onlyNotificationId !== undefined && id !== onlyNotificationId) return true;
    return !activeIds.has(id) && !tryCancelNotification(id, warnings);
  });
  if (remaining.length === pendingIds.length) return file;
  try {
    return await saveCurrentDeviceMobilePlans({ ...file, pendingCancellationIds: remaining });
  } catch (error) {
    warnPlanFailure(warnings, getHostI18n().t("notifications.center.couldNotVerifyThePendingCancellations"), error);
    return loadCurrentDeviceMobilePlans();
  }
}

async function scheduleAndPersist(
  file: MobileNotificationPlanFile,
  plan: MobileNotificationPlanRequest,
  timeoutType: "default" | "never",
  warnings: string[],
): Promise<MobileNotificationPlanFile> {
  const existing = file.plans[plan.planKey];
  let notificationId: number;
  try {
    notificationId = await scheduleMobileNotification(plan.event, plan.scheduledAt, timeoutType);
  } catch (error) {
    warnPlanFailure(warnings, getHostI18n().t("notifications.center.couldNotRegisterMobilePlan", { value1: String(plan.planKey) }), error);
    return file;
  }

  const now = new Date().toISOString();
  const record: MobileNotificationPlanRecord = {
    planKey: plan.planKey,
    source: plan.source,
    ruleId: plan.ruleId,
    occurrenceKey: plan.event.occurrenceKey,
    scheduledAt: plan.scheduledAt,
    notificationId,
    payloadHash: payloadHash(plan, timeoutType),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  const pendingCancellationIds = new Set(file.pendingCancellationIds);
  pendingCancellationIds.delete(notificationId);
  if (existing && existing.notificationId !== notificationId) pendingCancellationIds.add(existing.notificationId);
  let saved: MobileNotificationPlanFile;
  try {
    saved = await saveCurrentDeviceMobilePlans({
      ...file,
      plans: { ...file.plans, [plan.planKey]: record },
      pendingCancellationIds: [...pendingCancellationIds],
    });
  } catch (error) {
    warnPlanFailure(warnings, getHostI18n().t("notifications.center.couldNotVerifySavedMobilePlan", { value1: String(plan.planKey) }), error);
    const current = await loadCurrentDeviceMobilePlans();
    const isTracked = current.pendingCancellationIds?.includes(notificationId)
      || Object.values(current.plans).some((item) => item.notificationId === notificationId);
    if (isTracked) {
      return existing && JSON.stringify(current.plans[plan.planKey]) === JSON.stringify(record)
        ? retryPendingCancellations(current, warnings, existing.notificationId)
        : current;
    }
    if (tryCancelNotification(notificationId, warnings)) return current;
    return saveCurrentDeviceMobilePlans({ ...current, pendingCancellationIds: [...(current.pendingCancellationIds ?? []), notificationId] });
  }
  if (existing) return retryPendingCancellations(saved, warnings, existing.notificationId);

  try {
    const delivery: NotificationDeliveryResult = {
      targetKey: `mobile:${getNotificationDeviceId()}`,
      targetKind: "mobile",
      targetTitle: getHostI18n().t("notifications.center.mobileNotifications"),
      deviceId: getNotificationDeviceId(),
      notificationId,
      status: "scheduled",
    };
    await recordNotificationDelivery({ ...plan.event, scheduledAt: plan.scheduledAt }, plan.event.id ?? `mobile-plan:${plan.planKey}`, delivery, undefined, record.payloadHash);
  } catch (error) {
    warnPlanFailure(warnings, getHostI18n().t("notifications.center.couldNotSaveHistoryForMobilePlan", { value1: String(plan.planKey) }), error);
  }
  return saved;
}

interface DesiredPlansBuildResult {
  desiredPlans: Map<string, MobileNotificationPlanRequest>;
  failedSources: Set<NotificationSource>;
  warnings: string[];
  allProvidersFailed: boolean;
}

async function buildDesiredPlans(planningHorizonDays: number): Promise<DesiredPlansBuildResult> {
  const now = new Date();
  const horizonEnd = new Date(now.getTime() + planningHorizonDays * 86400000);
  const desiredPlans = new Map<string, MobileNotificationPlanRequest>();
  const failedSources = new Set<NotificationSource>();
  const warnings: string[] = [];
  const providers = getMobileNotificationPlanProviders();
  let successfulProviderCount = 0;
  for (const provider of providers) {
    try {
      const plans = await provider.buildPlans({ now, horizonEnd, planningHorizonDays });
      successfulProviderCount += 1;
      for (const plan of plans) {
        const scheduledAt = new Date(plan.scheduledAt);
        if (!plan.planKey.trim() || Number.isNaN(scheduledAt.getTime()) || scheduledAt <= now || scheduledAt > horizonEnd) continue;
        desiredPlans.set(plan.planKey, { ...plan, event: { ...plan.event, scheduledAt: plan.scheduledAt } });
      }
    } catch (error) {
      failedSources.add(provider.source);
      const warning = getHostI18n().t("notifications.center.mobilePlanProviderFailedItsExistingPlansWereKept", { value1: String(provider.id), value2: String(provider.source), value3: String(readableError(error)) });
      warnings.push(warning);
      console.warn(`[notification-center] ${warning}`, error);
    }
  }
  for (const [planKey, plan] of desiredPlans) {
    if (failedSources.has(plan.source)) desiredPlans.delete(planKey);
  }
  return {
    desiredPlans,
    failedSources,
    warnings,
    allProvidersFailed: providers.length > 0 && successfulProviderCount === 0,
  };
}

async function reconcileInternal(forceRebuild = false): Promise<MobilePlanRuntimeStatus> {
  if (!isNotificationCenterFeatureAvailable() || !isMobileNotificationRuntime()) return { ...runtimeStatus };
  return withNotificationLock(notificationLockName("mobile-plan", getNotificationDeviceId()), async () => {
    const settings = await loadNotificationCenterSettings();
    let file = await loadCurrentDeviceMobilePlans();
    const originalRevision = file.revision;
    const originalError = runtimeStatus.lastError;
    const warnings: string[] = [];
    try {
      file = await retryPendingCancellations(file, warnings);
      const buildResult = settings.mobile.enabled
        ? await buildDesiredPlans(settings.mobile.planningHorizonDays)
        : { desiredPlans: new Map<string, MobileNotificationPlanRequest>(), failedSources: new Set<NotificationSource>(), warnings: [], allProvidersFailed: false };
      const desired = buildResult.desiredPlans;
      warnings.push(...buildResult.warnings);
      const now = Date.now();

      for (const planKey of Object.keys(file.plans)) {
        const existing = file.plans[planKey];
        if (!existing) continue;
        if (buildResult.allProvidersFailed || buildResult.failedSources.has(existing.source)) {
          desired.delete(planKey);
          continue;
        }
        const wanted = desired.get(planKey);
        const isExpired = new Date(existing.scheduledAt).getTime() < now - 60000;
        if (isExpired || !wanted) {
          if (!tryCancelNotification(existing.notificationId, warnings)) {
            desired.delete(planKey);
            continue;
          }
          const plans = { ...file.plans };
          delete plans[planKey];
          try {
            file = await saveCurrentDeviceMobilePlans({ ...file, plans });
          } catch (error) {
            warnPlanFailure(warnings, getHostI18n().t("notifications.center.couldNotVerifyRemovalOfMobilePlan", { value1: String(planKey) }), error);
            file = await loadCurrentDeviceMobilePlans();
            if (file.plans[planKey]) desired.delete(planKey);
          }
          continue;
        }
        if (forceRebuild || existing.scheduledAt !== wanted.scheduledAt || existing.payloadHash !== payloadHash(wanted, settings.mobile.timeoutType)) {
          file = await scheduleAndPersist(file, wanted, settings.mobile.timeoutType, warnings);
        }
        desired.delete(planKey);
      }

      for (const plan of desired.values()) file = await scheduleAndPersist(file, plan, settings.mobile.timeoutType, warnings);
      const status = updateStatus(file, warnings.length > 0 ? warnings.join("；") : undefined);
      if (forceRebuild || file.revision !== originalRevision || status.lastError !== originalError) emitMobilePlansChanged(file);
      return status;
    } catch (error) {
      updateStatus(file, error);
      emitMobilePlansChanged(file);
      throw error;
    }
  });
}

async function cancelCurrentDevicePlans(reportClearResult: boolean): Promise<MobilePlanRuntimeStatus> {
  if (!isMobileNotificationRuntime()) return { ...runtimeStatus };
  return withNotificationLock(notificationLockName("mobile-plan", getNotificationDeviceId()), async () => {
    const original = await loadCurrentDeviceMobilePlans();
    const warnings: string[] = [];
    let file = await retryPendingCancellations(original, warnings);
    const remaining = { ...file.plans };
    let clearedCount = (original.pendingCancellationIds?.length ?? 0) - (file.pendingCancellationIds?.length ?? 0);
    let clearedPlans = 0;
    for (const [planKey, plan] of Object.entries(file.plans)) {
      if (!tryCancelNotification(plan.notificationId, warnings)) continue;
      delete remaining[planKey];
      clearedPlans += 1;
    }
    if (clearedPlans > 0) file = await saveCurrentDeviceMobilePlans({ ...file, plans: remaining });
    clearedCount += clearedPlans;
    const status = updateStatus(file, warnings.length > 0 ? warnings.join("；") : undefined);
    if (reportClearResult) {
      runtimeStatus = { ...status, lastClearResult: { clearedCount, retainedFailureCount: warnings.length } };
    }
    emitMobilePlansChanged(file);
    return { ...runtimeStatus };
  });
}

async function drainReconcileQueue(): Promise<MobilePlanRuntimeStatus> {
  let latestStatus = { ...runtimeStatus };
  let latestError: unknown;
  while (premiumRevocationRequested || forceRebuildRequested || reconcileRequested) {
    const revokeForPremiumLoss = premiumRevocationRequested;
    premiumRevocationRequested = false;
    const forceRebuild = forceRebuildRequested;
    if (!revokeForPremiumLoss) {
      forceRebuildRequested = false;
      reconcileRequested = false;
    }
    try {
      latestStatus = revokeForPremiumLoss
        ? await cancelCurrentDevicePlans(false)
        : await reconcileInternal(forceRebuild);
      latestError = undefined;
    } catch (error) {
      latestError = error;
      if (!premiumRevocationRequested && !forceRebuildRequested && !reconcileRequested) throw error;
    }
  }
  if (latestError) throw latestError;
  return latestStatus;
}

function ensureReconcileQueue(): Promise<MobilePlanRuntimeStatus> {
  if (!reconcileQueuePromise) {
    reconcileQueuePromise = drainReconcileQueue().finally(() => { reconcileQueuePromise = null; });
  }
  return reconcileQueuePromise;
}

export function reconcileMobilePlans(): Promise<MobilePlanRuntimeStatus> {
  reconcileRequested = true;
  return ensureReconcileQueue();
}

export function rebuildCurrentDeviceMobilePlans(): Promise<MobilePlanRuntimeStatus> {
  forceRebuildRequested = true;
  return ensureReconcileQueue();
}

export function revokeCurrentDeviceMobilePlansForPremiumLoss(): Promise<MobilePlanRuntimeStatus> {
  if (!isMobileNotificationRuntime()) return Promise.resolve({ ...runtimeStatus });
  premiumRevocationRequested = true;
  return ensureReconcileQueue();
}

export function requestMobilePlanRefresh(_reason = "unspecified"): void {
  if (typeof globalThis.setTimeout !== "function") return;
  if (refreshTimer !== null) globalThis.clearTimeout(refreshTimer);
  refreshTimer = globalThis.setTimeout(() => {
    refreshTimer = null;
    void reconcileMobilePlans().catch(() => undefined);
  }, 750);
}

export function clearCurrentDeviceMobilePlans(): Promise<MobilePlanRuntimeStatus> {
  return cancelCurrentDevicePlans(true);
}

export function getMobilePlanRuntimeStatus(): MobilePlanRuntimeStatus {
  return { ...runtimeStatus };
}

export function cancelPendingMobilePlanRefresh(): void {
  if (refreshTimer !== null) globalThis.clearTimeout(refreshTimer);
  refreshTimer = null;
}

export async function settleMobilePlanReconcile(): Promise<void> {
  while (reconcileQueuePromise) {
    await reconcileQueuePromise.catch(() => undefined);
  }
}
