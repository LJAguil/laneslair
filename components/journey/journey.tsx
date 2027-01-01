"use client";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { ProgressRing } from "@/components/ui/progress";
import { draft, overall, type Entry } from "@/lib/journey/model";
import { report, years } from "@/lib/journey/history";
import { useJourney } from "./provider";
import { EntryEditor } from "./editor";
import { Journal, Titles } from "./library";
import { Goals, GoalLine } from "./goals";
import { Activity, Recap, Wrapped } from "./history";
import { Picks } from "./picks";
import { JourneyNotices } from "./notices";
import { addDays } from "@/lib/dates";

const views = {
  home: "Journey",
  journal: "Journal",
  goals: "Goals",
  backlog: "Backlog",
  ideas: "Ideas",
  recap: "Recaps",
  wrapped: "Wrapped",
};
type View = keyof typeof views;
export function Journey() {
  const params = useSearchParams();
  const view = params.get("view") || "";
  return (
    <Board
      key={params.toString()}
      initial={Object.hasOwn(views, view) ? (view as View) : "home"}
      quick={params.get("log") === "1"}
      previous={params.get("previous") === "1"}
    />
  );
}
export function Board({
  initial = "home",
  quick = false,
  previous = false,
}: {
  initial?: View;
  quick?: boolean;
  previous?: boolean;
}) {
  const { lib, today, busy, refresh, clear } = useJourney();
  const start = previous ? addDays(today.slice(0, 8) + "01", -1) : today;
  const current = Number(start.slice(0, 4));
  const [year, select] = useState(current);
  const [month, choose] = useState(Number(start.slice(5, 7)));
  const [view, go] = useState<View>(initial);
  const [entry, set] = useState<Entry | undefined>(() => (quick ? draft(today) : undefined));
  const data = report(lib, String(year), today);
  const score = overall(data.goals);
  const pending = data.goals
    .filter((g) => !g.archived && g.next)
    .sort((a, b) => a.next! - a.count - (b.next! - b.count) || b.percent - a.percent);
  const openMonth = (m: number) => {
    choose(m);
    go("recap");
  };
  const edit = (row: Entry) => {
    clear();
    set(row);
  };
  const currentItems = lib.entries.filter((e) => e.status === "active");
  const later = lib.entries.filter((e) => e.status === "planned");
  return (
    <div className="mx-auto max-w-6xl space-y-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl tracking-tight">Discovery Journey</h1>
        <div className="flex items-center gap-2">
          <div className="w-22">
            <Select aria-label="Journey year" value={year} onChange={(e) => select(Number(e.target.value))}>
              {years(lib, today).map((y) => (
                <option key={y}>{y}</option>
              ))}
            </Select>
          </div>
          <Button size="icon" aria-label="Refresh Journey" disabled={busy} onClick={refresh}>
            <RefreshCw className="size-4" />
          </Button>
          <Button
            variant="primary"
            onClick={() =>
              edit(view === "backlog" ? { ...draft(today), status: "planned", completed: null } : draft(today))
            }
          >
            <Plus className="size-4" />
            {view === "backlog" ? "Add idea" : "Quick log"}
          </Button>
        </div>
      </div>
      <nav
        aria-label="Discovery Journey"
        className="grid grid-cols-4 gap-1 border-b border-line pb-2 sm:flex sm:flex-wrap"
      >
        {Object.entries(views).map(([id, label]) => (
          <button
            className="min-h-11 rounded-xl text-xs font-medium text-muted hover:bg-hover aria-pressed:bg-accent-soft aria-pressed:text-accent-strong sm:px-3 sm:text-sm"
            key={id}
            aria-pressed={view === id}
            onClick={() => go(id as View)}
          >
            {label}
          </button>
        ))}
      </nav>
      {view === "home" && (
        <>
          <section className="relative isolate overflow-hidden rounded-3xl border border-violet-300/20 bg-linear-to-br from-[#282141] via-[#1c2039] to-[#173847] p-6 sm:p-9">
            <NightSky />
            <div className="relative max-w-md space-y-3">
              <p className="text-xs font-semibold tracking-[.22em] text-violet-200 uppercase">
                {year} · Field notes
              </p>
              <h2 className="font-serif text-4xl tracking-tight text-white sm:text-5xl">
                {data.entries.length
                  ? data.entries.length + " " + (data.entries.length === 1 ? "discovery" : "discoveries")
                  : "What caught your eye?"}
              </h2>
              <p className="text-sm text-slate-200">
                {data.entries.length
                  ? [
                      data.categories.length + (data.categories.length === 1 ? " category" : " categories"),
                      data.favorites.length + (data.favorites.length === 1 ? " favorite" : " favorites"),
                      data.days + (data.days === 1 ? " active day" : " active days"),
                    ].join(" · ")
                  : "A song on the drive home, a book from a friend. Start with something you’d like to remember."}
              </p>
              {score !== null && (
                <button
                  onClick={() => go("goals")}
                  className="mt-3 flex items-center gap-3 rounded-2xl bg-slate-950/60 p-2 pr-4 text-left text-sm"
                >
                  <ProgressRing size={50} label="Average goal progress" value={score} />
                  <span>
                    Annual goals →<span className="block text-xs text-slate-300">Each goal counts equally</span>
                  </span>
                </button>
              )}
            </div>
          </section>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader
                title="Recent discoveries"
                action={
                  <Button size="sm" onClick={() => go("journal")}>
                    Journal
                  </Button>
                }
              />
              <Titles
                rows={data.entries.slice(0, 4)}
                edit={edit}
                empty="Your first completed experience will appear here."
              />
            </Card>
            <Picks compact />
            <Card className="min-w-0">
              <CardHeader title="Monthly activity" description="Open a month to relive it." />
              <Activity data={data} choose={openMonth} />
            </Card>
            <Card className="min-w-0">
              <CardHeader
                title="Upcoming milestones"
                action={
                  <Button size="sm" onClick={() => go("goals")}>
                    All goals
                  </Button>
                }
              />
              <div className="space-y-4">
                {pending.slice(0, 3).map((g) => (
                  <GoalLine key={g.id} g={g} />
                ))}
                {!pending.length && (
                  <p className="text-sm text-muted">No upcoming milestones. Follow your curiosity.</p>
                )}
              </div>
            </Card>
            <Card className="min-w-0">
              <CardHeader title="In progress now" />
              <Titles
                rows={currentItems}
                edit={edit}
                empty="Keep a place for the book, series or game you’re in the middle of."
              />
            </Card>
            <Card className="min-w-0">
              <CardHeader title={"Favorites of " + year} />
              <Titles rows={data.favorites} edit={edit} empty="Mark a favorite to keep it close." />
            </Card>
            <Card className="min-w-0">
              <CardHeader
                title="For another day"
                action={
                  <Button size="sm" onClick={() => go("backlog")}>
                    Backlog
                  </Button>
                }
              />
              <Titles rows={later.slice(0, 4)} edit={edit} empty="Save something that sounds interesting." />
            </Card>
          </div>
          <Link className="inline-block text-sm text-accent-strong underline" href="/statistics">
            Compare years in Statistics →
          </Link>
        </>
      )}
      {(view === "journal" || view === "backlog") && (
        <Journal key={view} edit={edit} year={year} backlog={view === "backlog"} />
      )}
      {view === "goals" && <Goals rows={data.goals} year={year} />}
      {view === "ideas" && <Picks />}
      {view === "recap" && <Recap year={year} month={month} choose={choose} edit={edit} />}
      {view === "wrapped" && <Wrapped key={year} year={year} edit={edit} openMonth={openMonth} />}
      <JourneyNotices />
      {entry && <EntryEditor initial={entry} close={() => set(undefined)} />}
    </div>
  );
}
function NightSky() {
  return (
    <svg
      viewBox="0 0 500 260"
      preserveAspectRatio="xMaxYMax meet"
      aria-hidden="true"
      className="absolute right-0 bottom-0 h-full w-full opacity-30 sm:w-3/5 sm:opacity-90"
    >
      <defs>
        <radialGradient id="glow">
          <stop stopColor="#ffa884" stopOpacity=".45" />
          <stop offset="1" stopColor="#ffad82" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="350" cy="110" r="135" fill="url(#glow)" />
      <circle cx="350" cy="110" r="50" fill="#ffd4ae" />
      {Array.from({ length: 70 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 119) % 499}
          cy={(i * i * 13) % 155}
          r={i % 4 === 0 ? 1.4 : 0.65}
          fill="#fff"
          opacity={0.3 + (i % 5) / 7}
        />
      ))}
      <path d="M91 75l46 20 39-53 45 10 28-28" stroke="#c6c6fd" strokeOpacity=".5" fill="none" />
      {[
        [91, 75],
        [137, 95],
        [176, 42],
        [221, 52],
        [249, 24],
      ].map(([x, y]) => (
        <path
          key={x}
          transform={"translate(" + x + " " + y + ")"}
          d="M0 -6L1 -1L5 0L1 1L0 6L-1 1L-5 0L-1 -1Z"
          fill="#fff3d1"
        />
      ))}
      <path d="M0 260L120 165L163 172L252 108L308 145L328 137L366 154L451 96L500 116V260" fill="#45476a" />
      <path d="M0 260L130 203L216 160L345 191L500 116V260" fill="#263653" />
      <path d="M0 260Q165 214 267 210T500 157V260" fill="#151e35" />
      <path d="M146 260Q365 210 290 207T359 186Q265 199 316 205T205 260" fill="#bcafff" />
    </svg>
  );
}
