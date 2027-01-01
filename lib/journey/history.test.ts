import { it, expect, vi } from "vitest";
import { draft, goals2027, period, type Library } from "./model";
import { report, years } from "./history";
import { recommendations } from "./picks";
import { notices } from "./notices";
import { findBooks } from "./books";
import { recapNotes, recapPicks } from "./recaps";

const today = "2027-01-01";
const library: Library = {
  goals: goals2027,
  notes: [],
  entries: [
    {
      ...draft(today, "song"),
      title: "Blue",
      genre: "Jazz",
      favorite: true,
      creator: "River",
      rating: 5,
      extra: ["artist"],
    },
    { ...draft("2026-12-31", "book"), title: "Sky", genre: "Fantasy", rating: 4 },
    { ...draft(today, "social"), title: "Potluck", genre: "Cooking", thoughts: "Wonderful." },
    { ...draft(today, "book"), title: "Next", status: "planned", completed: null },
    { ...draft("2027-02-02", "movie"), title: "Later", genre: "Jazz" },
  ],
};
it("keeps the year boundary, YTD cutoff, favorites, milestones and rating gaps honest", () => {
  const result = report(library, "2027", today);
  expect(result.entries.map((e) => e.title)).toEqual(["Blue", "Potluck"]);
  expect(result.opened.map((e) => e.title)).toEqual(["Next"]);
  expect(result.artists).toEqual([{ label: "River", count: 1 }]);
  expect(result.days).toBe(1);
  expect(result.ratings.map((r) => r.count)).toEqual([1, 0, 0, 0, 0, 1]);
  expect(result.social[0].thoughts).toBe("Wonderful.");
  expect(result.marks.length).toBe(3);
  expect(result.monthly[0].count).toBe(2);
  expect(years(library, today)).toEqual([2028, 2027, 2026]);
  expect(period(today, "Week")).toEqual(["2026-12-28", "2027-01-03"]);
  expect(report(library, "2026-12", today).entries[0].title).toBe("Sky");
  expect(report(library, "2027-02", "2027-02-28").newGenres).toEqual([]);
  expect(report(library, "2028-02", "2028-03-01").through).toBe("2028-02-29");
});
it("archives only closed months, retains recommendation IDs and honors subsequent dismissals", () => {
  const notes = recapNotes(library, today);
  expect(notes.map((n) => n.id)).toEqual(["recap-2026-12"]);
  expect(notes[0].body).toMatch(/^pick-[a-z0-9-]+,pick-[a-z0-9-]+$/);
  expect(recapNotes({ ...library, notes }, today)).toHaveLength(0);
  const pick = recapPicks({ ...library, notes }, "2026-12")[0];
  expect(
    recapPicks({ ...library, notes: [...notes, { id: pick.id, body: "hide", revision: 1 }] }, "2026-12"),
  ).toHaveLength(1);
});
it("offers only relevant notices without personal writing or names", () => {
  const items = notices(library, today);
  expect(items.map((n) => n.kind)).toEqual(["milestone", "monthly", "weekly"]);
  expect(items[1].period).toBe("2026-12");
  expect(JSON.stringify(items)).not.toMatch(/Potluck|River|Wonderful/);
  expect(
    notices({ ...library, entries: [], notes: [{ id: "week-2026-12-28", body: "pick-1", revision: 1 }] }, today),
  ).toEqual([]);
});
it("honors explicit time and company, likes, dismissals, previous experiences and saved ideas", () => {
  const list = recommendations(library, today);
  expect(list.some((p) => p.reasons.some((r) => r.includes("Blue")))).toBe(true);
  const filtered = recommendations(library, today, { minutes: 25, company: "friends" });
  expect(filtered.length).toBeGreaterThan(0);
  expect(filtered.every((p) => p.minutes <= 25 && p.company === "friends")).toBe(true);
  const next = recommendations(
    {
      ...library,
      notes: [{ id: list[0].id, body: "hide", revision: 1 }],
      entries: [
        { ...draft(today, list[1].category), title: list[1].title.toUpperCase() },
        { ...draft(today, list[2].category), title: list[2].title, status: "planned", completed: null },
      ],
    },
    today,
  );
  expect(next.some((p) => list.slice(0, 3).some((x) => x.id === p.id))).toBe(false);
  expect(recommendations(library, today, { wild: true })[0].genre).not.toBe("Jazz");
});
it("sends only a deliberate book title, bounds external results and throttles repeats", async () => {
  const request = vi.fn<(url: URL, options: RequestInit) => Promise<Response>>(async () =>
    Response.json({
      docs: [
        null,
        { title: "Sky", author_name: ["Cloud"], cover_i: 12 },
        { title: "Book", cover_i: "https://unknown.test" },
      ],
    }),
  );
  vi.stubGlobal("fetch", request);
  try {
    const result = await findBooks("Sky & sun");
    expect(result).toEqual([
      { title: "Sky", creator: "Cloud", cover_id: 12 },
      { title: "Book", creator: "", cover_id: null },
    ]);
    const [url, options] = request.mock.calls[0];
    expect(url.origin).toBe("https://openlibrary.org");
    expect([...url.searchParams.keys()]).toEqual(["title", "fields", "limit"]);
    expect(options).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
    await expect(findBooks("Sky")).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
