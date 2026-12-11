import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import { createI18n } from "../src/i18n/createI18n.ts";

const source = (path) => readFileSync(fileURLToPath(new URL("../" + path, import.meta.url)), "utf8");
const english = JSON.parse(source("public/i18n/en_US.json"));
const chinese = JSON.parse(source("public/i18n/zh_CN.json"));
const locales = [createI18n("zh-CN", chinese, english), createI18n("en", english, english)];
const agent = "src/features/kb/services/";
const permissions = agent + "agent-core/permissions/";

function readModule(path, i18n, dependencies = {}) {
    const { outputText } = ts.transpileModule(source(path), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const module = { exports: {} };
    const imported = {
        "@/i18n/pluginI18n": { getHostI18n: () => i18n },
        ...dependencies,
    };
    runInNewContext(outputText, {
        module, exports: module.exports, URL,
        require: (id) => {
            assert.ok(Object.hasOwn(imported, id), "Unexpected module: " + id);
            return imported[id];
        },
    });
    return module.exports;
}

test("membership maps stable error codes and retry seconds to both languages", () => {
    for (const [index, i18n] of locales.entries()) {
        const membership = readModule("src/services/membershipService.ts", i18n);
        const { MembershipServiceError, businessCodeToErrorCode, membershipMessage } = membership;
        const code = businessCodeToErrorCode(" invalid_redemption_code_format ");
        const error = new MembershipServiceError({ code, httpStatus: 400, message: membershipMessage(code) });
        assert.equal(error.code, "INVALID_REDEMPTION_CODE_FORMAT");
        assert.equal(error.httpStatus, 400);
        assert.match(error.message, index ? /Invalid redemption code format/ : /兑换码格式/);
        assert.match(membershipMessage("RATE_LIMITED", { retryAfter: 27 }), index ? /27 seconds/ : /27 秒/);
    }
});

test("provider failures show localized explanations without exposing provider messages", () => {
    for (const [index, i18n] of locales.entries()) {
        const { AgentProviderError } = readModule(agent + "agent-core/providers/provider-error.ts", i18n);
        const { mapAgentErrorToUserFacing } = readModule(agent + "agent-workbench/runtime/user-facing-agent-error.ts", i18n);
        const error = new AgentProviderError("example-secret-in-provider-body", {
            code: "provider_auth_failed", status: 401,
        });
        const translated = mapAgentErrorToUserFacing({ agentErrorCode: error.code, message: error.message });
        assert.match(translated.message, index ? /rejected the API key/ : /未通过鉴权/);
        assert.ok(!JSON.stringify(translated).includes(error.message));
        assert.equal(error.code, "provider_auth_failed");
        assert.equal(error.category, "authentication");
        assert.equal(error.sideEffectState, "not_started");
    }
});

test("write confirmation keeps its tool, arguments, token and redaction in both languages", async () => {
    const inputSchema = { type: "object", properties: { action: { const: "http_post" }, args: { type: "object" } }, required: ["action", "args"] };
    const args = Object.freeze({ action: "http_post", args: Object.freeze({
        url: "https://fixture.invalid/report?token=fake-query-token",
        headers: { Authorization: "Bearer fake-header-token" },
        jsonBody: { password: "fake-body-secret" },
    }) });
    for (const [index, i18n] of locales.entries()) {
        const { buildToolPermissionPreview } = readModule(permissions + "write-preview-builder.ts", i18n, {
            "../../agent-workbench/mcp/mcp-safety": {},
            "../../agent-workbench/tools/homepage/homepage-settings-whitelist": {},
            "../../agent-workbench/tools/homepage/homepage-agent-business-capabilities": {},
            "../../agent-workbench/tools/siyuan/contracts/siyuan-asset-manage.contract": {},
        });
        const { DefaultToolPermissionGate } = readModule(permissions + "tool-permission-gate.ts", i18n, {
            "./write-preview-builder": { buildToolPermissionPreview }, "./confirmation-bridge": {},
        });
        let confirmationOpened = false;
        const gate = new DefaultToolPermissionGate({ request: async (preview) => {
            confirmationOpened = true;
            assert.equal(preview.toolName, "web_fetch");
            assert.equal(preview.confirmationId, "fixture-confirmation-id");
            const serialized = JSON.stringify(preview);
            assert.match(serialized, /\[REDACTED\]/);
            assert.doesNotMatch(serialized, /fake-query-token|fake-header-token|fake-body-secret/);
            assert.match(serialized, index ? /Headers \(redacted\)/ : /Headers（脱敏）/);
            return { type: "deny", reasonCode: "user_rejected" };
        } });
        const tool = Object.freeze({ name: "web_fetch", title: "Web", readOnly: false, inputSchema,
            preview: async (received) => {
                assert.equal(received, args);
                return { confirmationId: "fixture-confirmation-id" };
            } });
        const result = await gate.check({ tool, args });
        assert.ok(confirmationOpened);
        assert.equal(result.decision.reasonCode, "user_rejected");
        assert.equal(tool.inputSchema.properties.action.const, "http_post");
    }
});

test("selection labels project built-ins while retaining custom labels and prompt bytes", () => {
    for (const [index, i18n] of locales.entries()) {
        const selection = readModule(agent + "selection-ai/selection-ai-defaults.ts", i18n);
        const builtIn = selection.DEFAULT_SELECTION_AI_SKILLS.find((skill) => skill.id === "builtin:explain");
        assert.equal(selection.getSelectionAiSkillLabel(builtIn), index ? "Explain" : "解释");
        assert.equal(builtIn.name, "解释");
        assert.ok(builtIn.promptTemplate.includes("{{选择文字}}"));
        const custom = { ...builtIn, id: "user-skill", builtin: false, name: "解释", promptTemplate: "我的原提示 {{选择文字}}" };
        assert.equal(selection.getSelectionAiSkillLabel(custom), custom.name);
        assert.equal(custom.promptTemplate, "我的原提示 {{选择文字}}");
    }
});
