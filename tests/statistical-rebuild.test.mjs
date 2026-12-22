import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const compiled = ts.transpileModule(readFileSync(new URL("../src/components/tools/statisticalAPI.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function fixture(count, pageCap, fault) {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE blocks(id TEXT PRIMARY KEY, root_id, box, path, hpath, ial, type, subtype, content, markdown, created, updated);
        WITH RECURSIVE seq(n) AS (SELECT 1 WHERE ${count} > 0 UNION ALL SELECT n+1 FROM seq WHERE n < ${count})
        INSERT INTO blocks SELECT printf('%014d',n), 'root', 'box','/doc','/Doc','',CASE n WHEN 1 THEN 'd' ELSE 'p' END,'','ab','','20250102000000','20260401000000' FROM seq`);
    const original = JSON.stringify({ version: 2, complete: true, updatedAt: "old", totals: { blocksCount: 3 },
        firstBlockCreated: "20190102000000", docs: { earlier: { id: "earlier", totals: { blocksCount: 3 } } } });
    let saved = original;
    let pageCount = 0;
    let writes = 0;
    let largestPage = 0;
    const dependencies = {
        "@/api": {
            getFileChecked: async () => {
                if (fault === "readBefore") throw Error("original unavailable");
                if (fault === "readback" && writes) return original;
                return saved;
            },
            putFileChecked: async (_path, directory, blob) => {
                if (!directory) { writes++; saved = await blob.text(); }
            },
        },
        "@/i18n/pluginI18n": { getHostI18n: () => ({ t: (key) => key }) },
        "@/components/tools/siyuanComponentDataApi": {
            runHomepageManualIndexSqlQuery: async (_plugin, stmt, { maxLimit }) => {
                assert.match(stmt, /ORDER BY id (ASC|DESC)\s+LIMIT (1|2000)\b/);
                assert.doesNotMatch(stmt, /OFFSET/i);
                if (maxLimit === 1) return { ok: true, rows: db.prepare(stmt).all() };
                assert.equal(maxLimit, 2000);
                assert.ok(++pageCount < 1500);
                if (pageCount === 2 && fault === "query") return { ok: false, reason: "offline" };
                if (pageCount === 2 && fault === "repeat") return { ok: true, rows: [{ id: "00000000000001", type: "p" }] };
                if (pageCount === 2 && fault === "empty") return { ok: true, rows: [] };
                const rows = db.prepare(`SELECT * FROM (${stmt}) LIMIT ?`).all(pageCap);
                largestPage = Math.max(largestPage, rows.length);
                return { ok: true, rows };
            },
        },
    };
    const exports = {};
    runInNewContext(compiled, { exports, Blob, require: (id) => dependencies[id] || {} });
    return { rebuild: () => exports.rebuildStatIndexFromGlobalSql({}), original, close: () => db.close(),
        inspect: () => ({ saved, writes, largestPage, pageCount }) };
}

for (const [count, cap] of [[200000, 2000], [200513, 317], [0, 2000]]) {
    test(`manual statistical rebuild completes ${count} rows with kernel pages capped at ${cap}`, async () => {
        const db = fixture(count, cap);
        try {
            const result = await db.rebuild();
            assert.equal(result.lastStatus, "success", result.lastMessage);
            assert.equal(result.migratedCount, count);
            const { saved, writes, largestPage, pageCount } = db.inspect();
            const index = JSON.parse(saved);
            assert.equal(writes, 1);
            assert.equal(pageCount, Math.ceil(count / cap));
            assert.equal(largestPage, Math.min(count, cap));
            assert.equal(index.complete, true);
            assert.equal(index.firstBlockCreated, "20190102000000");
            assert.equal(index.totals.blocksCount, count);
            assert.equal(index.totals.wordsCount, count * 2);
            assert.equal(index.totals.docsCount, count ? 1 : 0);
            assert.equal(index.totals.paragraphBlocksCount, Math.max(0, count - 1));
            assert.deepEqual(Object.keys(index.docs), count ? ["root"] : []);
            if (count) assert.deepEqual(index.docs.root.totals, index.totals);
        } finally { db.close(); }
    });
}

for (const fault of ["repeat", "empty", "query", "readBefore", "readback"]) {
    test(`manual statistical rebuild rejects ${fault} without reporting partial success`, async () => {
        const db = fixture(12, 3, fault);
        try {
            const result = await db.rebuild();
            assert.equal(result.lastStatus, "error");
            assert.equal(result.migratedCount, 0);
            const { saved, writes, pageCount } = db.inspect();
            if (fault !== "readback") {
                assert.equal(saved, db.original);
                assert.equal(writes, 0);
                assert.ok(pageCount <= 2);
            } else assert.equal(writes, 1);
        } finally { db.close(); }
    });
}
