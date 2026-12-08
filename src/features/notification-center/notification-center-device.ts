import { isInMobileApp } from "@/api";
import { getSiyuanRuntimePort } from "@/runtime/siyuan-runtime-port";

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function systemConfig(): Record<string, unknown> {
  return ((globalThis as typeof globalThis & { siyuan?: { config?: { system?: unknown } } }).siyuan?.config?.system ?? {}) as Record<string, unknown>;
}

export function getNotificationDeviceId(): string {
  const system = systemConfig();
  const explicit = typeof system.id === "string" ? system.id.trim() : "";
  if (explicit) return explicit;
  const userAgent = (globalThis as typeof globalThis & { navigator?: { userAgent?: string } }).navigator?.userAgent ?? "kernel";
  const seed = [system.os, system.name, system.container, userAgent]
    .filter((value) => value != null)
    .map(String)
    .join("|");
  return `device-${stableHash(seed || "siyuan-homepage")}`;
}

export function getSafeNotificationDeviceFileName(): string {
  return getNotificationDeviceId().replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 120) || "unknown-device";
}

export function getNotificationDevicePlatform(): "android" | "ios" | "harmony" | "desktop" | "browser" {
  const system = systemConfig();
  const os = String(system.os ?? "").toLowerCase();
  const container = String(system.container ?? "").toLowerCase();
  let isHuawei = false;
  try {
    isHuawei = Boolean(getSiyuanRuntimePort().platform?.isHuawei?.());
  } catch {
    isHuawei = false;
  }
  const runtime = globalThis as typeof globalThis & { JSHarmony?: unknown };
  if (container === "harmony" || Boolean(runtime.JSHarmony) || isHuawei || /harmony|huawei|ohos/.test(os + "|" + container)) return "harmony";
  if (/android/.test(os) || getSiyuanRuntimePort().platform?.isInAndroid?.()) return "android";
  if (/ios|iphone|ipad/.test(os) || getSiyuanRuntimePort().platform?.isInIOS?.()) return "ios";
  if (isInMobileApp()) return "android";
  const frontend = getSiyuanRuntimePort().getFrontend?.() ?? "kernel";
  return frontend === "desktop" || frontend === "browser-desktop" ? "desktop" : "browser";
}

export function isDesktopNotificationRuntime(): boolean {
  const frontend = getSiyuanRuntimePort().getFrontend?.() ?? "kernel";
  return !isInMobileApp()
    && (frontend === "desktop" || frontend === "desktop-window" || frontend === "browser-desktop");
}

export function isHarmonyMobile(): boolean {
  const system = systemConfig();
  const runtime = globalThis as typeof globalThis & { JSHarmony?: unknown };
  return String(system.container ?? "").toLowerCase() === "harmony" || Boolean(runtime.JSHarmony);
}

export function isMobileNotificationRuntime(): boolean {
  return isInMobileApp();
}

export function getMobileNotificationPermissionStatus(mobileRuntime: boolean): {
  state: "unknown" | "unavailable";
  label: string;
  guidance: string;
} {
  return mobileRuntime ? {
    state: "unknown",
    label: "无法直接检测（未知）",
    guidance: "系统未向插件提供通知权限状态。请在手机系统设置中允许思源笔记发送通知和后台运行，再用下方的「测试通知」确认。",
  } : {
    state: "unavailable",
    label: "需在手机端确认",
    guidance: "请在手机端思源查看并测试系统通知。",
  };
}

export type DesktopNotificationPermission = "unsupported" | "default" | "granted" | "denied";

export function getDesktopNotificationPermission(): DesktopNotificationPermission {
  const notification = (globalThis as typeof globalThis & { Notification?: typeof Notification }).Notification;
  if (!notification) return "unsupported";
  const permission = notification.permission;
  if (permission === "granted") return "granted";
  if (permission === "denied") return "denied";
  return "default";
}

export async function requestDesktopNotificationPermission(): Promise<DesktopNotificationPermission> {
  const notification = (globalThis as typeof globalThis & { Notification?: typeof Notification }).Notification;
  if (!notification) return "unsupported";
  try {
    const result = await notification.requestPermission();
    if (result === "granted") return "granted";
    if (result === "denied") return "denied";
    return "default";
  } catch {
    return getDesktopNotificationPermission();
  }
}
