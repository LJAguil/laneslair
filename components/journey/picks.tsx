"use client";
import { useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { categories, draft, finished, isSeries, progress } from "@/lib/journey/model";
import { catalog, recommendations, type Company, type PickIdea } from "@/lib/journey/picks";
import type { Reading } from "@/lib/discover/reactions";
import { weekStart } from "@/lib/habits";
import { useDailyPreferences } from "@/components/today/daily-preferences-provider";
import { JourneyProvider, useJourney } from "./provider";
import { categoryOptions } from "./editor";

export function Picks({ readings, compact = false }: { readings?: Reading[]; compact?: boolean }) {
  const { lib, today, busy, save } = useJourney();
  const { value } = useDailyPreferences();
  const [minutes, time] = useState(0),
    [company, group] = useState<Company>("any"),
    [category, choose] = useState(""),
    [offset, skip] = useState(0);
  const history = finished(lib.entries, "", today);
  const ranked = recommendations(lib, today, { readings, minutes, company, category, offset });
  const monday = weekStart(today);
  const pin = lib.notes.find((n) => n.id === "week-" + monday);
  const wild = recommendations(lib, today, { wild: true });
  const surprise = pin ? wild.find((p) => p.id === pin.body) : wild[0];
  const available = ranked.filter((i) => !surprise || i.id !== surprise.id || (!pin && ranked.length === 1));
  const picks = available.slice(0, compact ? 1 : 2);
  const hidden = lib.notes.filter((n) => n.body === "hide");
  const recent = progress(lib, Number(today.slice(0, 4)), today).find(
    (g) => !g.archived && g.reached.some((m) => m.day >= monday),
  );
  const favorite = history.find((e) => e.favorite && e.genre);
  async function log(p: PickIdea, planned: boolean) {
    const row = {
      ...draft(today, p.category),
      title: p.title,
      genre: p.genre,
      creator: p.creator,
      season: isSeries(p.category) ? 1 : null,
    };
    if (planned) {
      row.status = "planned";
      row.completed = null;
    }
    await save({ table: "entries", row });
  }
  function card(p: (typeof ranked)[number], wildcard = false) {
    return (
      <article key={p.id} className="min-w-0 space-y-2 rounded-2xl border border-line bg-canvas/50 p-4">
        <p className="text-xs font-medium text-accent-strong">
          {wildcard ? "✦ Weekly wildcard · " : ""}
          {categories[p.category]} · {p.genre} · ~{p.minutes} min session
        </p>
        <h3 className="font-serif text-2xl leading-tight">
          {p.title}
          {isSeries(p.category) ? " · S1" : ""}
        </h3>
        {p.creator && <p className="text-sm text-muted">{p.creator}</p>}
        <p className="text-sm">{p.prompt}</p>
        <p className="text-sm text-muted">{p.reasons.slice(-2).join(" · ")}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button disabled={busy} onClick={() => void log(p, true)}>
            Save for later
          </Button>
          <Button disabled={busy} onClick={() => void log(p, false)}>
            {isSeries(p.category)
              ? "Finished S1 today"
              : ["movie", "book", "album", "documentary"].includes(p.category)
                ? "Finished today"
                : "Tried today"}
          </Button>
          <Button
            disabled={busy}
            variant="ghost"
            onClick={() => void save({ table: "notes", row: { id: p.id, revision: 0, body: "hide" } })}
          >
            Dismiss
          </Button>
        </div>
      </article>
    );
  }
  return (
    <Card className="space-y-4 [overflow-wrap:anywhere]">
      <h2 className="flex items-center gap-2 font-semibold">
        <Sparkles className="size-4 text-accent-strong" />{" "}
        {value.vesperPlain ? "Discovery picks" : "Vesper’s picks"}
      </h2>
      {!value.vesperPlain && (
        <p className="text-sm text-muted">
          {recent
            ? "You found a milestone this week · " + recent.title + ". What would you recommend to a friend?"
            : favorite
              ? "You’ve marked " +
                favorite.title +
                " as a favorite. Want to follow that " +
                favorite.genre +
                " thread?"
              : "A little free time? Here’s something to try."}
        </p>
      )}
      {!compact && (
        <div className="grid gap-2 sm:grid-cols-3">
          <Select aria-label="Available time" value={minutes} onChange={(e) => time(Number(e.target.value))}>
            <option value={0}>Any length</option>
            {[5, 15, 30, 60, 120].map((n) => (
              <option key={n} value={n}>
                Up to {n} min
              </option>
            ))}
          </Select>
          <Select aria-label="Company" value={company} onChange={(e) => group(e.target.value as Company)}>
            <option value="any">Any company</option>
            <option value="friends">With friends</option>
            <option value="date">With my girlfriend</option>
          </Select>
          <Select aria-label="Kind of suggestion" value={category} onChange={(e) => choose(e.target.value)}>
            <option value="">Any interest</option>
            {categoryOptions}
          </Select>
        </div>
      )}
      <div className={compact ? "" : "grid gap-3 md:grid-cols-2"}>{picks.map((p) => card(p))}</div>
      {!picks.length && (
        <p className="text-sm text-muted">
          No matching ideas left here. Try a different filter or browse your backlog.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {available.length > picks.length && (
          <Button disabled={busy} onClick={() => skip((n) => n + Math.max(1, picks.length))}>
            Surprise me
          </Button>
        )}
        {compact && (
          <Link className="text-sm text-accent-strong underline" href="/journey?view=ideas">
            Choose time or company
          </Link>
        )}
      </div>
      {surprise && !pin && (
        <Button
          disabled={busy}
          onClick={() =>
            void save({ table: "notes", row: { id: "week-" + monday, revision: 0, body: surprise.id } })
          }
        >
          Reveal weekly wildcard
        </Button>
      )}
      {pin &&
        (surprise ? (
          available.length === ranked.length ? (
            <p className="text-sm text-muted">Your wildcard is waiting outside these filters.</p>
          ) : (
            card(surprise, true)
          )
        ) : (
          <p className="text-sm text-muted">Your next wildcard arrives Monday.</p>
        ))}
      {!!hidden.length && (
        <details>
          <summary className="cursor-pointer text-sm text-muted">Dismissed ideas ({hidden.length})</summary>
          {hidden.map((row) => (
            <button
              key={row.id}
              className="block min-h-11 text-left text-sm underline"
              disabled={busy}
              onClick={() => void save({ table: "notes", row, remove: true })}
            >
              Restore {catalog.find((p) => p.id === row.id)?.title}
            </button>
          ))}
        </details>
      )}
      <p className="text-xs text-muted">
        Ranked here using your Journey, including ratings and review keywords. Actions marked “today” log a first
        experience. Edit dates and details in Journey.
      </p>
    </Card>
  );
}

export function OptionalJourney({
  mode,
  readings,
}: {
  mode: "evening" | "goals" | "paper" | "assistant";
  readings?: Reading[];
}) {
  const [open, set] = useState(false);
  const label = {
    evening: "Today’s discoveries",
    goals: "Annual discovery goals",
    paper: "Your private discovery picks",
    assistant: "Find something to do",
  }[mode];
  return (
    <details className="my-3 space-y-3 text-sm" onToggle={(e) => set(e.currentTarget.open)}>
      <summary className="cursor-pointer py-3 font-medium text-accent-strong">{label}</summary>
      {open && (
        <JourneyProvider>
          {mode === "evening" || mode === "goals" ? (
            <Summary evening={mode === "evening"} />
          ) : (
            <Picks readings={readings} />
          )}
        </JourneyProvider>
      )}
      <Link
        href={mode === "goals" ? "/journey?view=goals" : "/journey"}
        className="inline-flex min-h-11 items-center text-accent-strong underline"
      >
        Open Discovery Journey
      </Link>
    </details>
  );
}
function Summary({ evening }: { evening: boolean }) {
  const { lib, today } = useJourney();
  const rows = progress(lib, Number(today.slice(0, 4)), today).filter((g) => !g.archived);
  const logs = lib.entries.filter((e) => [e.discovered, e.started, e.completed].includes(today));
  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      {evening && (
        <p>{logs.map((e) => (e.favorite ? "♥ " : "") + e.title).join(" · ") || "Nothing logged today."}</p>
      )}
      {rows
        .filter((g) => !evening || g.today > 0)
        .map((g) => (
          <p key={g.id}>
            {g.reached.some((m) => m.day === today) && "✦ Milestone · "}
            {g.title} · {g.count}/{g.target} ({g.percent}%)
          </p>
        ))}
      {evening && logs.length > 0 && (
        <p className="text-muted">Which part would you want to tell someone about tomorrow?</p>
      )}
    </div>
  );
}
