import type { I18n } from "@/i18n/createI18n";

export const DESKTOP_WIDGET_TIMEOUT = 7000;

export function assertWidgetHttpStatus(status?: number): void {
    if (typeof status === "number" && status >= 400) throw new Error("HTTP " + status);
}

export async function fetchDesktopWidget(url: string, signal?: AbortSignal): Promise<Response> {
    const deadline = AbortSignal.timeout(DESKTOP_WIDGET_TIMEOUT);
    const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, deadline]) : deadline, cache: "no-store" });
    assertWidgetHttpStatus(response.status);
    return response;
}

export function describeDesktopWidgetFailure(error: unknown, t?: I18n["t"]): string {
    const message = error instanceof Error ? error.message : "";
    if ((error instanceof Error && error.name === "TimeoutError") || /timeout|timed out|deadline exceeded|超时/i.test(message)) {
        return t?.("widget.request.timeout") ?? "请求超时";
    }
    if (/network error|network request failed|failed to fetch|离线|网络不可用/i.test(message)) {
        return t?.("widget.request.offline") ?? "网络连接不可用";
    }
    const status = typeof error === "object" && error && "status" in error ? error.status : undefined;
    const code = typeof status === "number" ? status : Number(message.match(/^HTTP ([45]\d\d)$/)?.[1]);
    if (code === 401 || code === 403) return t?.("widget.request.denied", { code }) ?? "访问被拒绝（" + code + "）";
    if (code >= 500 && code < 600) return t?.("widget.request.unavailable", { code }) ?? "服务暂不可用（" + code + "）";
    return t?.("widget.request.invalidData") ?? "暂时无法读取数据";
}

export function getHeadlineLink(value: unknown): string {
    if (typeof value !== "string") return "";
    try {
        const url = new URL(value.replace(/\\/g, ""));
        return (url.protocol === "https:" || url.protocol === "http:") ? url.href : "";
    } catch {
        return "";
    }
}

export function splitHistoryHeadline(value: string): { year: string; headline: string } {
    const parts = value.trim().match(/^(公元前\s*\d{1,4}|\d{1,4})年[\s：:·，、-]*(.+)$/u);
    return parts ? { year: parts[1] + "年", headline: parts[2] } : { year: "", headline: value };
}
