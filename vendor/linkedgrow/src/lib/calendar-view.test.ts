import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarWeekDateRange, calendarPeriodValue, parseCalendarPeriod, calendarRange, calendarDateKey, calendarMonth, calendarWeek, moveCalendarPeriod, readCalendarRecords } from "./calendar-view";

test("Monday-first week crosses a year boundary", () => {
  const days = calendarWeek(new Date(2027, 0, 1, 12));
  assert.equal(calendarDateKey(days[0].year, days[0].month, days[0].day), "2026-12-28");
  assert.equal(calendarDateKey(days[6].year, days[6].month, days[6].day), "2027-01-03");
  assert.ok(days.every(day => day.isCurrentMonth));
});

test("Sunday belongs to the preceding Monday's week", () => {
  assert.equal(calendarWeek(new Date(2027, 0, 3, 12))[0].day, 28);
});

test("month grids contain leap day and six complete weeks", () => {
  const leap = calendarMonth(2024, 1);
  assert.equal(leap.length, 42);
  assert.equal(leap.filter(day => day.isCurrentMonth).length, 29);
  assert.equal(calendarMonth(2025, 1).filter(day => day.isCurrentMonth).length, 28);
  assert.equal(new Date(leap[0].year, leap[0].month, leap[0].day).getDay(), 1);
});

test("period navigation uses calendar dates and clamps leap day", () => {
  assert.equal(moveCalendarPeriod(new Date(2026, 11, 31), "week", 1).getFullYear(), 2027);
  assert.equal(moveCalendarPeriod(new Date(2026, 11, 31), "month", 1).getMonth(), 0);
  const previous = moveCalendarPeriod(new Date(2024, 1, 29), "year", -1);
  assert.equal(previous.getMonth(), 1);
  assert.equal(previous.getDate(), 28);
});

test("calendar records include pages beyond the first hundred", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async input => {
    const url = new URL(String(input), "http://calendar.local");
    calls.push(url.searchParams.get("offset") || "");
    const offset = Number(url.searchParams.get("offset"));
    return Response.json({ posts: Array.from({ length: offset === 0 ? 100 : 1 }, (_, index) => ({ id: String(offset + index) })) });
  };
  try {
    const result = await readCalendarRecords("/api/posts", "posts");
    assert.equal(result.length, 101);
    assert.deepEqual(calls, ["0", "100"]);
  } finally { globalThis.fetch = original; }
});

test("failed pages do not return a misleading partial calendar", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response("Unavailable", { status: 503 });
  try { await assert.rejects(readCalendarRecords("/api/posts", "posts"), /Could not load/); }
  finally { globalThis.fetch = original; }
});

test("ISO week ranges use the week year and include both endpoints",()=>{
  assert.equal(calendarPeriodValue(new Date(2027,0,1,12),"week"),"2026-W53");
  const range=calendarRange("2026-W53","2027-W02","week");
  assert.equal(range.count,3);
  assert.equal(calendarDateKey(range.start.getFullYear(),range.start.getMonth(),range.start.getDate()),"2026-12-28");
  assert.equal(calendarDateKey(range.end.getFullYear(),range.end.getMonth(),range.end.getDate()),"2027-01-17");
  assert.equal(parseCalendarPeriod("2025-W53","week"),null);
});
test("month and year ranges include leap days and cross year boundaries",()=>{
  const months=calendarRange("2023-12","2024-02","month");
  assert.equal(months.count,3);assert.equal(months.end.getDate(),29);
  const years=calendarRange("2024","2026","year");
  assert.equal(years.count,3);assert.equal(years.end.getMonth(),11);assert.equal(years.end.getDate(),31);
  assert.equal(calendarRange("2026-03","2026-03","month").count,1);
});
test("range validation rejects invalid dates and reversed endpoints",()=>{
  for(const [from,to,view] of [["2026-13","2027-01","month"],["2027-W03","2027-W01","week"],["2027","2026","year"],["","2027","year"]] as const){
    assert.throws(()=>calendarRange(from,to,view));
  }
  assert.equal(calendarRange("2026-W10","2026-W13","week").count,4);
});

test("week date range preserves exact inclusive endpoints across year boundaries", () => {
  const range=calendarWeekDateRange("2026-12-30","2027-01-05");
  assert.equal(range.count,2);
  assert.equal(range.selectionStart.getDate(),30);
  assert.equal(range.start.getDate(),28);
  assert.equal(range.end.getDate(),5);
  assert.equal(range.end.getFullYear(),2027);
  assert.equal(calendarWeekDateRange("2027-01-03","2027-01-03").count,1);
});

test("week date selection rejects impossible dates and reversed days within a week", () => {
  for(const [from,to] of [["2027-02-29","2027-03-01"],["2027-01-05","2027-01-04"],["2027-W01","2027-W02"],["","2027-01-01"]]){
    assert.throws(()=>calendarWeekDateRange(from,to));
  }
  assert.equal(calendarWeekDateRange("2024-02-29","2024-02-29").end.getDate(),29);
});
