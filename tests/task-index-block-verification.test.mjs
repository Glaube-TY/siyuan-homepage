import assert from "node:assert/strict";
import { test } from "node:test";
import {
    verifyIndexedTaskBlockWithDeps,
    preserveTasksMissingFromSqlWithDeps,
    ensureUnindexedTaskBlockExistsWithDeps,
    isBlockNotFoundError,
} from "../src/components/tools/taskIndexVerification.ts";

const noopSleep = async () => {};

test("verifyIndexedTaskBlockWithDeps never falls back to getBlockInfo when checkBlockExist throws or returns non-true", async () => {
    let getBlockInfoCalls = 0;
    const task = { id: "20261217113647-3cheyce", root_id: "doc-1", markdown: "- [ ]" };

    const statusOnThrow = await verifyIndexedTaskBlockWithDeps(task, {
        checkBlockExist: async () => {
            throw new Error("temporary network error");
        },
        getBlockInfo: async () => {
            getBlockInfoCalls += 1;
            return null;
        },
        getBlockTreeInfos: async () => ({}),
        getBlockKramdowns: async () => ({}),
        isTaskType: () => true,
        isTaskMarkdown: () => true,
        sleep: noopSleep,
    });

    assert.equal(statusOnThrow, "unknown");
    assert.equal(getBlockInfoCalls, 0);

    const statusOnNull = await verifyIndexedTaskBlockWithDeps(task, {
        checkBlockExist: async () => null,
        getBlockInfo: async () => {
            getBlockInfoCalls += 1;
            return null;
        },
        getBlockTreeInfos: async () => ({}),
        getBlockKramdowns: async () => ({}),
        isTaskType: () => true,
        isTaskMarkdown: () => true,
        sleep: noopSleep,
    });

    assert.equal(statusOnNull, "unknown");
    assert.equal(getBlockInfoCalls, 0);
});

test("verifyIndexedTaskBlockWithDeps classifies deleted block as missing when getBlockInfo reports not found", async () => {
    const task = { id: "20261217115255-bhxj1ly", root_id: "doc-1", markdown: "- [ ]" };
    const notFoundErr = Object.assign(new Error("[getBlockInfo] 思源 API 调用失败：code=-1，msg=未找到 ID 为 [20261217115255-bhxj1ly] 的内容块"), {
        siyuanCode: -1,
        siyuanMsg: "未找到 ID 为 [20261217115255-bhxj1ly] 的内容块",
    });

    assert.equal(isBlockNotFoundError(notFoundErr), true);

    const status = await verifyIndexedTaskBlockWithDeps(task, {
        checkBlockExist: async () => true,
        getBlockInfo: async () => {
            throw notFoundErr;
        },
        getBlockTreeInfos: async () => ({}),
        getBlockKramdowns: async () => ({}),
        isTaskType: () => true,
        isTaskMarkdown: () => true,
        sleep: noopSleep,
    });

    assert.equal(status, "missing");
});

test("preserveTasksMissingFromSqlWithDeps drops deleted newly-created task instead of keeping it for 30s", async () => {
    const nowIso = new Date().toISOString();
    const deletedTask = { id: "20261217115251-zuac31z", root_id: "doc-1", markdown: "- [ ]", indexedAt: nowIso };
    const stillExistingTask = { id: "20261217115252-abcd123", root_id: "doc-1", markdown: "- [ ] keep", indexedAt: nowIso };
    const transientUnknownTask = { id: "20261217115253-efgh456", root_id: "doc-1", markdown: "- [ ] transient", indexedAt: nowIso };

    const preserved = await preserveTasksMissingFromSqlWithDeps(
        [deletedTask, stillExistingTask, transientUnknownTask],
        [],
        ["doc-1"],
        async (task) => {
            if (task.id === deletedTask.id) return "missing";
            if (task.id === stillExistingTask.id) return "exists";
            return "unknown";
        },
    );

    assert.deepEqual(
        preserved.map((item) => item.id),
        [stillExistingTask.id, transientUnknownTask.id],
    );
});

test("ensureUnindexedTaskBlockExistsWithDeps checks checkBlockExist before getBlockInfo", async () => {
    let getBlockInfoCalls = 0;

    const missing = await ensureUnindexedTaskBlockExistsWithDeps("20261217113647-3cheyce", {
        checkBlockExist: async () => false,
        getBlockInfo: async () => {
            getBlockInfoCalls += 1;
            return { rootID: "doc-1" };
        },
    });
    assert.equal(missing, "missing");
    assert.equal(getBlockInfoCalls, 0);

    const unknownOnErr = await ensureUnindexedTaskBlockExistsWithDeps("20261217113647-3cheyce", {
        checkBlockExist: async () => {
            throw new Error("boom");
        },
        getBlockInfo: async () => {
            getBlockInfoCalls += 1;
            return { rootID: "doc-1" };
        },
    });
    assert.equal(unknownOnErr, "unknown");
    assert.equal(getBlockInfoCalls, 0);
});
