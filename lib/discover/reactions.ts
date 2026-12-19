import type { Brief } from "./editions";

export type Reaction = "more" | "less" | "known" | "dismissed";
export interface Reading {
  issue_date: string;
  story_id: string;
  title: string;
  section: string;
  reaction: Reaction | null;
  saved: boolean;
}
export const readingKey = (row: Pick<Reading,"issue_date"|"story_id">) => row.issue_date + "/" + row.story_id;

function topic(section: string) {
  const aliases: Record<string,string> = {
    Security: "Cybersecurity", Games: "Gaming", "Game night": "Gaming", "World & policy": "World",
    "After dark": "Space", "Vesper’s wildcard": "Wildcard", "Vesper's wildcard": "Wildcard",
  };
  return Object.hasOwn(aliases, section) ? aliases[section] : section;
}

export function toggleReading(row: Reading, action: Reaction | "save"): Reading {
  return action === "save" ? { ...row, saved: !row.saved } :
    { ...row, reaction: row.reaction === action ? null : action };
}

// Votes change only the reader's optional ordering, never the shared newspaper or historical links.
export function personalOrder(stories: readonly Brief[], rows: Reading[]) {
  const scores = new Map<string,number>();
  for (const row of rows) {
    const key = topic(row.section);
    const vote = row.reaction === "more" ? 1 : row.reaction === "less" ? -1 : 0;
    scores.set(key, (scores.get(key) ?? 0) + vote);
  }
  const score = (s: Brief) => scores.get(topic(s.section)) ?? 0;
  return [...stories].sort((a,b) => score(b) - score(a));
}
