import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compile } from "sass-embedded";
import {
    assertWidgetHttpStatus,
    describeDesktopWidgetFailure,
    fetchDesktopWidget,
    getHeadlineLink,
    splitHistoryHeadline,
} from "../src/utils/desktopWidgetRequest.ts";
import { parseConstellationPercentage } from "../src/components/utils/widgetBlock/widget/constellation/constellationShared.ts";
import { hotSourceCategories } from "../src/components/utils/widgetBlock/widget/HOT/hotSourceCategories.ts";

test("desktop homepage Bilibili uses the shared hotboard provider and reads its list", () => {
    const hotWidget = readFileSync(new URL("../src/components/utils/widgetBlock/widget/HOT/HOT.svelte", import.meta.url), "utf8");
    assert.match(hotWidget, /desktopBilibili = source === "bilibili" && placement === "homepage"/);
    assert.match(hotWidget, /desktopBilibili\s*\? "https:\/\/uapis\.cn\/api\/v1\/misc\/hotboard\?type=bilibili"\s*:\s*"https:\/\/dailyhotapi\.3yu3\.top\/bilibili"/);
    assert.match(hotWidget, /if \(desktopBilibili && !Array\.isArray\(data\?\.list\)\) throw new Error/);
    assert.match(hotWidget, /hotList = desktopBilibili \? parseUapisHotData\(data\.list\) : parser\(data\)/);
});

test("desktop widget failures distinguish timeout, offline, permission and service outage", () => {
    assert.equal(describeDesktopWidgetFailure(new DOMException("aborted", "TimeoutError")), "请求超时");
    assert.equal(describeDesktopWidgetFailure(new TypeError("Failed to fetch")), "网络连接不可用");
    assert.equal(describeDesktopWidgetFailure(Object.assign(new Error("origin unavailable"), { status: 503 })), "服务暂不可用（503）");
    assert.equal(describeDesktopWidgetFailure(new Error("HTTP 403")), "访问被拒绝（403）");
    assert.equal(describeDesktopWidgetFailure(new SyntaxError("private URL or response body")), "暂时无法读取数据");
    assert.doesNotThrow(() => assertWidgetHttpStatus(200));
});

test("failed desktop requests can be retried with a fresh signal and no stale cache", async (context) => {
    const requests = [];
    context.mock.method(globalThis, "fetch", async (url, options) => {
        requests.push({ url, options });
        return new Response("{}", { status: requests.length === 1 ? 503 : 200 });
    });
    const first = new AbortController();
    await assert.rejects(fetchDesktopWidget("https://example.invalid/weather", first.signal), /HTTP 503/);
    first.abort();
    const response = await fetchDesktopWidget("https://example.invalid/weather");
    assert.equal(response.status, 200);
    assert.equal(requests[0].options.signal.aborted, true);
    assert.equal(requests[1].options.signal.aborted, false);
    assert.deepEqual(requests.map(({ options }) => options.cache), ["no-store", "no-store"]);
});

test("headline links and dates retain readable text while horoscope metrics stay bounded", () => {
    assert.equal(getHeadlineLink("https://example.invalid/news/1"), "https://example.invalid/news/1");
    assert.equal(getHeadlineLink("javascript:alert(1)"), "");
    assert.equal(getHeadlineLink(null), "");
    assert.deepEqual(splitHistoryHeadline("1901年：首次颁发诺贝尔奖"), { year: "1901年", headline: "首次颁发诺贝尔奖" });
    assert.deepEqual(splitHistoryHeadline("公元前 210年 史载"), { year: "公元前 210年", headline: "史载" });
    assert.deepEqual(splitHistoryHeadline("没有明确年份的条目"), { year: "", headline: "没有明确年份的条目" });
    assert.equal(parseConstellationPercentage("82.5 %"), 82.5);
    assert.equal(parseConstellationPercentage("106%"), 100);
    assert.equal(parseConstellationPercentage("三颗星"), null);
    const sources = hotSourceCategories.flatMap((group) => group.sources.map((entry) => entry.value));
    assert.equal(new Set(sources).size, sources.length);
    assert.ok(sources.includes("bilibili") && sources.includes("baidu"));
});

test("only the ten supported desktop cards receive the media typography and focus treatment", () => {
    const stylesheet = fileURLToPath(new URL("../src/homepage/theme/builtins/classic/widgets/index.scss", import.meta.url));
    const css = compile(stylesheet).css;
    const group = css.match(/([^{}]+)\{([^{}]*--hp-life-ink:[^{}]+)\}/);
    assert.match(group[1], /\[data-hp-compact-widgets\].*data-widget-placement=homepage/s);
    assert.deepEqual([...group[1].matchAll(/data-widget-type=(\w+)/g)].map((match) => match[1]), [
        "weather", "musicPlayer", "almanac", "PicCaro", "CYBMOK", "HOT", "News", "dailyQuote", "constellation", "historyDays",
    ]);
    assert.match(group[2], /font-variant-numeric: tabular-nums/);
    assert.match(group[2], /font-kerning: none/);
    assert.match(css, /data-widget-type=PicCaro[^{]+::part\(button-prev\):focus-visible/);
});
