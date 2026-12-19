import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EditionPage } from "@/components/discover/edition-reader";
import { editionDay, editionHighlight, editions, publishedEditions } from "./editions";
import { safeLink } from "./presentation";
import { entertainmentDraft } from "./entertainment";
import { catalogEntries } from "./presentation";
import { november26CheckedAt, november26News } from "./refresh-2026-11-26";
import { discoverSources } from "./sources";

const morning = Date.parse("2026-12-19T13:00:00Z");
const later = Date.parse("2027-01-07T09:00:00Z");
const render = (issue?: string, now = morning, archive = false) =>
  renderToStaticMarkup(createElement(EditionPage, { archive, issue, now, onAdd: () => {} }));

describe("manual Discover editions", () => {
  it("publishes on the Central calendar and never fills a missing issue with an old date", () => {
    const start = Date.parse("2026-12-19T06:00Z");
    expect(editionDay(start-1)).toBe("2026-12-18");
    expect(editionDay(Date.parse("2027-07-02T05:00Z"))).toBe("2027-07-02");
    expect(publishedEditions(start-1).some(e=>e.date==="2026-12-19")).toBe(false);
    expect(render("2026-12-19",start-1)).toContain("isn’t available");
    expect(render("invalid")).toContain("isn’t available");
    expect(render(undefined,later)).toContain("Archived issue");
    expect(editionHighlight(later)).toBeNull();
  });
  it("keeps original order, a dated permalink, and separate live availability notices", () => {
    const issue=editions.find(e=>e.date==="2026-12-19")!;
    const original=render(issue.date), archived=render(issue.date,later);
    expect(original).toContain("Add to Entertainment");
    expect(original).not.toContain("start time has passed");
    expect(archived).toContain("start time has passed");
    for (const page of [original,archived]) {
      expect([...page.matchAll(/<article id="([^"]+)"/g)].map(m=>m[1])).toEqual(issue.stories.map(s=>s.id));
      for(const story of issue.stories) expect(page).toContain(story.url);
      expect(page).toContain("End of the issue");
      expect(page).toContain("/discover?view=browse");
    }
    const list=render(undefined,morning,true);
    expect(list).toContain("/discover?issue=2026-12-19");
    expect(list).toContain("/discover?issue=2026-11-26");
    expect(editionHighlight(morning)?.title).toBe(issue.stories[0].title);
    expect(editionHighlight(Date.parse(issue.stories[0].startsAt!))?.title).toBe(issue.stories[1].title);
  });
  it("requires unique dates and stories, safe sources and valid entertainment drafts", () => {
    const dates=editions.map(e=>e.date);
    expect(dates).toEqual([...new Set(dates)].sort().reverse());
    for(const paper of editions) {
      expect(new Set(paper.stories.map(s=>s.id)).size).toBe(paper.stories.length);
      expect(new Set(paper.stories.map(s=>safeLink(s.url))).size).toBe(paper.stories.length);
      for(const story of paper.stories) {
        expect(safeLink(story.url)).toBeTruthy();
        if(story.entertainment) expect(entertainmentDraft(story.entertainment,story.url).title).toBe(story.entertainment.title);
      }
    }
  });
  it("uses eligible sources from the archived November check, without depending on live availability", () => {
    const eligible=catalogEntries(november26News,discoverSources,Date.parse(november26CheckedAt))
      .filter(e=>e.assessment.placement==="main").map(e=>e.item.evidence.url);
    for(const s of editions.find(e=>e.date==="2026-11-26")!.stories)expect(eligible).toContain(s.url);
  });
});
