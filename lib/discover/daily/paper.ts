import { editionDay, editions, type Brief, type Edition } from "../editions";
import { dailyArticleUrl, dailySourceIds, dailySources, isExtra, extraFeeds } from "./policy";
import { instant, plain } from "./parsers";
import type { DailySnapshot } from "./snapshot";

export const FRONT_BYTES = 900_000;
export const PAPER_BYTES = 48_000;
const day = 86_400_000;
const dateLabel = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});

// Original prompts rotate independently of the news. The exact text is saved with each issue.
const wildcards = [
  ["Score a loading screen", "Pick a game you know by heart. Hum four notes for its loading screen. Now change the last note so the player knows something has gone terribly wrong."],
  ["The one-room movie", "Choose a movie you love. If the whole thing had to happen in one room, which room would you keep? Give the opening shot ten seconds."],
  ["An album hiding in plain sight", "Take a square photo of something ordinary. Crop it until it looks like an album cover. The first phrase you overhear gets to be the title."],
  ["The two-button challenge", "Invent a game with only two buttons. Now give both to different players. How long before they have to speak to each other?"],
  ["A tiny museum", "Choose three objects from your desk for a museum exhibit about this year. Give the least impressive one the most dramatic caption."],
  ["Find the bass line", "Put on a familiar song. Follow only the lowest part through the first chorus. Try humming it through the second. You may have just found a different song."],
  ["The five-minute detour", "On a familiar walk, look for one detail you could use to tell a friend where to turn without naming a street."],
  ["A very small sequel", "Pick the least important character in the last movie you watched. What is the first thing they do the morning after the credits?"],
  ["A sound postcard", "Listen for thirty seconds. Pick three sounds that would tell someone where you are. Which one would disappear if you came back at midnight?"],
  ["Make the villain playable", "Take the last game you played. Give the first enemy a win condition that has nothing to do with defeating the player."],
  ["One line, three genres", "Play the same four notes three times. Make them sound like a lullaby, a chase and a victory screen. You can change the rhythm, but the notes stay put."],
  ["The pocket invention", "Find something you carry most days. Sketch one small part you could print to make it easier to use. Give yourself a limit of three lines."],
  ["Co-op casting call", "Think of a single-player game you would play again with a friend. Give player two one job that changes the way you both play."],
  ["Borrow a color", "Find the strangest color in the room and name it like a paint company would. Bonus points if someone else can find it from the name alone."],
];

export type IssueSummary = { date: string; title: string; count: number; label: string };
export type Front = {
  latest: Edition;
  archive: IssueSummary[];
  recent: { date: string; keys: string[] }[];
};

export function isIssueDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

// Only same-day successes can contribute. Never treat retained data from a failed check as new.
export function publishPaper(snapshot: DailySnapshot, previous: Front | null): Front | null {
  const now = Date.parse(snapshot.updatedAt);
  const date = editionDay(now);
  if (editions.some(e => e.date === date) || previous && previous.latest.date >= date) return null;
  const recent = (previous?.recent ?? []).filter(r => Date.parse(date) - Date.parse(r.date) < 7 * day);
  const seen = new Set(recent.flatMap(r => r.keys));
  const keys: string[] = [];
  const news: { time: number; rank: number; story: Brief }[] = [];
  let event: Brief | undefined;
  let checked = 0;
  for (const source of snapshot.sources) {
    if (source.error || !source.checkedAt || editionDay(Date.parse(source.checkedAt)) !== date) continue;
    checked++;
    const name = dailySources[source.id].name;
    let count = 0;
    for (const item of source.items) {
      const key = item.kind === "event" ? item.id : item.url;
      if (seen.has(key)) continue;
      if (item.kind === "news") {
        const time = Date.parse(item.publishedAt);
        if (time > now || now - time >= 2 * day || count >= 2) continue;
        const format = item.format === "opinion" ? "Opinion" : item.format === "institutional-update" ? "News release" : "Headline";
        news.push({ time, rank: count, story: {
          id: source.id + "-" + (++count), section: isExtra(source.id) ? extraFeeds[source.id].section : source.id === "nasa-daily" ? "Space" : item.topics.includes("national") ? "National" : "Louisiana",
          title: item.title, url: item.url, source: name,
          body: [format, item.author, dateLabel.format(time) + " CT"].filter(Boolean).join(" · "),
        } });
      } else {
        const time = Date.parse(item.startsAt);
        if (event || item.status !== "scheduled" || time <= now || time - now > 3 * day) continue;
        event = { id: "ruston-athletics", title: item.title, section: "In Ruston", startsAt: item.startsAt,
          source: name, url: item.url, body: dateLabel.format(time) + " CT · Ruston High School. Check the calendar for changes and admission before heading out." };
      }
      seen.add(key);
      if (item.kind === "event") keys.push(key);
    }
  }
  if (!checked) return null;
  // Fill distinct beats before using a second headline from any one publisher.
  const stories = news.sort((a,b) => a.rank - b.rank || b.time - a.time).slice(0, 8).map(n => n.story);
  keys.push(...stories.map(story => story.url));
  if (event) stories.push(event);
  const [title, body] = wildcards[Math.floor(Date.parse(date) / day) % wildcards.length];
  const wildcard = { id: "wildcard", section: "Vesper’s wildcard", title, body, url: "", source: "Vesper" };
  const lead = stories.shift() ?? wildcard;
  const latest: Edition = {
    date, label: lead === wildcard ? "Quiet edition" : "Morning edition",
    intro: (lead === wildcard ? "A quiet morning. I’ve got a small experiment for you." :
      "Here’s what caught my eye this morning. I saved a little detour for the end.") +
      (checked < snapshot.sources.length ? " Some sources were unavailable." : ""),
    stories: lead === wildcard ? [wildcard] : [lead, ...stories, wildcard],
  };
  return { latest, recent: [{ date, keys }, ...recent],
    archive: [{ date, title: lead.title, label: latest.label, count: latest.stories.length }, ...(previous?.archive ?? [])] };
}

// Public branch content is untrusted. Only project known printable fields and fixed publisher links.
export function decodePaper(value: unknown, today: string): Edition {
  const paper = value as Edition;
  if (!isIssueDate(paper?.date) || paper.date > today || !plain(paper.label, 60) || !plain(paper.intro, 400) ||
      !Array.isArray(paper.stories) || !paper.stories.length || paper.stories.length > 10) throw Error("invalid-paper");
  const stories = paper.stories.map((s: Brief, i: number) => {
    if (!plain(s?.title, 300) || !plain(s.body, 600) || !plain(s.section, 60) || typeof s.url !== "string") throw Error("invalid-story");
    const last = i === paper.stories.length - 1;
    const id = dailySourceIds.find(key => dailySources[key].name === s.source && dailyArticleUrl(key, s.url) === s.url);
    if (last ? s.source !== "Vesper" || s.url !== "" : !id) throw Error("invalid-source");
    if (id === "ruston-athletics" ? !instant(s.startsAt) : s.startsAt !== undefined) throw Error("invalid-start");
    return { id: last ? "wildcard" : "brief-" + i, title: s.title, section: s.section, body: s.body,
      source: s.source, url: s.url, startsAt: s.startsAt };
  });
  return { date: paper.date, label: paper.label, intro: paper.intro, stories: [stories[0], ...stories.slice(1)] };
}

export function decodeFront(text: string, today: string): Front {
  const data = JSON.parse(text) as Front;
  const latest = decodePaper(data.latest, today);
  if (!Array.isArray(data.archive) || data.archive[0]?.date !== latest.date || !Array.isArray(data.recent) ||
      data.recent.length > 7) throw Error("invalid-index");
  const archive = data.archive.map(({date, title, label, count}, i) => {
    if (!isIssueDate(date) || (i && date >= data.archive[i-1].date) || !plain(title, 300) || !plain(label, 60) ||
        !Number.isInteger(count) || count < 1 || count > 10) throw Error("invalid-entry");
    return { date, title, label, count };
  });
  const recent = data.recent.map(({date, keys}) => {
    if (!isIssueDate(date) || date > latest.date || !Array.isArray(keys) || keys.length > 9 ||
        keys.some(key => !plain(key, 300))) throw Error("invalid-recent");
    return { date, keys };
  });
  return { latest, archive, recent };
}
