import { getContext, setContext } from "svelte";
import type { I18n } from "./createI18n";
import { getHostI18n, getPluginI18n } from "./pluginI18n";

const i18nContext = Symbol("homepage-i18n");

export function provideI18n(getPlugin: () => object | undefined): void {
    const plugin = getPlugin();
    setContext(i18nContext, plugin ? getPluginI18n(plugin) : getHostI18n());
}

export function useI18n(getPlugin?: () => object): I18n {
    const plugin = getPlugin?.();
    return getContext<I18n | undefined>(i18nContext) ?? (plugin ? getPluginI18n(plugin) : getHostI18n());
}
