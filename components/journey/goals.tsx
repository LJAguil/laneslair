"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { categories, finished, key, type Goal, type Progress } from "@/lib/journey/model";
import { useJourney } from "./provider";
import { categoryOptions } from "./editor";

export function GoalLine({ g }: { g: Progress }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <span className="font-medium">{g.title}</span>
        <span className="text-xs text-muted tabular-nums">
          {g.count} / {g.target} · {g.percent}%
        </span>
      </div>
      <ProgressBar label={g.title} value={g.percent} />
      <p className="text-xs text-muted">
        {g.archived ? "Archived" : g.next ? "Next milestone · " + g.next : "✦ Made it!"}
        {g.tag ? " · #" + g.tag : ""}
      </p>
    </div>
  );
}
export function Goals({ rows, year }: { rows: Progress[]; year: number }) {
  const { lib, today, save, busy, error, clear } = useJourney();
  const [edit, set] = useState<Goal>();
  const [archived, show] = useState(false);
  const active = rows.filter((g) => g.archived === archived);
  const current = year === Number(today.slice(0, 4));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          onClick={() => {
            clear();
            set({
              id: crypto.randomUUID(),
              year,
              revision: 0,
              title: "",
              target: 12,
              category: "any",
              tag: "",
              archived: false,
            });
          }}
        >
          New {year} goal
        </Button>
        <label className="min-h-11 py-3 text-sm">
          <input checked={archived} type="checkbox" onChange={(ev) => show(ev.target.checked)} /> Show archive
        </label>
      </div>
      <p className="text-sm text-muted">
        Only first experiences count. For a game or hobby, finishing your first try is enough. Pace is a guide you
        can ignore.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {!active.length && (
          <p>
            No {archived ? "archived" : "active"} goals for {year}.
          </p>
        )}
        {active.map((g) => (
          <Card key={g.id} className="flex min-w-0 flex-col justify-between gap-3 text-sm">
            <GoalLine g={g} />
            <p className="text-xs text-muted">
              {g.category === "any" ? "All categories" : categories[g.category]}
              {current && !archived && (
                <>
                  {" "}
                  · {g.month} this month{g.target >= 12 && " (~" + (g.target / 12).toFixed(1) + "/mo)"}
                  {g.target >= 52 && " · " + g.week + " this week (~" + (g.target / 52).toFixed(1) + "/wk)"}
                </>
              )}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => {
                  clear();
                  set(lib.goals.find((row) => row.id === g.id));
                }}
              >
                Edit
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  void save({
                    table: "goals",
                    row: { ...lib.goals.find((row) => row.id === g.id)!, archived: !archived },
                  })
                }
              >
                {archived ? "Restore" : "Archive"}
              </Button>
            </div>
          </Card>
        ))}
      </div>
      <Quarter year={year} />
      {edit && (
        <Dialog
          open
          title={edit.revision ? "Edit goal" : "New annual goal"}
          onClose={() => set(undefined)}
          dismissible={!busy}
        >
          <form
            className="space-y-4 text-sm [&_label]:block"
            onSubmit={async (ev) => {
              ev.preventDefault();
              if (await save({ table: "goals", row: { ...edit, title: edit.title.trim(), tag: key(edit.tag) } }))
                set(undefined);
            }}
          >
            <label>
              Name
              <Input
                required
                maxLength={150}
                value={edit.title}
                onChange={(ev) => set({ ...edit, title: ev.target.value })}
              />
            </label>
            <label>
              Year
              <Input
                required
                type="number"
                min="1000"
                max="9999"
                disabled={!!edit.revision}
                value={edit.year || ""}
                onChange={(ev) => set({ ...edit, year: Number(ev.target.value) })}
              />
            </label>
            <label>
              Annual target
              <Input
                required
                type="number"
                min="1"
                max="100000"
                value={edit.target || ""}
                onChange={(ev) => set({ ...edit, target: Number(ev.target.value) })}
              />
            </label>
            <label>
              Count entries in
              <Select
                value={edit.category}
                onChange={(ev) => set({ ...edit, category: ev.target.value as Goal["category"] })}
              >
                <option value="any">Any category</option>
                {categoryOptions}
              </Select>
            </label>
            <label>
              Require a tag (optional)
              <Input
                maxLength={60}
                pattern="[^,]*"
                placeholder="e.g. hiking"
                value={edit.tag}
                onChange={(ev) => set({ ...edit, tag: ev.target.value })}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <Button type="submit" variant="primary" disabled={busy || !edit.title.trim()}>
              Save goal
            </Button>
          </form>
        </Dialog>
      )}
    </>
  );
}
function Quarter({ year }: { year: number }) {
  const { lib, today, busy, save } = useJourney();
  const [q, select] = useState(Math.ceil(Number(today.slice(5, 7)) / 3));
  const id = "review-" + year + "-" + q;
  const note = lib.notes.find((n) => n.id === id);
  const count = finished(lib.entries, String(year), today).filter(
    (e) => Math.ceil(Number(e.completed!.slice(5, 7)) / 3) === q,
  ).length;
  return (
    <details className="rounded-xl border border-line p-4 text-sm">
      <summary className="cursor-pointer">Quarterly reflection · optional</summary>
      <form
        key={id}
        className="mt-4 space-y-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          const body = String(new FormData(ev.currentTarget).get("note")).trim();
          void save({ table: "notes", row: { id, body, revision: note?.revision ?? 0 } });
        }}
      >
        <Select aria-label="Quarter" value={q} onChange={(ev) => select(Number(ev.target.value))}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              Q{n} · {year}
            </option>
          ))}
        </Select>
        <label>
          {count} discoveries. Which would you repeat? What are you curious about now?
          <Textarea name="note" maxLength={2000} defaultValue={note?.body} />
        </label>
        <Button type="submit" disabled={busy}>
          Save reflection
        </Button>
      </form>
    </details>
  );
}
