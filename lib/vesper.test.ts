import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DiscoverPreview, PickAtTime } from "@/components/today/discover-preview";
import { StarSketch } from "@/components/today/star-sketch";
import { greetingAt } from "@/components/today/vesper";
import { parsePreferences } from "./daily-preferences";
import { catalogCheckedAt, curatedCatalog } from "./discover/curated";
import { discoverSources } from "./discover/sources";
import { selectTodayPick } from "./discover/today-pick";

const now = Date.parse(catalogCheckedAt);
const events = curatedCatalog.filter(item => item.kind === "event");
const stories = curatedCatalog.filter(item => item.kind === "news");
const nextDay = now + 24 * 60 * 60 * 1000;

it("changes greetings using local time, including both sides of midnight", () => {
  expect([0, 4, 5, 11, 12, 16, 17, 21, 22, 23].map(hour => greetingAt(hour).name)).toEqual([
    "night", "night", "morning", "morning", "afternoon", "afternoon", "evening", "evening", "night", "night",
  ]);
});

it("restores Vesper tomorrow but retains motion and tone choices", () => {
  const stored = { day: "2026-12-17", vesperHiddenToday: true, vesperStill: true, vesperPlain: true };
  expect(parsePreferences(stored, stored.day)).toMatchObject(stored);
  expect(parsePreferences({...stored,vesperAnimate:true},stored.day).vesperAnimate).toBe(false);
  expect(parsePreferences({vesperAnimate:true},stored.day).vesperAnimate).toBe(true);
  expect(parsePreferences({},stored.day).vesperAnimate).toBe(false);
  expect(parsePreferences(stored, "2026-12-18")).toMatchObject({
    vesperHiddenToday: false, vesperStill: true, vesperPlain: true,
  });
  expect(parsePreferences({ ...stored, vesperStill: "true", vesperPlain: 1 }, stored.day))
    .toMatchObject({ vesperStill: false, vesperPlain: false });
});

it("prefers the earliest public nearby event regardless of catalog order", () => {
  const pick = selectTodayPick([...stories, ...events.slice(0, 3).reverse()], discoverSources, now);
  expect(pick?.item.id).toBe(events[0].id);
  expect(selectTodayPick([{ ...events[0], status: "canceled" }, { ...events[1], admission: "unknown" }], discoverSources, now)).toBeNull();
});

it("selects a dated story and removes its source link on expiration in an open tab", () => {
  const pick = selectTodayPick(stories, discoverSources, now);
  if (!pick || pick.item.kind !== "news") throw new Error("Expected a fresh news pick");
  expect(pick.item.publishedOn).toBe("2026-11-12");
  const render = (time: number) => renderToStaticMarkup(createElement(PickAtTime, { pick, now: time }));
  const html = render(now);
  expect(html).toContain(pick.item.title);
  expect(html).toContain(pick.item.evidence.url);
  expect(html).toContain(pick.source.name);
  expect(render(nextDay)).toContain("Evergreen");
  expect(render(nextDay)).not.toContain("href=");
  expect(selectTodayPick(stories, discoverSources, nextDay)).toBeNull();
  expect(selectTodayPick([{ ...pick.item, access: "paywall" }], discoverSources, now)).toBeNull();
});

it("does not revive outdated, future or unverified records and distinguishes unavailable updates", () => {
  expect(selectTodayPick(curatedCatalog, discoverSources, Date.parse("2026-12-17T12:00Z"))).toBeNull();
  expect(selectTodayPick(stories, discoverSources, now - 86400000)).toBeNull();
  expect(selectTodayPick(events, [], now)).toBeNull();
  expect(selectTodayPick([], discoverSources, now)).toBeNull();
  const empty = renderToStaticMarkup(createElement(DiscoverPreview, { pick: null }));
  expect(empty).toContain("No fresh picks");
  expect(empty).toContain("Evergreen");
  const failed = renderToStaticMarkup(createElement(DiscoverPreview, { pick: null, unavailable: true }));
  expect(failed).toContain("updates unavailable");
  expect(failed).toContain("Turn eight stars into a melody");
  expect(failed).not.toContain("No fresh picks");
});

it("offers eight individually labeled notes with manual playback", () => {
  const html = renderToStaticMarkup(createElement(StarSketch));
  expect(html.match(/type="range"/g)).toHaveLength(8);
  expect(html.match(/aria-valuetext="/g)).toHaveLength(8);
  expect(html).toContain("Play");
  expect(html).not.toContain("Stop");
});
