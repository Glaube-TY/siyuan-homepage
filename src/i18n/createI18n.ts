import type english from "../../public/i18n/en_US.json";
import type { MessageParams } from "./messageParams";
import { htmlTag, messageParameters, messageToken } from "./messageTemplate.mjs";

type CatalogKey = Extract<keyof typeof english, `${string}.${string}`>;
type PluralForm = Extract<CatalogKey, `${string}.${"one" | "other"}`>;
type PluralKey<Key extends string> = Key extends `${infer Base}.${"one" | "other"}` ? Base : never;

export type MessageKey = Exclude<CatalogKey, PluralForm | "meta.locale"> | PluralKey<PluralForm>;
export type StaticMessageKey = Exclude<MessageKey, keyof MessageParams>;
type MessageArgs<Key extends MessageKey> = Key extends keyof MessageParams ? [parameters: MessageParams[Key]] : [];
type MessageValue = string | number;
type MessageValues = Record<string, MessageValue>;

interface I18nOptions {
    strict?: boolean;
    warn?: (key: MessageKey) => void;
}

export function normalizeLocale(locale: unknown): string {
    if (typeof locale !== "string" || !locale.trim()) return "en";
    const normalized = locale.trim().replace(/_/g, "-");
    if (normalized.toLowerCase() === "zh-cht") return "zh-TW";
    if (typeof Intl === "undefined") return normalized.toLowerCase() === "zh-cn" ? "zh-CN" : normalized;
    try {
        return Intl.getCanonicalLocales(normalized)[0] ?? "en";
    } catch {
        return "en";
    }
}

function messageAt(catalog: unknown, key: string): string | undefined {
    if (!catalog || typeof catalog !== "object" || !Object.prototype.hasOwnProperty.call(catalog, key)) return;
    const value = (catalog as Record<string, unknown>)[key];
    if (typeof value === "string" && value.trim() && !htmlTag.test(value)) return value;
}

function formatterCache<Options, Formatter>(create: (options: Options) => Formatter) {
    const values = new Map<string, Formatter>();
    return (options: Options): Formatter => {
        const key = JSON.stringify(options);
        const cached = values.get(key);
        if (cached) return cached;
        const formatter = create(options);
        values.set(key, formatter);
        return formatter;
    };
}

export function createI18n(
    locale: unknown,
    hostMessages: unknown,
    fallbackMessages: unknown,
    { strict = true, warn = () => console.warn("[Homepage i18n] Translation unavailable; using fallback.") }: I18nOptions = {},
) {
    const hostLocale = normalizeLocale(locale);
    const language = hostLocale === "zh-CN" ? "zh-CN" : "en";
    const primary = messageAt(hostMessages, "meta.locale") === language ? hostMessages : undefined;
    const warned = new Set<MessageKey>();
    const pluralRules = formatterCache((locale: string) => new Intl.PluralRules(locale));
    const dates = formatterCache((options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(language, options));
    const relativeTimes = formatterCache((options: Intl.RelativeTimeFormatOptions) => new Intl.RelativeTimeFormat(language, options));
    const numbers = formatterCache((options: Intl.NumberFormatOptions) => new Intl.NumberFormat(language, options));

    function number(value: number, options: Intl.NumberFormatOptions = {}): string {
        return typeof Intl === "undefined" ? String(value) : numbers(options).format(value);
    }

    function render(template: string, parameters: MessageValues): string {
        return template.replace(messageToken, (token, name) => {
            if (token === "{{" || token === "}}") return token[0];
            const value = parameters[name];
            if (typeof value === "number" && Number.isFinite(value)) return number(value);
            if (typeof value === "string") return value;
            throw new Error("Invalid message parameter");
        });
    }

    function t<Key extends MessageKey>(key: Key, ...args: MessageArgs<Key>): string {
        const parameters = (args[0] ?? {}) as MessageValues;
        const plural = messageAt(fallbackMessages, key + ".other") !== undefined;
        const count = parameters.count;
        function messageKey(selectedLanguage: string): string {
            if (!plural) return key;
            if (typeof count !== "number" || !Number.isFinite(count)) throw new Error("Invalid plural count");
            const singular = typeof Intl === "undefined"
                ? selectedLanguage === "en" && count === 1
                : pluralRules(selectedLanguage).select(count) === "one";
            return key + (singular ? ".one" : ".other");
        }

        try {
            const fallback = messageAt(fallbackMessages, messageKey("en"));
            const localized = messageAt(primary, messageKey(language));
            if (!fallback || !localized || messageParameters(localized).join(",") !== messageParameters(fallback).join(",")) {
                throw new Error("Missing or invalid translation");
            }
            return render(localized, parameters);
        } catch {
            if (strict) throw new Error("Missing or invalid translation: " + key);
            if (!warned.has(key)) {
                warned.add(key);
                warn(key);
            }
        }

        try {
            const fallback = messageAt(fallbackMessages, messageKey("en"));
            if (fallback) {
                messageParameters(fallback);
                return render(fallback, parameters);
            }
        } catch {
            return "Text unavailable";
        }
        return "Text unavailable";
    }

    return {
        hostLocale,
        language,
        t,
        number,
        date: (value: Date | number, options: Intl.DateTimeFormatOptions = {}) => dates(options).format(value),
        relativeTime: (value: number, unit: Intl.RelativeTimeFormatUnit, options: Intl.RelativeTimeFormatOptions = {}) => (
            relativeTimes(options).format(value, unit)
        ),
    };
}

export type I18n = ReturnType<typeof createI18n>;
