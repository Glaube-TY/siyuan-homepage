import { getHostI18n } from "@/i18n/pluginI18n";
export interface StikynotStylePreset {
    value: string;
    label: string;
    image?: string;
    color?: "black" | "white";
}

export const STIKYNOT_STYLE_PRESETS: readonly StikynotStylePreset[] = Object.freeze([
    { value: "default", get label() { return getHostI18n().t("settings.default"); } },
    { value: "kraftPaper", get label() { return getHostI18n().t("widget.tasks.kraftPaper"); }, image: "kraftPaper.jpg", color: "black" },
    { value: "wood", get label() { return getHostI18n().t("widget.tasks.woodGrain"); }, image: "wood.jpg", color: "white" },
    { value: "marble", get label() { return getHostI18n().t("widget.tasks.marble"); }, image: "marble.jpg", color: "black" },
    { value: "Ink", get label() { return getHostI18n().t("widget.tasks.inkWash"); }, image: "Ink.jpg", color: "black" },
    { value: "beach", get label() { return getHostI18n().t("widget.tasks.beach"); }, image: "beach.jpg", color: "black" },
    { value: "BlueSky", get label() { return getHostI18n().t("widget.tasks.blueSky"); }, image: "BlueSky.jpg", color: "black" },
    { value: "sunsetHeart", get label() { return getHostI18n().t("widget.tasks.sunset"); }, image: "sunsetHeart.jpg", color: "black" },
    { value: "Stars", get label() { return getHostI18n().t("widget.tasks.starryNight"); }, image: "Stars.jpg", color: "white" },
    { value: "waterDrop", get label() { return getHostI18n().t("widget.tasks.rainyWindow"); }, image: "waterDrop.jpg", color: "black" },
    { value: "PinkPorcelain", get label() { return getHostI18n().t("widget.tasks.pinkPorcelain"); }, image: "PinkPorcelain.jpg", color: "black" },
]);

const PRESET_BY_VALUE = new Map(STIKYNOT_STYLE_PRESETS.map((preset) => [preset.value, preset]));

export function resolveStikynotStylePreset(value: unknown): StikynotStylePreset {
    return PRESET_BY_VALUE.get(typeof value === "string" ? value : "") ?? STIKYNOT_STYLE_PRESETS[0];
}
