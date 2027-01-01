"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import {
  categories,
  identity,
  isSeries,
  normalizeEntry,
  statuses,
  type Category,
  type Entry,
  type Status,
} from "@/lib/journey/model";
import { findBooks, type Book } from "@/lib/journey/books";
import { useJourney } from "./provider";

export const categoryOptions = Object.entries(categories).map(([id, name]) => (
  <option key={id} value={id}>
    {name}
  </option>
));
export const statusOptions = Object.entries(statuses).map(([id, name]) => (
  <option key={id} value={id}>
    {name}
  </option>
));

function Lookup({ entry, update }: { entry: Entry; update: (v: Partial<Entry>) => void }) {
  const [matches, setMatches] = useState<Book[]>([]);
  const [status, setStatus] = useState("");
  const [cover, showCover] = useState<number>();
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-2 text-accent-strong">Optional book lookup</summary>
      <p className="mb-2 text-muted">
        Search sends this title and your IP address to Open Library. Opening a cover shares its ID and your IP.
      </p>
      <Button
        disabled={!entry.title.trim() || status === "Searching…"}
        onClick={async () => {
          setMatches([]);
          setStatus("Searching…");
          try {
            const rows = await findBooks(entry.title);
            setMatches(rows);
            setStatus(rows.length ? "Choose a result" : "No matches. You can still type it in.");
          } catch {
            setStatus("Search unavailable. Try again later or enter the details below.");
          }
        }}
      >
        Search Open Library
      </Button>
      <p role="status">{status}</p>
      {matches.map((m, i) => (
        <button
          type="button"
          key={i}
          className="block min-h-11 text-left underline"
          onClick={() => {
            update(m);
            setMatches([]);
            setStatus("Book details added.");
          }}
        >
          {m.title} · {m.creator}
        </button>
      ))}
      {entry.cover_id && (
        <Button onClick={() => showCover(entry.cover_id ?? undefined)}>Load cover from Open Library</Button>
      )}
      {cover && cover === entry.cover_id && (
        // eslint-disable-next-line @next/next/no-img-element -- Explicit opt-in, fixed host and no image proxy logs.
        <img
          referrerPolicy="no-referrer"
          className="my-2 rounded-lg"
          src={"https://covers.openlibrary.org/b/id/" + cover + "-M.jpg"}
          alt="Book cover"
          width="110"
        />
      )}
    </details>
  );
}

export function EntryEditor({ initial, close }: { initial: Entry; close: () => void }) {
  const { today, lib, save, busy, error } = useJourney();
  const [e, set] = useState(initial);
  const [validation, warn] = useState("");
  const [confirm, ask] = useState(false);
  function update(change: Partial<Entry>) {
    set((prev) => ({ ...prev, ...change }));
    warn("");
    ask(false);
  }
  function changeStatus(status: Status) {
    update({
      status,
      completed: status === "completed" ? initial.completed || today : null,
      started: status === "active" ? e.started || today : e.started,
    });
  }
  return (
    <Dialog open onClose={close} title={e.revision ? "Your discovery" : "Log a discovery"} dismissible={!busy}>
      <form
        className="space-y-3 text-sm [&_label]:block [&_label]:space-y-1 [&_label]:text-muted"
        onSubmit={async (ev) => {
          ev.preventDefault();
          try {
            const row = normalizeEntry(e, today);
            if (lib.entries.some((item) => item.id !== row.id && identity(item) === identity(row)))
              throw Error("Already in your journal. Edit it there, or add a distinct edition below.");
            if (await save({ table: "entries", row })) close();
          } catch (err) {
            warn(err instanceof Error ? err.message : "Check the details.");
          }
        }}
      >
        <label>
          Title or name
          <Input
            required
            maxLength={200}
            value={e.title}
            onChange={(ev) => update({ title: ev.target.value, cover_id: null })}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Category
            <Select
              value={e.category}
              onChange={(ev) =>
                update({ category: ev.target.value as Category, extra: [], cover_id: null, season: null })
              }
            >
              {categoryOptions}
            </Select>
          </label>
          <label>
            Status
            <Select value={e.status} onChange={(ev) => changeStatus(ev.target.value as Status)}>
              {statusOptions}
            </Select>
          </label>
        </div>
        {e.category === "book" && <Lookup entry={e} update={update} />}
        {isSeries(e.category) && (
          <label>
            Season
            <Input
              type="number"
              min="1"
              max="999"
              required={!!e.completed}
              value={e.season ?? ""}
              onChange={(ev) => update({ season: Number(ev.target.value) || null })}
            />
          </label>
        )}
        {e.status === "completed" && (
          <label>
            Completed or tried
            <Input
              type="date"
              required
              max={today}
              value={e.completed ?? ""}
              onChange={(ev) => {
                const day = ev.target.value;
                update({
                  completed: day,
                  discovered:
                    day && ((!e.revision && e.discovered === e.completed) || day < e.discovered)
                      ? day
                      : e.discovered,
                });
              }}
            />
          </label>
        )}
        <div className="flex flex-wrap items-end gap-4">
          <label>
            Rating
            <Select value={e.rating ?? ""} onChange={(ev) => update({ rating: Number(ev.target.value) || null })}>
              <option value="">Unrated</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} / 5
                </option>
              ))}
            </Select>
          </label>
          <label className="py-2">
            <input
              type="checkbox"
              checked={e.favorite}
              onChange={(ev) => update({ favorite: ev.target.checked })}
            />{" "}
            ♥ Favorite
          </label>
        </div>
        <label className="py-1">
          <input
            type="checkbox"
            checked={e.first_time}
            onChange={(ev) => update({ first_time: ev.target.checked })}
          />{" "}
          New to me · counts when completed
        </label>
        <details className="space-y-3" open={!!e.revision || !e.completed || undefined}>
          <summary className="cursor-pointer py-2 text-accent-strong">Dates, creator, tags & thoughts</summary>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Discovered
              <Input
                type="date"
                required
                max={today}
                value={e.discovered}
                onChange={(ev) => update({ discovered: ev.target.value })}
              />
            </label>
            <label>
              Started
              <Input
                type="date"
                max={today}
                value={e.started ?? ""}
                onChange={(ev) => update({ started: ev.target.value || null })}
              />
            </label>
          </div>
          <label>
            Creator or artist
            <Input maxLength={150} value={e.creator} onChange={(ev) => update({ creator: ev.target.value })} />
          </label>
          <label>
            Edition or occasion · distinguishes same titles
            <Input
              placeholder="e.g. 1984 film or artist name"
              maxLength={80}
              value={e.edition}
              onChange={(ev) => update({ edition: ev.target.value })}
            />
          </label>
          <label>
            Genre
            <Input maxLength={80} value={e.genre} onChange={(ev) => update({ genre: ev.target.value })} />
          </label>
          <label>
            Tags, separated by commas
            <Input value={e.tags.join(",")} onChange={(ev) => update({ tags: ev.target.value.split(",") })} />
          </label>
          <label>
            What stayed with you?
            <Textarea
              maxLength={4000}
              value={e.thoughts}
              onChange={(ev) => update({ thoughts: ev.target.value })}
            />
          </label>
        </details>
        <details>
          <summary className="cursor-pointer py-2 text-accent-strong">
            Also count toward other goals ({e.extra.length})
          </summary>
          <div className="grid sm:grid-cols-2">
            {(Object.keys(categories) as Category[])
              .filter((c) => c !== e.category && (!isSeries(c) || isSeries(e.category)))
              .map((c) => (
                <label className="py-2.5" key={c}>
                  <input
                    type="checkbox"
                    checked={e.extra.includes(c)}
                    onChange={(ev) =>
                      update({ extra: ev.target.checked ? [...e.extra, c] : e.extra.filter((v) => v !== c) })
                    }
                  />{" "}
                  {categories[c]}
                  {c === "artist" ? " · use Creator" : ""}
                </label>
              ))}
          </div>
        </details>
        {(error || validation) && (
          <p role="alert" className="text-danger">
            {validation || error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" type="submit" disabled={busy}>
            {busy
              ? "Saving…"
              : e.revision
                ? "Save changes"
                : e.status === "planned"
                  ? "Save for later"
                  : "Save discovery"}
          </Button>
          {e.revision > 0 && (
            <Button
              variant="danger"
              disabled={busy}
              onClick={async () => {
                if (!confirm) {
                  ask(true);
                  return;
                }
                if (await save({ table: "entries", row: initial, remove: true })) close();
              }}
            >
              {confirm ? "Permanently delete" : "Delete"}
            </Button>
          )}
        </div>
        {confirm && <p>This removes the entry from your history, goals and recaps. Close to cancel.</p>}
      </form>
    </Dialog>
  );
}
