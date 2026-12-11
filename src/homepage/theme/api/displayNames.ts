import type { I18n, StaticMessageKey } from "@/i18n/createI18n";
import type { HomepageThemeDefinition } from "./types";

const builtinThemeKeys = new Map<string, readonly [StaticMessageKey, StaticMessageKey]>([
    ["builtin.classic", ["theme.classic.name", "theme.classic.description"]],
    ["builtin.simple-test", ["theme.simple.name", "theme.simple.description"]],
    ["builtin.paper", ["theme.paper.name", "theme.paper.description"]],
    ["builtin.card", ["theme.card.name", "theme.card.description"]],
    ["builtin.hand-drawn", ["theme.handDrawn.name", "theme.handDrawn.description"]],
    ["builtin.technology", ["theme.technology.name", "theme.technology.description"]],
]);

export function getThemeDisplayName(theme: Pick<HomepageThemeDefinition, "id" | "name">, t: I18n["t"]): string {
    const keys = builtinThemeKeys.get(theme.id);
    return keys ? t(keys[0]) : theme.name;
}

export function getThemeDisplayDescription(theme: Pick<HomepageThemeDefinition, "id" | "description">, t: I18n["t"]): string | undefined {
    const keys = builtinThemeKeys.get(theme.id);
    return keys ? t(keys[1]) : theme.description;
}
