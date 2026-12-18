import { catalogEntries } from "./presentation";
import type { DiscoverItem, DiscoverSource, EventItem, NewsItem } from "./types";

export type TodayPick = { item: NewsItem | EventItem; source: DiscoverSource };

/** Apply Discover's duplicate, withdrawal and freshness policy before choosing one public item. */
export function selectTodayPick(items: readonly DiscoverItem[], sources: readonly DiscoverSource[], now: number): TodayPick | null {
  let event: EventItem | undefined;
  let story: NewsItem | undefined;
  let earliest = Infinity;
  let newest = -Infinity;
  for (const { item, assessment } of catalogEntries(items, sources, now)) {
    if (assessment.placement !== "main") continue;
    if (item.kind === "event" && item.travel === "nearby" && item.admission === "public") {
      const start = Date.parse(item.window.kind === "dates" ? item.window.startDate : item.window.startsAt);
      if (start < earliest) {
        event = item;
        earliest = start;
      }
    }
    if (item.kind === "news" && item.access !== "paywall") {
      const date = Date.parse(item.publishedAt ?? item.publishedOn ?? "");
      if (date <= now && date > newest) {
        story = item;
        newest = date;
      }
    }
  }
  const item = event ?? story;
  const source = sources.find(s => s.id === item?.evidence.sourceId);
  return item && source ? { item, source } : null;
}
