import "server-only";
import { cacheLife } from "next/cache";
import { DAILY_DATA_URL, DAILY_SNAPSHOT_BYTES } from "./policy";
import { boundedBody } from "./transport";
import { editionDay, editions } from "../editions";
import { decodeFront, decodePaper, FRONT_BYTES, isIssueDate, PAPER_BYTES } from "./paper";

/** Public data cache only. GitHub holds the durable last-successful snapshots. */
export async function readDailyData(): Promise<string | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });
  return readPublicFile(DAILY_DATA_URL, DAILY_SNAPSHOT_BYTES);
}

async function readPublicFile(url: string, limit: number) {
  const response = await fetch(url, { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw Error("daily-data-unavailable");
  return boundedBody(response, limit);
}

async function frontPage() {
  "use cache";
  cacheLife({ stale: 120, revalidate: 300, expire: 1800 });
  const text = await readPublicFile(new URL("front.json", DAILY_DATA_URL).href, FRONT_BYTES);
  return decodeFront(text, editionDay(Date.now()));
}

async function archivedIssue(date: string) {
  "use cache";
  cacheLife("days");
  if (!isIssueDate(date)) throw Error("invalid-date");
  const text = await readPublicFile(new URL("issues/" + date + ".json", DAILY_DATA_URL).href, PAPER_BYTES);
  const paper = decodePaper(JSON.parse(text), date);
  if (paper.date !== date) throw Error("wrong-issue");
  return paper;
}

export async function readNewspaper(issue?: string, archive = false) {
  if (process.env.DISCOVER_DAILY_ENABLED === "false" ||
      (!archive && issue !== undefined && (!isIssueDate(issue) || editions.some(e => e.date === issue)))) return {};
  try {
    const { latest, archive: index } = await frontPage();
    if (archive) return { index };
    if (issue === undefined || issue === latest.date) return { daily: latest };
    if (index.some(entry => entry.date === issue)) return { daily: await archivedIssue(issue) };
    return {};
  } catch {
    const manualToday = editions.some(e => e.date === editionDay(Date.now()));
    return { offline: !manualToday || issue !== undefined };
  }
}
