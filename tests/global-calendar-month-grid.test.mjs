
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = (path) => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");

function compileCalendarModule(path, resolve = () => assert.fail("Unexpected calendar import")) {
  const compiled = ts.transpileModule(source(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function("require", "exports", compiled.outputText)(resolve, exports);
  return exports;
}

const calendarTypes = compileCalendarModule("features/global-calendar/global-calendar-types.ts");
const { buildCalendarRangeSegments, fitCalendarMonthWeek, isCalendarRangeEvent } = compileCalendarModule(
  "features/global-calendar/global-calendar-layout.ts",
  (specifier) => {
    assert.equal(specifier, "./global-calendar-types");
    return calendarTypes;
  },
);

const measuredDesktop = (height) => ({ height, laneHeight: 32, laneGap: 3, overflowHeight: 21 });
const measuredTouch = (height) => ({ height, laneHeight: 20, laneGap: 3, overflowHeight: 44 });
const december = (day) => "2026-12-" + String(day).padStart(2, "0");
const dates = Array.from({ length: 7 }, (_, index) => december(index + 21));
const calendarEvent = (id, day, source = "schedule", last = day) => ({
  id, title: id, source, date: december(day), startAt: december(day), endAt: december(last),
});
const segment = (id, startColumn, span, lane) => ({
  event: calendarEvent(id, 21), startColumn, span, lane, continuesBefore: false, continuesAfter: false,
});

test("measured 32-pixel host buttons fit exactly and reserve space only when necessary", () => {
  const Tuesday = ["first", "second", "third"].map((title) => calendarEvent(title, 22));
  const Saturday = calendarEvent("independent day", 26);
  const segments = buildCalendarRangeSegments([...Tuesday, Saturday], dates);
  const full = fitCalendarMonthWeek(segments, 7, measuredDesktop(102));
  assert.deepEqual(full.visibleSegments, segments);
  assert.deepEqual(full.hiddenCounts, [0, 0, 0, 0, 0, 0, 0]);

  const compact = fitCalendarMonthWeek(segments, 7, measuredDesktop(57.5));
  assert.deepEqual(compact.visibleSegments.map(({ event }) => event.id), ["first", "independent day"]);
  assert.deepEqual(compact.hiddenCounts, [0, 2, 0, 0, 0, 0, 0]);

  const expanded = fitCalendarMonthWeek(segments, 7, measuredDesktop(102.01));
  assert.deepEqual(expanded.visibleSegments, segments);
  assert.deepEqual(expanded.hiddenCounts, full.hiddenCounts);
  assert.deepEqual(fitCalendarMonthWeek(segments, 7, measuredDesktop(101.99)).hiddenCounts, [0, 1, 0, 0, 0, 0, 0]);
});

test("countdown and diary remain independent from multi-day range and hidden counts", () => {
  const original = [
    calendarEvent("跨周", 20, "schedule", 29),
    calendarEvent("相邻日单独任务", 22, "tasks"),
    calendarEvent("第三条独立日程", 22),
    calendarEvent("纪念日", 22, "countdown"),
    calendarEvent("日记", 22, "diary"),
  ];
  const earlierWeek = buildCalendarRangeSegments(original.filter(isCalendarRangeEvent), dates);
  const followingWeek = buildCalendarRangeSegments(original.filter(isCalendarRangeEvent),
    ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  const result = fitCalendarMonthWeek(earlierWeek, 7, measuredDesktop(57.5));
  assert.equal(result.visibleSegments.length, 1);
  assert.equal(result.visibleSegments[0].span, 7);
  assert.equal(result.visibleSegments[0].continuesBefore, true);
  assert.equal(result.visibleSegments[0].continuesAfter, true);
  assert.deepEqual(result.hiddenCounts, [0, 2, 0, 0, 0, 0, 0]);
  const next = fitCalendarMonthWeek(followingWeek, 7, measuredDesktop(57.5));
  assert.equal(next.visibleSegments.length, 1);
  assert.equal(next.visibleSegments[0].span, 2);
  assert.equal(next.visibleSegments[0].continuesBefore, true);
  assert.equal(next.visibleSegments[0].continuesAfter, false);
  assert.deepEqual(next.hiddenCounts, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(original.length, 5);
});

test("a 44-pixel touch target displaces complete connected spans, not dates or unrelated lanes", () => {
  const earlier = segment("visible lane", 1, 7, 1);
  const untouched = segment("last day", 7, 1, 3);
  const chain = [
    segment("tail", 4, 2, 3),
    segment("middle", 3, 2, 2),
    segment("entry", 2, 2, 3),
    segment("past capacity", 2, 1, 4),
  ];
  const fitted = fitCalendarMonthWeek([...chain, earlier, untouched], 7, measuredTouch(100));
  assert.deepEqual(fitted.visibleSegments, [earlier, untouched]);
  assert.deepEqual(fitted.hiddenCounts, [0, 2, 2, 2, 1, 0, 0]);
  assert.deepEqual(fitCalendarMonthWeek([], 7, measuredTouch(44)).hiddenCounts, Array(7).fill(0));
  assert.deepEqual(fitCalendarMonthWeek([segment("already fits", 7, 1, 0)], 7, measuredTouch(44)).visibleSegments.map(item => item.event.id), ["already fits"]);
});

test("month overflow uses the original documented day panel and keeps keyboard focus local", () => {
  const root = "components/utils/widgetBlock/widget/globalCalendar/";
  const grid = source(root + "GlobalCalendarMonthGrid.svelte");
  const detail = source(root + "GlobalCalendarDetailDialog.svelte");
  assert.match(grid, /observer\.observe\(layer\);[^]*observer\.observe\(laneProbe\);[^]*observer\.observe\(overflowProbe\);/);
  assert.match(grid, /class="range-more"[^]*aria-label=\{workspaceMessage\("workspaces\.calendar\.moreDayEntries"[^]*onSelectDate\?\.\(cell\.key, event\.currentTarget\)/);
  assert.match(grid, /event\.target !== event\.currentTarget/);
  assert.match(detail, /function selectDate\(date: string, trigger\?: HTMLButtonElement\): void/);
  assert.match(detail, /onSelectDate=\{selectDate\}/);
  assert.match(detail, /const selectedEvents = \$derived\(events\.filter\(\(event\) => eventOccursOn\(event, selectedDate\)\)\)/);
  assert.match(detail, /registerMobileDialogNavigation\(closeDayPanel/);
  assert.match(detail, /trigger\.focus\(\{ preventScroll: true \}\)/);
  for (const locale of ["en_US", "zh_CN"]) {
    const translated = JSON.parse(readFileSync(new URL("../public/i18n/" + locale + ".json", import.meta.url), "utf8"));
    assert.match(translated["workspaces.calendar.moreDayEntries"], /\{value1\}.*\{value2\}/);
  }
});
