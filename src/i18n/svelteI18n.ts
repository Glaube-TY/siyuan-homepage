import { getContext, setContext } from "svelte";
import type { I18n } from "./createI18n";
import { getPluginI18n } from "./pluginI18n";

const i18nContext = Symbol("homepage-i18n");

export function provideI18n(getPlugin: () => object): void {
    setContext(i18nContext, getPluginI18n(getPlugin()));
}

export function useI18n(getPlugin?: () => object): I18n {
    return getContext<I18n | undefined>(i18nContext) ?? getPluginI18n(getPlugin?.());
}
