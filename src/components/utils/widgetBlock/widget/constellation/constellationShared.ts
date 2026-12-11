import type { I18n } from "@/i18n/createI18n";

export const CONSTELLATION_OPTIONS = [
    { value: "aries", legacyLabel: "白羊", labelKey: "widget.news.aries" },
    { value: "taurus", legacyLabel: "金牛", labelKey: "widget.news.taurus" },
    { value: "gemini", legacyLabel: "双子", labelKey: "widget.news.gemini" },
    { value: "cancer", legacyLabel: "巨蟹", labelKey: "widget.news.cancer" },
    { value: "leo", legacyLabel: "狮子", labelKey: "widget.news.leo" },
    { value: "virgo", legacyLabel: "处女", labelKey: "widget.news.virgo" },
    { value: "libra", legacyLabel: "天秤", labelKey: "widget.news.libra" },
    { value: "scorpio", legacyLabel: "天蝎", labelKey: "widget.news.scorpio" },
    { value: "sagittarius", legacyLabel: "射手", labelKey: "widget.news.sagittarius" },
    { value: "capricorn", legacyLabel: "摩羯", labelKey: "widget.news.capricorn" },
    { value: "aquarius", legacyLabel: "水瓶", labelKey: "widget.news.aquarius" },
    { value: "pisces", legacyLabel: "双鱼", labelKey: "widget.news.pisces" },
] as const;

export type ConstellationValue = (typeof CONSTELLATION_OPTIONS)[number]["value"];

export const CONSTELLATION_STYLE_OPTIONS = [
    { value: "classic", labelKey: "theme.classic.name" },
    { value: "elegant", labelKey: "widget.news.advanced" },
] as const;

export type ConstellationStyle = (typeof CONSTELLATION_STYLE_OPTIONS)[number]["value"];

const DEFAULT_CONSTELLATION: ConstellationValue = "capricorn";

export function normalizeConstellationValue(raw: unknown): ConstellationValue {
    const text = typeof raw === "string" ? raw.trim() : "";
    const value = text.toLowerCase();
    const label = text.endsWith("座") ? text.slice(0, -1) : text;
    return (
        CONSTELLATION_OPTIONS.find(
            (option) => option.value === value || option.legacyLabel === text || option.legacyLabel === label,
        )?.value ?? DEFAULT_CONSTELLATION
    );
}

export function getConstellationDisplayName(value: unknown, t: I18n["t"]): string {
    const normalized = normalizeConstellationValue(value);
    const option = CONSTELLATION_OPTIONS.find((entry) => entry.value === normalized);
    return t(option?.labelKey ?? "widget.news.capricorn");
}

export function getConstellationApiValue(value: unknown): string {
    return normalizeConstellationValue(value);
}

export function normalizeConstellationStyle(raw: unknown): ConstellationStyle {
    return typeof raw === "string" && raw.trim().toLowerCase() === "elegant" ? "elegant" : "classic";
}

export function parseConstellationPercentage(value: unknown): number | null {
    if (typeof value !== "string") return null;
    const match = value.trim().match(/^(\d+(?:\.\d+)?)\s*%$/);
    if (!match) return null;
    const score = Number(match[1]);
    return Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : null;
}
