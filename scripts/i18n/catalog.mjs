import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { htmlTag, messageParameters } from "../../src/i18n/messageTemplate.mjs";

const chineseFile = new URL("../../public/i18n/zh_CN.json", import.meta.url);
const englishFile = new URL("../../public/i18n/en_US.json", import.meta.url);
const paramsFile = new URL("../../src/i18n/messageParams.ts", import.meta.url);
const namespacedKey = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/;
const pluralSuffix = /\.(one|other)$/;
const shortcutAliases = new Map([
    ["打开主页", "command.openHomepage"],
    ["快速笔记", "command.quickNotes"],
    ["打开记账", "command.openAccounting"],
    ["打开强化日记工作台", "command.openDiaryWorkspace"],
    ["强化日记工作台：新建任务", "command.createDiaryTask"],
    ["强化日记工作台：快速记录", "command.createDiaryRecord"],
    ["新标签页AI对话", "command.openAiChat"],
]);

export function readCatalog(source, language) {
    const catalog = JSON.parse(source);
    if (!catalog || Array.isArray(catalog) || typeof catalog !== "object") {
        throw new Error(language + " must contain a flat object");
    }
    const ast = ts.parseJsonText(language + ".json", source);
    const keys = new Set();
    for (const property of ast.statements[0].expression.properties) {
        const key = property.name.text;
        if (keys.has(key)) throw new Error(language + " contains duplicate key " + key);
        keys.add(key);
        const message = catalog[key];
        if ((!namespacedKey.test(key) && !shortcutAliases.has(key))
            || typeof message !== "string" || !message.trim() || htmlTag.test(message)) {
            throw new Error(language + " contains invalid text at " + key);
        }
        try {
            messageParameters(message);
        } catch (error) {
            throw new Error(language + " contains invalid placeholders at " + key, { cause: error });
        }
    }
    if (catalog["meta.locale"] !== language) throw new Error(language + " has an invalid locale marker");
    return catalog;
}

export function checkCatalogs(chinese, english) {
    const keys = Object.keys(english).sort();
    if (keys.join("\n") !== Object.keys(chinese).sort().join("\n")) {
        throw new Error("Chinese and English message keys differ");
    }
    const parameters = new Map();
    for (const [alias, key] of shortcutAliases) {
        if (key in english && (chinese[alias] !== chinese[key] || english[alias] !== english[key])) {
            throw new Error("Shortcut alias mismatch for " + key);
        }
    }
    for (const key of keys) {
        const names = messageParameters(english[key]);
        if (names.join(",") !== messageParameters(chinese[key]).join(",")) {
            throw new Error("Placeholder mismatch for " + key);
        }
        const base = key.replace(pluralSuffix, "");
        if (key !== base) {
            const one = english[base + ".one"];
            const other = english[base + ".other"];
            if (base in english || !one || !other || !names.includes("count")
                || messageParameters(one).join(",") !== messageParameters(other).join(",")) {
                throw new Error("Invalid plural branches for " + base);
            }
        }
        if (names.length) parameters.set(base, names);
    }
    return parameters;
}

export function renderParameterTypes(parameters) {
    const lines = ["export interface MessageParams {"];
    for (const [key, names] of [...parameters].sort(([left], [right]) => left.localeCompare(right, "en"))) {
        const props = names.map((name) => name + ": " + (name === "count" ? "number" : "string | number"));
        lines.push("    " + JSON.stringify(key) + ": { " + props.join("; ") + " };");
    }
    lines.push("}");
    return lines.join("\n") + "\n";
}

export function readProjectCatalogs() {
    const chinese = readCatalog(readFileSync(chineseFile, "utf8"), "zh-CN");
    const english = readCatalog(readFileSync(englishFile, "utf8"), "en");
    const parameters = checkCatalogs(chinese, english);
    for (const [alias, key] of shortcutAliases) {
        if (!(alias in english) || !(key in english)) throw new Error("Missing shortcut alias " + alias);
    }
    return { chinese, english, parameters };
}

export function checkParameterTypes(parameters) {
    if (readFileSync(paramsFile, "utf8").replace(/\r\n/g, "\n") !== renderParameterTypes(parameters)) {
        throw new Error("Run node scripts/i18n/catalog.mjs --write-types");
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const { english, parameters } = readProjectCatalogs();
    if (process.argv[2] === "--write-types") {
        writeFileSync(paramsFile, renderParameterTypes(parameters));
    } else {
        checkParameterTypes(parameters);
    }
    console.log("i18n catalog: " + Object.keys(english).length + " matching keys");
}
