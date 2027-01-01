"use client";
import { useState } from "react";
import { Input, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { categories, dateOf, display, draft, identity, key, statuses, type Entry } from "@/lib/journey/model";
import { repository } from "@/lib/entertainment/repository";
import type { EntertainmentItem } from "@/lib/entertainment/model";
import { categoryOptions, statusOptions } from "./editor";
import { useJourney } from "./provider";

export type Edit = (entry: Entry) => void;

export function Titles({
  rows,
  edit,
  empty = "Nothing here yet.",
  limit = 12,
}: {
  rows: Entry[];
  edit?: Edit;
  empty?: string;
  limit?: number;
}) {
  const [size, more] = useState(limit);
  if (!rows.length) return <p className="py-3 text-sm text-muted">{empty}</p>;
  return (
    <div className="divide-y divide-line">
      {rows.slice(0, size).map((e) => {
        const content = (
          <>
            <span className="block text-xs text-muted">
              {dateOf(e)} · {categories[e.category]}
              {!e.completed && " · " + statuses[e.status]}
            </span>
            <span className="block font-medium">
              {e.favorite && (
                <span className="text-rose-300" aria-label="Favorite">
                  ♥{" "}
                </span>
              )}
              {display(e)}
              {e.rating && <span className="text-sm text-amber-300"> · {e.rating} ★</span>}
            </span>
            {(e.creator || e.genre) && (
              <span className="block text-sm text-muted">{[e.creator, e.genre].filter(Boolean).join(" · ")}</span>
            )}
          </>
        );
        return edit ? (
          <button
            key={e.id}
            className="block w-full py-3 text-left hover:text-accent-strong"
            onClick={() => edit(e)}
          >
            {content}
          </button>
        ) : (
          <div className="py-3" key={e.id}>
            {content}
          </div>
        );
      })}
      {size < rows.length && <Button onClick={() => more((n) => n + 24)}>Show more ({rows.length - size})</Button>}
    </div>
  );
}
export function Journal({ edit, year, backlog = false }: { edit: Edit; year: number; backlog?: boolean }) {
  const { lib } = useJourney();
  const [term, search] = useState(""),
    [category, choose] = useState(""),
    [status, filter] = useState(backlog ? "planned" : "");
  const [sort, order] = useState("Recent"),
    [favorites, favor] = useState(false),
    [all, across] = useState(backlog);
  const rows = lib.entries
    .filter(
      (e) =>
        (all || [e.discovered, e.started, e.completed].some((d) => d?.startsWith(String(year)))) &&
        (!category || e.category === category) &&
        (!status || e.status === status) &&
        (!favorites || e.favorite) &&
        key([display(e), e.creator, e.thoughts, e.genre, ...e.tags].join(" ")).includes(key(term)),
    )
    .sort((a, b) =>
      sort === "Title"
        ? a.title.localeCompare(b.title)
        : sort === "Rating"
          ? (b.rating || 0) - (a.rating || 0)
          : dateOf(b).localeCompare(dateOf(a)) * (sort === "Oldest" ? -1 : 1),
    );
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          type="search"
          placeholder="Search titles, tags, notes…"
          aria-label="Search journal"
          value={term}
          onChange={(ev) => search(ev.target.value)}
        />
        <Select aria-label="Category" value={category} onChange={(ev) => choose(ev.target.value)}>
          <option value="">All categories</option>
          {categoryOptions}
        </Select>
        <Select aria-label="Status" value={status} onChange={(ev) => filter(ev.target.value)}>
          <option value="">All statuses</option>
          {statusOptions}
        </Select>
        <Select aria-label="Sort" value={sort} onChange={(ev) => order(ev.target.value)}>
          {["Recent", "Oldest", "Title", "Rating"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label>
          <input type="checkbox" checked={favorites} onChange={(ev) => favor(ev.target.checked)} /> Favorites
        </label>
        <label>
          <input type="checkbox" checked={all} onChange={(ev) => across(ev.target.checked)} /> All years
        </label>
        <span className="text-muted">{rows.length} results · select to edit</span>
      </div>
      <Titles rows={rows} edit={edit} empty="Nothing matches yet. Try All years or log something new." />
      <EntertainmentImport edit={edit} />
    </>
  );
}
function EntertainmentImport({ edit }: { edit: Edit }) {
  const { lib, today, owner } = useJourney();
  const [records, set] = useState<EntertainmentItem[]>();
  const [message, show] = useState("");
  function prepare(r: EntertainmentItem): Entry {
    const category = r.media === "show" ? (r.tags.includes("anime") ? "anime" : "tv") : r.media;
    const status = (
      { finished: "completed", planned: "planned", in_progress: "active", dropped: "dropped" } as const
    )[r.status];
    return {
      ...draft(today, category),
      title: r.title,
      tags: r.tags,
      status,
      season: r.season,
      completed: status === "completed" ? today : null,
    };
  }
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-3 text-accent-strong">Bring a title from Entertainment</summary>
      <p className="mb-2 text-muted">
        Check dates before saving. Entertainment has no completion dates. Original titles and notes stay untouched.
      </p>
      <Button
        disabled={message === "Loading…"}
        onClick={async () => {
          show("Loading…");
          try {
            const items = await repository(owner).load();
            set(items);
            show(items.length ? "" : "No titles yet.");
          } catch {
            show("Couldn’t load Entertainment. Try again.");
          }
        }}
      >
        Choose from library
      </Button>
      <p role="status">{message}</p>
      {records?.map((r) => (
        <button
          className="block min-h-11 text-left underline"
          key={r.id}
          onClick={() => {
            const row = prepare(r);
            edit(lib.entries.find((e) => identity(e) === identity(row)) || row);
          }}
        >
          {r.title} · {r.media}
        </button>
      ))}
    </details>
  );
}
