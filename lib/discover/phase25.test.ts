import { describe, expect, it } from "vitest";
import { decodeDailySnapshot, emptyDailySnapshot, reserveDaily } from "./daily/snapshot";
import { parseDailyFeed } from "./daily/parsers";
import { decodeFront, publishPaper } from "./daily/paper";
import { extraFeeds, isExtra } from "./daily/policy";
import { personalOrder, toggleReading, type Reading } from "./reactions";
import { editions } from "./editions";

const now = Date.parse("2026-12-20T11:17:00Z");
describe("expanded morning subscriptions", () => {
  it("upgrades the three original sources once without losing their cooldowns", () => {
    const old = reserveDaily(emptyDailySnapshot(now),now).snapshot;
    const json = JSON.stringify({...old, version:1, sources:old.sources.slice(0,3)});
    const upgraded = decodeDailySnapshot(json,now);
    expect(upgraded.sources.slice(0,3)).toEqual(old.sources.slice(0,3));
    expect(reserveDaily(upgraded,now).ids).toEqual(Object.keys(extraFeeds));
    expect(()=>decodeDailySnapshot(JSON.stringify({...old,sources:old.sources.slice(0,3)}),now)).toThrow();
  });
  it("accepts each publisher, drops cross-domain links and never stores article bodies", () => {
    const snapshot = emptyDailySnapshot(now);
    for (const source of snapshot.sources) {
      if (!isExtra(source.id)) continue;
      const {host} = extraFeeds[source.id];
      const item = (domain:string,n:number) => `<item><title>Headline ${n}</title><link>https://${domain}/${source.id}/${n}?utm_source=sample</link><pubDate>Sun, 20 Dec 2026 10:00:00 GMT</pubDate><description>Private sample body</description></item>`;
      const feed = `<rss><channel>${item(host,1)}${item(host,2)}${item("invalid.example",3)}</channel></rss>`;
      source.items = parseDailyFeed(source.id,feed,now);
      expect(source.items).toHaveLength(2);
      expect(JSON.stringify(source.items)).not.toMatch(/Private sample|utm_source|invalid.example/);
      source.checkedAt = source.fetchedAt = snapshot.updatedAt;
      source.attempts = [snapshot.updatedAt];
    }
    const paper = publishPaper(decodeDailySnapshot(JSON.stringify(snapshot),now),null)!;
    const {latest} = decodeFront(JSON.stringify(paper),"2026-12-20");
    expect(new Set(latest.stories.slice(0,7).map(s => s.section)).size).toBe(7);
    expect(latest.stories).toHaveLength(9);
    expect(latest.stories.at(-1)?.source).toBe("Vesper");
  });
});
describe("private reading controls", () => {
  const row: Reading = { issue_date:"2026-12-19", story_id:"firefox", saved:false, reaction:null, section:"Security", title:"A security story" };
  it("toggles independent bookmarks and reactions and supports undo",()=> {
    const saved = toggleReading(row,"save");
    expect(toggleReading(toggleReading(saved,"dismissed"),"dismissed")).toEqual(saved);
    expect(toggleReading(toggleReading(saved,"known"),"save")).toEqual({...row,reaction:"known"});
  });
  it("ranks related sections without changing the archived paper",()=> {
    const original = editions[0].stories;
    const ids = original.map(s=>s.id);
    expect(personalOrder(original,[{...row,section:"Cybersecurity",reaction:"more"}])[0].id).toBe("firefox");
    expect(personalOrder(original,[{...row,reaction:"less"}]).at(-1)?.id).toBe("firefox");
    expect(original.map(s=>s.id)).toEqual(ids);
  });
});
