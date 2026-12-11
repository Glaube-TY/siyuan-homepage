import english from "../../public/i18n/en_US.json";
import { createI18n, type I18n } from "./createI18n";

declare const __HOMEPAGE_KERNEL__: boolean;
const embeddedEnglish = typeof __HOMEPAGE_KERNEL__ !== "undefined" && __HOMEPAGE_KERNEL__ ? undefined : english;

const pluginInstances = new WeakMap<object, I18n>();
let standaloneEnglish: I18n | undefined;
let hostI18n: I18n | undefined;

export function bindPluginI18n(plugin: object, locale: unknown, hostMessages: unknown, fallbackMessages: unknown = embeddedEnglish): I18n {
    const i18n = createI18n(locale, hostMessages, fallbackMessages, { strict: Boolean(import.meta.env?.DEV) });
    pluginInstances.set(plugin, i18n);
    hostI18n = i18n;
    return i18n;
}

export function getPluginI18n(plugin?: object): I18n {
    return (plugin && pluginInstances.get(plugin)) ?? (standaloneEnglish ??= createI18n(
        "en", embeddedEnglish, embeddedEnglish, { strict: embeddedEnglish !== undefined },
    ));
}

export function getHostI18n(): I18n {
    return hostI18n ?? getPluginI18n();
}
