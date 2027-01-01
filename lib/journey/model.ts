import { weekStart } from "@/lib/habits";
import { addDays } from "@/lib/dates";

export const categories = {
  movie: "Movies",
  book: "Books",
  song: "Songs",
  tv: "TV seasons",
  anime: "Anime seasons",
  album: "Albums",
  artist: "Artists",
  game: "Video games",
  recipe: "Recipes",
  place: "Places",
  documentary: "Documentaries",
  hobby: "Hobbies",
  event: "Live events",
  social: "Social experiences",
  other: "Other",
};
export const statuses = {
  completed: "Completed",
  planned: "Want to experience",
  active: "In progress",
  paused: "Paused",
  dropped: "Dropped",
};
export type Category = keyof typeof categories;
export type Status = keyof typeof statuses;
export type RecordBase = { id: string; revision: number };
export interface Entry extends RecordBase {
  title: string;
  category: Category;
  creator: string;
  edition: string;
  season: number | null;
  status: Status;
  discovered: string;
  started: string | null;
  completed: string | null;
  favorite: boolean;
  rating: number | null;
  first_time: boolean;
  thoughts: string;
  genre: string;
  tags: string[];
  extra: Category[];
  cover_id: number | null;
}
export interface Goal extends RecordBase {
  year: number;
  title: string;
  target: number;
  category: Category | "any";
  tag: string;
  archived: boolean;
}
export interface Note extends RecordBase {
  body: string;
}
export type Library = { entries: Entry[]; goals: Goal[]; notes: Note[] };

const targets: [Category, string, number][] = [
  ["movie", "Watch new movies", 50],
  ["book", "Read books", 12],
  ["song", "Listen to new songs", 365],
  ["tv", "Watch TV seasons", 12],
  ["anime", "Watch anime seasons", 12],
  ["album", "Listen to albums", 24],
  ["artist", "Discover new artists", 52],
  ["game", "Try new video games", 12],
  ["recipe", "Try new recipes", 24],
  ["place", "Visit new places", 12],
  ["documentary", "Watch documentaries", 6],
  ["hobby", "Try new hobbies", 4],
  ["event", "Attend live events", 6],
  ["social", "Organize activities with friends", 12],
];
export const goals2027: Goal[] = targets.map(([category, title, target]) => ({
  id: "2027-" + category,
  year: 2027,
  category,
  title,
  target,
  tag: "",
  archived: false,
  revision: 1,
}));
export function draft(today: string, category: Category = "movie"): Entry {
  return {
    id: crypto.randomUUID(),
    revision: 0,
    title: "",
    category,
    creator: "",
    edition: "",
    season: null,
    status: "completed",
    discovered: today,
    started: null,
    completed: today,
    first_time: true,
    favorite: false,
    rating: null,
    thoughts: "",
    genre: "",
    tags: [],
    extra: [],
    cover_id: null,
  };
}
export const key = (s: string) => s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
export const identity = (e: Entry) => JSON.stringify([e.category, key(e.title), key(e.edition), e.season]);
export const display = (e: Entry) => [e.title, e.season && "S" + e.season, e.edition].filter(Boolean).join(" · ");
export const dateOf = (e: Entry) => e.completed || e.started || e.discovered;
export const isSeries = (category: string) => category === "tv" || category === "anime";
export function normalizeEntry(input: Entry, today: string): Entry {
  const e = {
    ...input,
    title: input.title.trim(),
    creator: input.creator.trim(),
    genre: input.genre.trim(),
    edition: input.edition.trim(),
    tags: [...new Set(input.tags.map(key).filter(Boolean))],
    extra: [...new Set(input.extra)].filter((c) => c !== input.category),
  };
  if (!e.title || e.title.length > 200) throw Error("Give this a title of up to 200 characters.");
  if (e.tags.length > 20 || e.tags.some((t) => t.length > 60))
    throw Error("Use up to 20 tags of 60 characters each.");
  if (!isSeries(e.category)) e.season = null;
  if (e.category !== "book") e.cover_id = null;
  if (e.status !== "completed") e.completed = null;
  if (e.status === "completed" && !e.completed) throw Error("Choose a completion date.");
  if (e.completed && isSeries(e.category) && !e.season) throw Error("Choose the season you finished.");
  if (e.extra.includes("artist") && !e.creator)
    throw Error("Add the name of the artist you discovered in Creator.");
  if (e.extra.some(isSeries) && !e.season) throw Error("Log a TV or anime season as the main category.");
  const dates = [e.discovered, e.started, e.completed].filter((d): d is string => d !== null);
  if (
    dates.some(
      (d, i) =>
        !/^\d{4}-\d\d-\d\d$/.test(d) ||
        d < "1000-01-01" ||
        d > today ||
        !Number.isFinite(Date.parse(d)) ||
        new Date(d).toISOString().slice(0, 10) !== d ||
        (i > 0 && d < dates[i - 1]),
    )
  )
    throw Error("Check discovery, start and completion dates. Use calendar order through today.");
  return e;
}
export function finished(entries: Entry[], prefix = "", through = "9999-12-31") {
  return entries
    .filter(
      (e) => e.status === "completed" && e.completed && e.completed.startsWith(prefix) && e.completed <= through,
    )
    .sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || a.title.localeCompare(b.title));
}
export function milestones(target: number) {
  return [...new Set([1, ...[0.25, 0.5, 0.75, 1].map((n) => Math.ceil(target * n))])];
}
// Deduplicate per goal across the whole timeline before selecting the completion year.
// A tagged song and a separate artist profile both credit the artist only once.
export function progress(lib: Library, year: number, through: string) {
  const history = finished(lib.entries, "", through)
    .reverse()
    .filter((e) => e.first_time);
  const week = weekStart(through);
  return lib.goals
    .filter((g) => g.year === year)
    .map((goal) => {
      const seen = new Set<string>();
      const dates: string[] = [];
      for (const e of history) {
        const c = goal.category;
        if (c !== "any" && c !== e.category && !e.extra.includes(c)) continue;
        if (goal.tag && !e.tags.includes(key(goal.tag))) continue;
        const token =
          c === "artist"
            ? key(e.category === "artist" ? e.title : e.creator)
            : JSON.stringify([
                c === "any" ? e.category : c,
                key(e.title),
                key(e.edition),
                isSeries(c) || c === "any" ? e.season : null,
              ]);
        if (!token || seen.has(token)) continue;
        seen.add(token);
        if (e.completed!.startsWith(String(year))) dates.push(e.completed!);
      }
      const count = dates.length;
      const marks = milestones(goal.target);
      return {
        ...goal,
        count,
        percent: Math.min(100, Math.floor((1000 * count) / goal.target) / 10),
        next: marks.find((n) => n > count),
        today: dates.filter((d) => d === through).length,
        reached: marks.filter((n) => n <= count).map((n) => ({ n, day: dates[n - 1] })),
        month: dates.filter((d) => d.startsWith(through.slice(0, 7))).length,
        week: dates.filter((d) => d >= week).length,
      };
    });
}
export type Progress = ReturnType<typeof progress>[number];
export function overall(rows: Progress[]) {
  const active = rows.filter((g) => !g.archived);
  if (!active.length) return null;
  return Math.floor((100 * active.reduce((sum, g) => sum + Math.min(1, g.count / g.target), 0)) / active.length);
}
export function period(day: string, range: "Day" | "Week" | "Month" | "Year") {
  if (range === "Week") return [weekStart(day), addDays(weekStart(day), 6)];
  const prefix = day.slice(0, range === "Day" ? 10 : range === "Month" ? 7 : 4);
  return [prefix, prefix + "~"];
}
