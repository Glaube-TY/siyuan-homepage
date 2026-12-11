import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { compile } from "svelte/compiler";
import ts from "typescript";
import { createI18n } from "../src/i18n/createI18n.ts";
import { projectWidgetTitle } from "../src/homepage/theme/widgetPresentation/titleCompatibility.ts";

const repository = fileURLToPath(new URL("../", import.meta.url));
const source = (path) => readFileSync(resolve(repository, path), "utf8");
const english = JSON.parse(source("public/i18n/en_US.json"));
const chinese = JSON.parse(source("public/i18n/zh_CN.json"));
const en = createI18n("en", english, english);
const zh = createI18n("zh-CN", chinese, english);

function loadTypescript(overrides) {
    const modules = new Map();
    function load(path) {
        const filename = resolve(repository, path);
        if (overrides.has(filename)) return overrides.get(filename);
        if (modules.has(filename)) return modules.get(filename).exports;
        const module = { exports: {} };
        modules.set(filename, module);
        const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
        });
        const installedModule = createRequire(filename);
        const require = (id) => {
            if (overrides.has(id)) return overrides.get(id);
            if (id.startsWith(".")) return load(resolve(dirname(filename), id + ".ts"));
            if (id.startsWith("@/")) return load("src/" + id.slice(2) + ".ts");
            return installedModule(id);
        };
        runInNewContext(outputText, { require, module, exports: module.exports, structuredClone });
        return module.exports;
    }
    return load;
}

function createNotificationFixture() {
    const center = "src/features/notification-center/";
    const stored = new Map();
    const sent = [];
    const locale = { current: zh };
    const settings = { desktop: { enabled: true } };
    let eventSequence = 0;
    const replacements = new Map([
        ["@/i18n/pluginI18n", { getHostI18n: () => locale.current }],
        ["@/libs/runtime-id", { createRuntimeId: () => "event-" + ++eventSequence }],
        [resolve(repository, center + "notification-center-storage.ts"), {
            readJSON: async (key, schema) => stored.has(key) ? schema.parse(structuredClone(stored.get(key))) : null,
            writeJSON: async (key, value, schema) => {
                const parsed = schema.parse(value);
                stored.set(key, structuredClone(parsed));
                return parsed;
            },
        }],
        [resolve(repository, center + "notification-center-locks.ts"), { notificationLockName: (kind, key) => kind + ":" + key, withNotificationLock: (_key, operation) => operation() }],
        [resolve(repository, center + "notification-center-events.ts"), { broadcastNotificationCenterEvent: () => {} }],
        [resolve(repository, center + "notification-center-redact.ts"), { redactMessage: (message) => String(message) }],
        [resolve(repository, center + "notification-center-settings-store.ts"), { isNotificationCenterFeatureAvailable: () => true, loadNotificationCenterSettings: async () => settings }],
        [resolve(repository, center + "notification-center-plugin.ts"), { assertNotificationCenterFeatureAvailable: () => {} }],
        [resolve(repository, center + "notification-center-device.ts"), { getNotificationDeviceId: () => "test-device", isDesktopNotificationRuntime: () => true }],
        [resolve(repository, center + "channels/desktop-channel.ts"), {
            sendDesktopNotification: async (event) => sent.push(event),
            sendDesktopTestNotification: async (event) => sent.push(event),
        }],
        [resolve(repository, center + "channels/feishu-channel.ts"), {}],
        [resolve(repository, center + "channels/mobile-local-channel.ts"), {}],
        [resolve(repository, center + "channels/webhook-channel.ts"), {}],
    ]);
    const load = loadTypescript(replacements);
    return {
        stored,
        sent,
        locale,
        service: load(center + "notification-center-service.ts"),
        history: load(center + "notification-center-history-store.ts"),
    };
}

test("switching language keeps the occurrence and destination keys and skips a recorded delivery after restart", async () => {
    const fixture = createNotificationFixture();
    const event = {
        source: "task", type: "task_reminder", occurrenceKey: "task:legacy:2026-12-11T08:30:00",
        title: "旧通知标题", content: "用户自定义正文", scheduledAt: "2026-12-11T08:30:00Z",
    };
    const targets = [{ kind: "desktop" }];
    const first = await fixture.service.notify(event, { targets });
    assert.equal(first.delivered[0].targetKey, "desktop:test-device");
    assert.equal(fixture.sent[0].content, event.content);
    const persisted = JSON.stringify([...fixture.stored]);
    const restarted = createNotificationFixture();
    for (const [key, value] of fixture.stored) restarted.stored.set(key, value);
    restarted.locale.current = en;
    const next = await restarted.service.notify({ ...event, title: "New language", content: "Translated example" }, { targets });
    assert.equal(next.occurrenceKey, first.occurrenceKey);
    assert.equal(next.skipped[0].targetKey, first.delivered[0].targetKey);
    assert.equal(restarted.sent.length, 0);
    assert.equal(JSON.stringify([...restarted.stored]), persisted);
    assert.equal((await restarted.history.loadNotificationHistoryYear(2026)).records[0].title, "旧通知标题");
});

test("receipt snapshots stay original when a failed notification is retried", async () => {
    const { history } = createNotificationFixture();
    const event = { source: "review", type: "review_due", occurrenceKey: "review:legacy", title: "原通知", content: "原正文", scheduledAt: "2026-12-11T08:30:00Z" };
    const target = { targetKey: "desktop:test-device", targetKind: "desktop", targetTitle: "旧桌面" };
    await history.recordNotificationDelivery(event, "first", { ...target, status: "failed" });
    await history.recordNotificationDelivery({ ...event, title: "New title" }, "retry", { ...target, status: "delivered", targetTitle: "Desktop" });
    const saved = (await history.loadNotificationHistoryYear(2026)).records[0];
    assert.equal(saved.title, "原通知");
    assert.equal(saved.targetTitle, "旧桌面");
    assert.equal(saved.status, "delivered");
    assert.equal(saved.attemptCount, 2);
});

test("system tests and newly created rule titles follow the locale while custom webhook text stays literal", async () => {
    const fixture = createNotificationFixture();
    assert.ok((await fixture.service.testDesktop()).ok);
    fixture.locale.current = en;
    assert.ok((await fixture.service.testDesktop()).ok);
    assert.equal(fixture.sent[0].title, "思源通知中心测试");
    assert.equal(fixture.sent[1].title, "SiYuan notification test");
    assert.match(fixture.sent[0].content, /配置成功/);
    assert.match(fixture.sent[1].content, /channel is working/);
    assert.equal(fixture.stored.size, 0);

    let language = zh;
    const load = loadTypescript(new Map([["@/i18n/pluginI18n", { getHostI18n: () => language }]]));
    const { createDefaultFocusNotifySettings } = load("src/features/focus-notify/constants.ts");
    const { renderExternalJsonTemplate } = load("src/features/notification-center/channels/external-template.ts");
    const oldRule = createDefaultFocusNotifySettings().rules[0];
    const customTemplate = '{"prefix":"我的模板","text":"{{content}}"}';
    language = en;
    assert.equal(oldRule.title, "专注时间结束");
    assert.equal(createDefaultFocusNotifySettings().rules[0].title, "Focus session finished");
    const payload = renderExternalJsonTemplate(customTemplate, { ...fixture.sent[1], content: '我的原文\n"保留"' });
    assert.equal(JSON.stringify(payload), '{"prefix":"我的模板","text":"我的原文\\n\\"保留\\""}');
});

test("mobile surface keeps form identifiers and accessible short labels", () => {
    const form = source("src/homepage/mobileHomepage/MobileWidgetContentForm.svelte");
    const sidebar = source("src/components/utils/widgetBlock/widget/enhancedDiary/workspace/components/WorkspaceSidebar.svelte");
    compile(form, { filename: "MobileWidgetContentForm.svelte", generate: false });
    compile(sidebar, { filename: "WorkspaceSidebar.svelte", generate: false });
    assert.match(form, /option\("普通", t\(/);
    assert.match(form, /value: VIRTUAL_UNGROUPED_ID/);
    const statisticsTitle = en.t("widget.statisticalCard.title");
    assert.equal(projectWidgetTitle("statisticalCard", "统计卡片", statisticsTitle), statisticsTitle);
    assert.equal(projectWidgetTitle("statisticalCard", "自定义统计卡片", statisticsTitle), "自定义统计卡片");
    assert.match(form, /TaskManTitle: normalizeString\(form.TaskManTitle, "📋任务管理"\)/);
    assert.match(sidebar, /aria-label=\{tab.label\}/);
    assert.match(sidebar, /mobile && !sheet \? tab.shortLabel/);
    for (const tab of ["overview", "tasks", "projects", "records", "review"]) {
        assert.ok(en.t("mobile.diary.nav." + tab).length <= 8);
        assert.match(zh.t("mobile.diary.nav." + tab), /\p{Script=Han}/u);
    }
});

test("the enhanced diary retains the historical monthly period key in both languages", () => {
    let language = zh;
    const fixtureModules = new Map([
        ["@/i18n/pluginI18n", { getHostI18n: () => language }],
        ["@/components/utils/widgetBlock/widget/enhancedDiary/workspace/enhancedDiaryWorkspaceTaskService", {}],
        ["@/components/utils/widgetBlock/widget/enhancedDiary/enhancedDiaryDoc", {}],
        ["@/components/utils/widgetBlock/widget/enhancedDiary/enhancedDiaryUtils", {}],
        ["@/components/utils/widgetBlock/widget/enhancedDiary/enhancedDiaryConfig", {}],
        ["@/components/utils/widgetBlock/widget/enhancedDiary/enhancedDiaryIndex", {}],
        ["@/components/utils/widgetBlock/widget/enhancedDiary/enhancedDiaryTypes", {}],
        ["@/components/tools/date-utils", {}],
    ]);
    const load = loadTypescript(fixtureModules);
    const { enhancedDiaryReviewOccurrenceKey } = load("src/features/enhanced-diary-notify/enhanced-diary-notify-rules.ts");
    const range = { start: "2026-11-01", end: "2026-11-30" };
    const previous = enhancedDiaryReviewOccurrenceKey("month", "saved-rule", range);
    language = en;
    assert.equal(enhancedDiaryReviewOccurrenceKey("month", "saved-rule", range), previous);
    assert.equal(previous, "enhanced-diary:month-review-due:saved-rule:2026-11-01 至 2026-11-30");
});
