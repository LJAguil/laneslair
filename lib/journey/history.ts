import { categories, dateOf, finished, key, progress, type Library } from "./model";

export const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function counts(values: string[]) {
  const map = new Map<string, { label: string; count: number }>();
  for (const value of values) {
    const id = key(value);
    if (!id) continue;
    const row = map.get(id) ?? { label: value, count: 0 };
    row.count++;
    map.set(id, row);
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
export function years(lib: Library, today: string) {
  const current = Number(today.slice(0, 4));
  return [
    ...new Set([
      current,
      2027,
      current - 1,
      current + 1,
      ...lib.goals.map((g) => g.year),
      ...lib.entries.flatMap((e) =>
        [e.discovered, e.started, e.completed].filter(Boolean).map((d) => Number(d!.slice(0, 4))),
      ),
    ]),
  ].sort((a, b) => b - a);
}
export function report(lib: Library, prefix: string, today: string) {
  const all = finished(lib.entries, "", today);
  const entries = all.filter((e) => e.completed!.startsWith(prefix));
  const opened = lib.entries.filter(
    (e) =>
      !e.completed?.startsWith(prefix) &&
      [e.discovered, e.started].some((d) => d && d <= today && d.startsWith(prefix)),
  );
  const previous = new Set(all.filter((e) => dateOf(e) < prefix).map((e) => key(e.genre)));
  const genres = counts(entries.map((e) => e.genre));
  const favorites = entries.filter((e) => e.favorite);
  const best = Math.max(0, ...entries.map((e) => e.rating || 0));
  const through =
    prefix.length === 4
      ? prefix + "-12-31"
      : new Date(Date.UTC(Number(prefix.slice(0, 4)), Number(prefix.slice(5)), 0)).toISOString().slice(0, 10);
  const goals = progress(lib, Number(prefix.slice(0, 4)), through < today ? through : today);
  return {
    entries,
    opened,
    favorites,
    genres,
    goals,
    through,
    highest: entries.filter((e) => e.rating && e.rating === best),
    social: entries.filter((e) => e.category === "social" || e.extra.includes("social")),
    artists: counts(
      favorites.flatMap((e) =>
        e.category === "artist" ? [e.title] : ["song", "album"].includes(e.category) ? [e.creator] : [],
      ),
    ),
    newGenres: genres.filter((g) => !previous.has(key(g.label))),
    categories: counts(entries.map((e) => categories[e.category])),
    ratings: [5, 4, 3, 2, 1, 0].map((n) => ({
      label: n ? n + " ★" : "Unrated",
      count: entries.filter((e) => (e.rating ?? 0) === n).length,
    })),
    monthly: months.map((label, i) => ({
      label,
      count: entries.filter((e) => Number(dateOf(e).slice(5, 7)) === i + 1).length,
    })),
    marks: goals
      .flatMap((g) => g.reached.filter((m) => m.day.startsWith(prefix)).map((m) => ({ ...m, title: g.title })))
      .sort((a, b) => b.day.localeCompare(a.day)),
    days: new Set(entries.map(dateOf)).size,
  };
}
