import { addDays } from "@/lib/dates";
import { dateOf, finished, key, type Library, type Note } from "./model";
import { catalog, recommendations } from "./picks";

// Preserve the editorial selection for a finished month. Recompute personal facts
// from the journal so that no old copy of a deleted review survives.
function selection(lib: Library, month: string) {
  const next = addDays(
    new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10),
    1,
  );
  const history = lib.entries.filter((e) => dateOf(e) < next);
  return recommendations({ ...lib, entries: history }, next).slice(0, 2);
}
export function recapNotes(lib: Library, today: string): Note[] {
  const months = new Set(finished(lib.entries, "", today).map((e) => dateOf(e).slice(0, 7)));
  const existing = new Set(lib.notes.map((n) => n.id));
  const notes: Note[] = [];
  for (const month of months) {
    const id = "recap-" + month;
    if (month >= today.slice(0, 7) || existing.has(id)) continue;
    notes.push({
      id,
      revision: 1,
      body: selection(lib, month)
        .map((p) => p.id)
        .join(","),
    });
  }
  return notes;
}
export function recapPicks(lib: Library, month: string) {
  const saved = lib.notes.find((n) => n.id === "recap-" + month);
  const picks = saved
    ? saved.body.split(",").flatMap((id) => catalog.filter((p) => p.id === id))
    : selection(lib, month);
  return picks.filter(
    (p) =>
      !lib.notes.some((n) => n.id === p.id && n.body === "hide") &&
      !lib.entries.some((e) => key(e.title) === key(p.title)),
  );
}
