import { getHostI18n } from "@/i18n/pluginI18n";
import { forwardProxy } from "@/api";
import { redactMessage } from "../notification-center-redact";

export interface ExternalHttpResponse {
  status: number;
  contentType?: string;
  bodyText: string;
  bodyJson?: Record<string, unknown>;
  durationMs: number;
}

export async function postExternalJson(
  url: string,
  payload: Record<string, unknown>,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<ExternalHttpResponse> {
  const startedAt = Date.now();
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw Object.assign(new Error(getHostI18n().t("notifications.center.couldNotSendInvalidWebhookUrl")), { code: "invalid_webhook_url" });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw Object.assign(new Error(getHostI18n().t("notifications.center.couldNotSendUseAnHttpOrHttpsWebhookUrl")), { code: "invalid_webhook_url" });
  }
  const headerArray = Object.entries({ "Content-Type": "application/json", ...headers }).map(([key, value]) => ({ [key]: value }));
  try {
    const response = await forwardProxy(url, "POST", payload, headerArray, timeoutMs, "application/json", undefined, "text", false);
    const durationMs = response?.elapsed ?? Date.now() - startedAt;
    const status = response?.status ?? 0;
    const bodyText = typeof response?.body === "string" ? response.body : "";
    let bodyJson: Record<string, unknown> | undefined;
    try {
      const value = bodyText ? JSON.parse(bodyText) : undefined;
      if (value && typeof value === "object" && !Array.isArray(value)) bodyJson = value;
    } catch {
      // Generic webhooks may return text.
    }
    if (!response || !status) throw Object.assign(new Error(getHostI18n().t("notifications.center.couldNotSendServerDidNotReturnAValidResponse")), { code: "network_error" });
    if (status >= 300) {
      const detail = bodyJson?.msg || bodyJson?.message || bodyJson?.error || bodyText;
      throw Object.assign(new Error(getHostI18n().t("notifications.center.couldNotSendHttp", { value1: String(status), value2: String(detail ? `，${redactMessage(detail)}` : "") })), { code: "http_error", status });
    }
    return { status, contentType: response.contentType, bodyText, bodyJson, durationMs };
  } catch (error) {
    if ((error as { code?: string }).code) throw error;
    const raw = error instanceof Error ? error.message : String(error);
    const isTimeout = /timeout|timed out|abort/i.test(raw);
    throw Object.assign(new Error(isTimeout ? getHostI18n().t("notifications.center.couldNotSendRequestTimedOut") : getHostI18n().t("notifications.center.couldNotSend", { value1: String(redactMessage(raw)) })), {
      code: isTimeout ? "request_timeout" : "network_error",
    });
  }
}

