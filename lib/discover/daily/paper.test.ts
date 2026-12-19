import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditionPage } from "@/components/discover/edition-reader";
import { fixtureFeed, fixtureItem } from "../feeds/nasa.fixtures";
import { emptyDailySnapshot, reserveDaily } from "./snapshot";
import { completeDaily } from "./transport";
import { decodeFront, decodePaper, publishPaper } from "./paper";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));
import { readNewspaper } from "./server";

const now = Date.parse("2026-12-20T11:17:00Z");
const day = 86400000;
const today = "2026-12-20";
const sample = (time = now) => {
  const snapshot = emptyDailySnapshot(time);
  for (const source of snapshot.sources) {
    source.attempts = [snapshot.updatedAt];
    source.checkedAt = source.fetchedAt = snapshot.updatedAt;
  }
  return snapshot;
};
async function withNews() {
  return completeDaily({ ...reserveDaily(emptyDailySnapshot(now), now), now: () => now,
    fetcher: async url => String(url).includes("nasa.gov")
      ? new Response(fixtureFeed(fixtureItem({ published: "Sun, 20 Dec 2026 10:00:00 +0000" })), { headers: { "content-type": "application/rss+xml" } })
      : new Response("", { status: 503 }) });
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("public morning issue", () => {
  it("publishes checked headlines, discloses partial checks and rotates the wildcard without repeating yesterday", async () => {
    const snapshot = await withNews();
    const first = publishPaper(snapshot, null)!;
    const saved = decodeFront(JSON.stringify(first), today);
    expect(saved.latest.intro).toContain("unavailable");
    expect(saved.latest.stories.map(s => s.source)).toEqual(["NASA", "Vesper"]);
    expect(saved.latest.stories[0].title).toContain("Invented rocket");
    expect(JSON.stringify(saved)).not.toMatch(/Invented body|etag|attempts|lastModified|article\. Must/);
    expect(publishPaper(snapshot, saved)).toBeNull();
    const next = sample(now + day);
    next.sources[0].items = snapshot.sources[0].items;
    const second = publishPaper(next, saved)!;
    expect(second.latest.label).toBe("Quiet edition");
    expect(second.latest.stories[0].title).not.toBe(saved.latest.stories[1].title);
    expect(second.archive.map(e=>e.date)).toEqual(["2026-12-21",today]);
    const page = renderToStaticMarkup(createElement(EditionPage, { archive: false, now, daily: saved.latest }));
    expect(page).toContain("Assembled automatically");
    expect(page).toContain("Invented rocket");
    const archive = renderToStaticMarkup(createElement(EditionPage, { archive: true, now, index: second.archive }));
    expect(archive).toContain("issue=2026-12-19");
    expect(archive).toContain("issue=2026-12-20");
    expect(archive).not.toContain("issue=2026-12-21");
  });
  it("preserves the hand-edited date, excludes stale results and skips complete outages", async () => {
    expect(publishPaper(sample(now-day), null)).toBeNull();
    const snapshot = await withNews();
    snapshot.sources[0].error = "request-failed";
    expect(publishPaper(snapshot, null)).toBeNull();
    snapshot.sources[0].error = null;
    snapshot.updatedAt = new Date(now+day).toISOString();
    expect(publishPaper(snapshot, null)).toBeNull();
    snapshot.sources[0].checkedAt = new Date(now+3*day).toISOString();
    snapshot.updatedAt = snapshot.sources[0].checkedAt;
    expect(publishPaper(snapshot, null)?.latest.label).toBe("Quiet edition");
  });
  it("includes one upcoming home event, skipping canceled and elapsed events", () => {
    const snapshot = sample();
    snapshot.sources[2].items = [-1, 1, 2, 3, 4].map(n => ({
      kind: "event", id: String(n), title: "Game " + n, startsAt: new Date(now+n*day).toISOString(), endsAt: null,
      url: "https://www.rustonhighathletics.com/calendar", venue: "Ruston High School", city: "Ruston", status: n === 1 ? "canceled" : "scheduled",
    }));
    const paper = publishPaper(snapshot, null)!.latest;
    expect(paper.stories.map(s=>s.source)).toEqual(["Ruston High athletics", "Vesper"]);
    expect(paper.stories[0].title).toBe("Game 2");
    expect(decodePaper(paper,today).stories[0].startsAt).toBeDefined();
  });
  it("rejects forged publishers, unsafe links, future dates and markup", async () => {
    const paper = publishPaper(await withNews(), null)!.latest;
    expect(() => decodePaper(paper,"2026-12-19")).toThrow();
    for (const change of [{url:"https://example.org/"}, {title:"<script>"}, {source:"Other"}]) {
      const bad = structuredClone(paper);
      Object.assign(bad.stories[0],change);
      expect(() => decodePaper(bad,today)).toThrow();
    }
  });
  it("loads only listed past issues and falls back cleanly if the public index is down", async () => {
    const first = publishPaper(await withNews(), null)!;
    const second = publishPaper(sample(now+day), first)!;
    vi.useFakeTimers().setSystemTime(now+day);
    vi.stubEnv("DISCOVER_DAILY_ENABLED","true");
    const fetcher = vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith("front.json") ? second : first.latest)));
    vi.stubGlobal("fetch",fetcher);
    expect((await readNewspaper("2026-12-19")).daily).toBeUndefined();
    expect(await readNewspaper("../bad")).toEqual({});
    expect(fetcher).not.toHaveBeenCalled();
    expect((await readNewspaper()).daily?.date).toBe("2026-12-21");
    expect((await readNewspaper(today)).daily?.stories[0].title).toContain("Invented rocket");
    expect(fetcher.mock.calls.at(-1)?.[0]).toMatch(/issues\/2026-12-20\.json$/);
    fetcher.mockRejectedValueOnce(Error("offline"));
    expect((await readNewspaper()).offline).toBe(true);
  });
});
