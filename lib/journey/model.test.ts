import { expect, it } from "vitest";
import {
  draft,
  finished,
  goals2027,
  normalizeEntry,
  overall,
  period,
  progress,
  type Entry,
  type Library,
} from "./model";
const date = "2027-01-01";
const entry = (fields: Partial<Entry> = {}): Entry => ({ ...draft(date), title: "Afterlight", ...fields });
const lib = (...entries: Entry[]): Library => ({ entries, goals: goals2027, notes: [] });
const rows = (...entries: Entry[]) => progress(lib(...entries), 2027, date);
it("has all targets and leaves overall completion equally weighted", () => {
  expect(goals2027.map((g) => g.target)).toEqual([50, 12, 365, 12, 12, 24, 52, 12, 24, 12, 6, 4, 6, 12]);
  expect(overall([])).toBeNull();
  expect(overall(rows().map((g, i) => ({ ...g, count: i === 0 ? 500 : 0 })))).toBe(7);
  expect(overall(rows().map((g) => ({ ...g, count: g.target })))).toBe(100);
});
it("counts a shared experience once per matching goal and recomputes corrections", () => {
  const doc = entry({ category: "documentary", extra: ["movie", "movie"] });
  expect(rows(doc, doc, entry())[0].count).toBe(1);
  expect(rows(doc)[10].count).toBe(1);
  for (const correction of [
    { first_time: false },
    { status: "paused" as const },
    { completed: "2026-12-31" },
    { completed: "2027-01-02" },
  ])
    expect(rows({ ...doc, ...correction })[0].count).toBe(0);
  expect(rows()[0].count).toBe(0);
  expect(rows(doc)[0].reached).toEqual([{ day: date, n: 1 }]);
});
it("keeps different seasons separate, deduplicates artists across years", () => {
  const a = entry({ category: "song", creator: "River", extra: ["artist"] });
  const b = entry({ category: "artist", title: "  RIVER " });
  const s = entry({ category: "tv", season: 1 });
  const r = rows(a, b, { ...a, title: "B" }, s, { ...s, season: 2 });
  expect([r[2].count, r[3].count, r[6].count]).toEqual([2, 2, 1]);
  expect(rows(a, { ...b, completed: "2026-12-31" })[6].count).toBe(0);
});
it("supports tag based custom annual goals, archives and corrected local dates", () => {
  const l = lib(entry({ tags: ["parks"], category: "place", discovered: "2026-12-31" }));
  l.goals = [{ ...goals2027[0], tag: "Parks", category: "any", archived: true }];
  const r = progress(l, 2027, date);
  expect(r[0].count).toBe(1);
  expect(overall(r)).toBeNull();
  expect(finished(l.entries, "2026")).toHaveLength(0);
  expect(period("2028-02-29", "Month")[0]).toBe("2028-02");
});
it("rejects impossible, future and inverted dates, missing season or artist", () => {
  for (const fields of [
    { discovered: "2026-02-29" },
    { started: "2026-10-01" },
    { completed: "2027-01-02" },
    { category: "anime" as const },
    { extra: ["artist" as const] },
  ])
    expect(() => normalizeEntry(entry(fields), date)).toThrow();
  expect(normalizeEntry(entry({ tags: [" A ", "a"], status: "planned" }), date)).toMatchObject({
    tags: ["a"],
    completed: null,
  });
});
