import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse } from "svelte/compiler";
import ts from "typescript";

const defaultRoot = fileURLToPath(new URL("../../", import.meta.url));
const exemptionFile = new URL("./ui-exemptions.json", import.meta.url);
const baselineFile = new URL("./ui-baseline.json", import.meta.url);
const han = /\p{Script=Han}/u;
const displayFields = new Set([
    "title", "label", "description", "placeholder", "tooltip", "caption", "ariaLabel", "displayName",
    "alt", "aria-label", "aria-description", "aria-valuetext", "semanticLabel", "configuredTitle",
]);
const displayCalls = new Set(["showMessage", "alert", "confirm", "prompt", "confirmDialog"]);
const protocolDirectory = /\/(?:agent-workbench\/tools|mcp-server)\//;

function domain(file) {
    if (/^src\/homepage\/(?:mobileHomepage|mobileQuickActions)\//.test(file)) return "mobile";
    if (/^src\/homepage\/(?:homepageSetting|sharedSettings|templates)\//.test(file)) return "settings";
    if (file === "src/index.ts" || file.startsWith("src/homepage/")) return "homepage";
    if (/^src\/features\/(?:kb|agent-platform|robot-assistant|entitlement)\//.test(file)) return "ai";
    if (/^src\/features\/(?:[^/]*notif[^/]*|background-runtime)\//.test(file)) return "notifications";
    if (/^src\/features\/(?:countdown-center|favorites-manager|global-calendar|habit-tracker|visual-chart|quick-note)\//.test(file)
        || /\/widget\/(?:enhancedDiary|accounting|fixedAssets|reviewDocs|habitTracker|countdown|countdownTimer|globalCalendar|visualChart)\//.test(file)) return "workspaces";
    if (file.startsWith("src/components/utils/")) return "widgets";
    return "shared";
}

export function findVisibleChinese(path, source) {
    source = source.replace(/^\uFEFF/, "");
    const lines = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
    const findings = new Map();

    function record(context, text, offset) {
        if (!context || typeof text !== "string" || !han.test(text)) return;
        const key = text.trim().replace(/\s+/gu, " ");
        const line = lines.getLineAndCharacterOfPosition(offset).line + 1;
        findings.set(offset + ":" + key, { file: path, context, key, line });
    }

    function scanScript(text, offset) {
        const ast = ts.createSourceFile(path + ".ts", text, ts.ScriptTarget.Latest, true);
        if (ast.parseDiagnostics.length) {
            const diagnostic = ast.parseDiagnostics[0];
            const line = lines.getLineAndCharacterOfPosition(offset + (diagnostic.start ?? 0)).line + 1;
            throw new Error("line " + line + ": " + ts.flattenDiagnosticMessageText(diagnostic.messageText, " "));
        }
        function contextOf(node) {
            let context;
            for (let child = node, parent = node.parent; parent; child = parent, parent = parent.parent) {
                if (ts.isPropertyAssignment(parent) && child === parent.initializer
                    && displayFields.has(parent.name.text) && !protocolDirectory.test(path)) {
                    context ??= "property:" + parent.name.text;
                }
                if (ts.isBindingElement(parent) && parent.name.text?.endsWith("Title")) {
                    context ??= "boundTitle:" + parent.name.text;
                }
                if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken
                    && ["title", "placeholder", "textContent", "innerText", "ariaLabel"].includes(parent.left.name?.text)) {
                    context ??= "dom:" + parent.left.name.text;
                }
                if (ts.isCallExpression(parent)) {
                    const call = parent.expression.getText(ast);
                    const name = call.split(".").at(-1);
                    if (call.startsWith("console.")) return;
                    if (parent.arguments[0] === child && displayCalls.has(name)) context ??= "call:" + name;
                    if (name === "setAttribute" && parent.arguments[1] === child
                        && displayFields.has(parent.arguments[0]?.text)) context ??= "attribute:" + parent.arguments[0].text;
                }
            }
            return context;
        }

        function visit(node) {
            if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
                record(contextOf(node), node.text, offset + node.getStart(ast));
            } else if (ts.isTemplateExpression(node)) {
                const contents = node.head.text + node.templateSpans.map((span) => "{…}" + span.literal.text).join("");
                record(contextOf(node), contents, offset + node.getStart(ast));
            }
            ts.forEachChild(node, visit);
        }
        visit(ast);
    }

    function scanExpression(node, context) {
        if (!node) return;
        switch (node.type) {
            case "Literal":
                record(context, node.value, node.start);
                return;
            case "TemplateLiteral":
                record(context, node.quasis.map((part) => part.value.cooked).join("{…}"), node.start);
                return;
            case "ConditionalExpression":
                scanExpression(node.consequent, context);
                scanExpression(node.alternate, context);
                return;
            case "LogicalExpression":
                if (node.operator !== "&&") scanExpression(node.left, context);
                scanExpression(node.right, context);
                return;
            case "BinaryExpression":
                if (node.operator === "+") {
                    scanExpression(node.left, context);
                    scanExpression(node.right, context);
                }
                return;
            case "CallExpression": {
                const call = node.callee.name ?? node.callee.property?.name;
                if (displayCalls.has(call)) scanExpression(node.arguments[0], "call:" + call);
                return;
            }
        }
    }

    if (path.endsWith(".svelte")) {
        const withoutStyles = source.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (_, start, body, end) =>
            start + body.replace(/[^\r\n]/g, " ") + end);
        const root = parse(withoutStyles, { modern: true });
        function visit(node) {
            if (!node || typeof node !== "object") return;
            if (node.type === "Text") {
                record("text", node.data, node.start);
                return;
            }
            if (node.type === "Attribute") {
                for (const part of Array.isArray(node.value) ? node.value : [node.value]) {
                    const context = displayFields.has(node.name) ? "attribute:" + node.name : undefined;
                    if (part?.type === "Text") record(context, part.data, part.start);
                    else scanExpression(part?.expression, context);
                }
                return;
            }
            if (node.type === "ExpressionTag" || node.type === "HtmlTag") {
                scanExpression(node.expression, "text");
                return;
            }
            for (const [key, value] of Object.entries(node)) {
                if (["loc", "parent", "metadata", "expression", "test"].includes(key)) continue;
                if (Array.isArray(value)) value.forEach(visit);
                else if (value && typeof value === "object") visit(value);
            }
        }
        visit(root.fragment);
        for (const script of [root.instance, root.module]) {
            if (script) scanScript(source.slice(script.content.start, script.content.end), script.content.start);
        }
    } else {
        scanScript(source, 0);
    }
    return [...findings.values()];
}

function identity({ file, context, key }) {
    return JSON.stringify([file, context, key]);
}

export function scanSource(root, exemptions) {
    const excluded = new Map();
    let exemptPositions = 0;
    for (const entry of exemptions) {
        if (["file", "context", "key", "reason"].some((part) => typeof entry[part] !== "string" || !entry[part].trim())) {
            throw new Error("Each i18n exemption requires file, context, key and reason");
        }
        const signature = identity(entry);
        if (excluded.has(signature)) throw new Error("Duplicate i18n exemption " + signature);
        const count = entry.count ?? 1;
        if (!Number.isSafeInteger(count) || count < 1) throw new Error("Invalid i18n exemption count " + signature);
        excluded.set(signature, count);
        exemptPositions += count;
    }

    const appSources = readdirSync(resolve(root, "src"), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.(svelte|[cm]?[jt]s)$/.test(entry.name))
        .map((entry) => resolve(entry.parentPath, entry.name)).sort();
    const remaining = [];
    for (const absolute of appSources) {
        const file = relative(root, absolute).split(sep).join("/");
        const source = readFileSync(absolute, "utf8");
        if (!han.test(source) && !/\\u(?:[0-9a-f]{4}|\{[0-9a-f]+\})/i.test(source)) continue;
        let findings;
        try {
            findings = findVisibleChinese(file, source);
        } catch (error) {
            throw new Error(file + ": " + error.message, { cause: error });
        }
        for (const finding of findings) {
            const signature = identity(finding);
            const count = excluded.get(signature) ?? 0;
            if (count > 0) excluded.set(signature, count - 1);
            else remaining.push(finding);
        }
    }
    const unused = [...excluded].filter(([, count]) => count > 0);
    if (unused.length) {
        throw new Error("Remove unused i18n exemptions: " + unused.map(([signature, count]) => signature + " × " + count).join(", "));
    }
    const groups = new Map();
    for (const item of remaining) {
        const group = domain(item.file);
        const current = groups.get(group) ?? { files: new Set(), positions: 0 };
        current.files.add(item.file);
        current.positions++;
        groups.set(group, current);
    }
    const domains = Object.fromEntries([...groups].sort(([left], [right]) => left.localeCompare(right, "en"))
        .map(([group, counts]) => [group, { files: counts.files.size, positions: counts.positions }]));
    return { domains, remaining, scannedFiles: appSources.length, exemptions: excluded.size, exemptPositions };
}

function fingerprint({ context, key }) {
    return createHash("sha256").update(JSON.stringify([context, key])).digest("hex").slice(0, 16);
}

export function baselineFor(findings) {
    const files = new Map();
    for (const finding of findings) {
        if (!files.has(finding.file)) files.set(finding.file, []);
        files.get(finding.file).push(fingerprint(finding));
    }
    return Object.fromEntries([...files].sort(([left], [right]) => left.localeCompare(right, "en"))
        .map(([file, signatures]) => [file, signatures.sort().join(" ")]));
}

export function additionsBeyondBaseline(findings, baseline) {
    const available = new Map();
    for (const [file, signatures] of Object.entries(baseline)) {
        const counts = new Map();
        for (const signature of signatures.split(" ")) counts.set(signature, (counts.get(signature) ?? 0) + 1);
        available.set(file, counts);
    }
    return findings.filter((finding) => {
        const counts = available.get(finding.file);
        const signature = fingerprint(finding);
        const count = counts?.get(signature) ?? 0;
        if (!count) return true;
        counts.set(signature, count - 1);
        return false;
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const exemptions = JSON.parse(readFileSync(exemptionFile, "utf8"));
    const { remaining, ...summary } = scanSource(defaultRoot, exemptions);
    const baseline = baselineFor(remaining);
    const command = process.argv[2];
    if (command === "--initialize") {
        writeFileSync(baselineFile, JSON.stringify(baseline, null, 2) + "\n", { flag: "wx" });
    } else {
        const existing = JSON.parse(readFileSync(baselineFile, "utf8"));
        const additions = additionsBeyondBaseline(remaining, existing);
        for (const item of additions) console.error(item.file + ":" + item.line + " " + item.context + " " + item.key);
        if (additions.length) throw new Error(additions.length + " Chinese UI strings were added outside the baseline");
        if (command === "--prune") writeFileSync(baselineFile, JSON.stringify(baseline, null, 2) + "\n");
    }
    console.log(JSON.stringify({ ...summary, files: Object.keys(baseline).length, positions: remaining.length }, null, 2));
}
