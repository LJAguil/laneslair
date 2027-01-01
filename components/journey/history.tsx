"use client";
import { useState } from "react";
import Link from "next/link";
import { addDays, parseISODate } from "@/lib/dates";
import { dateOf, finished, overall, period, type Entry } from "@/lib/journey/model";
import { months, report, years, type counts } from "@/lib/journey/history";
import { recapPicks } from "@/lib/journey/recaps";
import { useDailyPreferences } from "@/components/today/daily-preferences-provider";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/field";
import { JourneyProvider, useJourney } from "./provider";
import { Titles, type Edit } from "./library";
import { GoalLine } from "./goals";

type Series = ReturnType<typeof counts>;
type Report = ReturnType<typeof report>;
function Bars({ title, rows }: { title: string; rows: Series }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="min-w-0 space-y-2 text-sm">
      <h3 className="mb-4 font-semibold">{title}</h3>
      {!rows.length && <p className="text-muted">No records yet.</p>}
      {rows.map(({ label, count }) => (
        <div key={label} className="grid grid-cols-[minmax(0,2fr)_3fr_auto] items-center gap-3">
          <span>{label}</span>
          <div className="h-2 rounded bg-raised">
            <div className="h-full rounded bg-accent" style={{ width: (count / max) * 100 + "%" }} />
          </div>
          <span>{count}</span>
        </div>
      ))}
    </div>
  );
}
export function Activity({ data, choose }: { data: Report; choose: (index: number) => void }) {
  const max = Math.max(1, ...data.monthly.map((r) => r.count));
  return (
    <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
      {data.monthly.map(({ label, count }, i) => (
        <button
          key={label}
          onClick={() => choose(i + 1)}
          aria-label={label + " · " + count + " discoveries"}
          className="flex min-h-28 flex-col justify-end gap-1 rounded-lg p-1 text-xs text-muted hover:bg-hover"
        >
          <span>{count}</span>
          <span
            className="mx-auto block w-3/4 rounded-t bg-linear-to-t from-violet-500 to-teal-300"
            style={{ height: count ? Math.max(3, (count / max) * 64) : 1 }}
          />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
function Memories({ items, edit }: { items: Entry[]; edit?: Edit }) {
  return (
    <>
      {items
        .filter((e) => e.thoughts)
        .map((e) => (
          <blockquote key={e.id} className="my-4 border-l-2 border-accent pl-4 text-sm">
            <p className="whitespace-pre-wrap">{e.thoughts}</p>
            <footer className="text-muted">— {e.title}</footer>
          </blockquote>
        ))}
      <Titles rows={items} edit={edit} />
    </>
  );
}
function Milestones({ data }: { data: Report }) {
  return (
    <div className="space-y-3 text-sm">
      {data.marks.map((m) => (
        <p key={m.title + m.n}>
          ✦ {m.day} · {m.title} · {m.n}
        </p>
      ))}
      <details>
        <summary className="cursor-pointer py-2">Annual progress · {overall(data.goals) ?? "—"}%</summary>
        <div className="mt-3 grid gap-5 sm:grid-cols-2">
          {data.goals.map((g) => (
            <GoalLine key={g.id} g={g} />
          ))}
        </div>
      </details>
    </div>
  );
}
function Firsts({ data }: { data: Report }) {
  return (
    <div className="space-y-3">
      <p className="font-serif text-2xl">
        {data.entries.length} discoveries across {data.days} days
      </p>
      {data.genres[0] && (
        <p>
          Most explored ·{" "}
          {data.genres
            .filter((g) => g.count === data.genres[0].count)
            .map((g) => g.label)
            .join(", ")}
        </p>
      )}
      {!!data.newGenres.length && (
        <p>First appearances in your records · {data.newGenres.map((g) => g.label).join(", ")}</p>
      )}
      <div className="grid gap-6 sm:grid-cols-2">
        <Bars title="Categories" rows={data.categories} />
        <Bars title="Genres" rows={data.genres} />
      </div>
    </div>
  );
}
export function Recap({
  year,
  month,
  choose,
  edit,
}: {
  year: number;
  month: number;
  choose: (m: number) => void;
  edit: Edit;
}) {
  const { lib, today } = useJourney();
  const prefix = year + "-" + String(month).padStart(2, "0");
  const data = report(lib, prefix, today);
  const suggestions = recapPicks(lib, prefix);
  return (
    <div className="space-y-5">
      <Select
        aria-label="Recap month"
        className="sm:max-w-xs"
        value={month}
        onChange={(e) => choose(Number(e.target.value))}
      >
        {months.map((m, i) => (
          <option key={m} value={i + 1}>
            {m} {year}
          </option>
        ))}
      </Select>
      <Card className="space-y-5">
        <h2 className="font-serif text-3xl">
          {months[month - 1]} {year}
          {today.startsWith(prefix) ? " so far" : ""}
        </h2>
        {data.opened.length > 0 && (
          <details>
            <summary className="cursor-pointer py-2">
              Discovered or started this month ({data.opened.length})
            </summary>
            <p className="text-sm text-muted">
              These weren’t finished this month. Select a title for its current details.
            </p>
            {data.opened.map((e) => (
              <button key={e.id} className="block min-h-11 text-left" onClick={() => edit(e)}>
                {e.discovered.startsWith(prefix) ? e.discovered : e.started} · {e.title}
              </button>
            ))}
          </details>
        )}
        {!data.entries.length ? (
          <p>No experiences completed this month.</p>
        ) : (
          <>
            <Firsts data={data} />
            <h3 className="font-semibold">The ones you loved</h3>
            <Titles rows={data.favorites} edit={edit} empty="No favorites marked." />
            <h3 className="font-semibold">Highest rated</h3>
            <Titles rows={data.highest} edit={edit} empty="No ratings yet." />
            <Milestones data={data} />
            <h3 className="font-semibold">Everything you finished or tried</h3>
            <Memories items={data.entries} edit={edit} />
            {!!suggestions.length && <h3 className="font-semibold">A thought for {months[month % 12]}</h3>}
            {suggestions.map((p) => (
              <p key={p.id}>
                {p.title} · {p.genre} · {p.prompt}
              </p>
            ))}
          </>
        )}
      </Card>
    </div>
  );
}
export function Wrapped({ year, edit, openMonth }: { year: number; edit: Edit; openMonth: (m: number) => void }) {
  const { today, lib } = useJourney();
  const { value } = useDailyPreferences();
  const data = report(lib, String(year), today);
  const [index, set] = useState(0);
  const favorite = data.favorites[0] || data.highest[0];
  const pages = [
    ["Your year in discoveries", <Firsts key="first" data={data} />],
    ["The rhythm of your year", <Activity key="activity" data={data} choose={openMonth} />],
    [
      "Your hall of favorites",
      <Titles key="favorites" rows={data.favorites} edit={edit} empty="No favorites marked yet." />,
    ],
    [
      "Top of your ratings",
      <Titles key="best" rows={data.highest} edit={edit} empty="No ratings recorded yet." />,
    ],
    [
      "Artists behind your favorites",
      <Bars key="artists" title="Favorite songs, albums and artists" rows={data.artists} />,
    ],
    ["Better together", <Memories key="social" items={data.social} edit={edit} />],
    ["Firsts and milestones", <Milestones key="goals" data={data} />],
    [
      value.vesperPlain ? "Looking back" : "A note from Vesper",
      <p key="note" className="font-serif text-2xl leading-relaxed">
        {favorite
          ? "If I could tuck one thing from " + year + " into a time capsule, I’d pick " + favorite.title + ". "
          : "You left a trail across " + data.days + " different days. "}
        {data.newGenres.length
          ? "This was the year " + data.newGenres[0].label + " first showed up in your records. "
          : ""}
        {data.social.length
          ? "Who would you invite back for another " + data.social[0].title + "?"
          : "What would you love to experience for the first time again?"}
      </p>,
    ],
  ] as const;
  if (!data.entries.length) return <Card>Wrapped will open with your first completed discovery of {year}.</Card>;
  return (
    <section className="space-y-6 rounded-3xl border border-violet-300/20 bg-linear-to-br from-violet-900/50 via-panel to-teal-900/40 p-5 sm:p-9">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-violet-200">
        <p>
          ✦ Lane’s Lair Wrapped · {year}
          {today.startsWith(String(year)) ? " so far" : ""}
        </p>
        <span>
          {index + 1} / {pages.length}
        </span>
      </div>
      <div className="flex gap-1">
        {pages.map(([label], i) => (
          <button
            aria-label={label}
            aria-pressed={index === i}
            className="h-7 flex-1 py-3"
            key={label}
            onClick={() => set(i)}
          >
            <span className={"block h-1 rounded-full " + (i === index ? "bg-teal-300" : "bg-white/25")} />
          </button>
        ))}
      </div>
      <div aria-live="polite" className="min-h-48 space-y-6">
        <h2 className="font-serif text-4xl tracking-tight sm:text-6xl">{pages[index][0]}</h2>
        {pages[index][1]}
      </div>
      <div className="flex justify-between">
        <Button disabled={!index} onClick={() => set(index - 1)}>
          Back
        </Button>
        <Button variant="primary" onClick={() => set((index + 1) % pages.length)}>
          {index === pages.length - 1 ? "Replay" : "Next"}
        </Button>
      </div>
    </section>
  );
}
export function JourneyStats() {
  return (
    <JourneyProvider>
      <Statistics />
    </JourneyProvider>
  );
}
function Calendar({ date, rows, onDay }: { date: string; rows: Entry[]; onDay: (day: string) => void }) {
  const prefix = date.slice(0, 7);
  const start = prefix + "-01";
  const offset = (parseISODate(start).getDay() + 6) % 7;
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(dateOf(row), (counts.get(dateOf(row)) ?? 0) + 1);
  return (
    <div className="grid max-w-md grid-cols-7 gap-1 text-center text-xs">
      {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
        <span className="text-muted" key={i}>
          {d}
        </span>
      ))}
      {Array.from({ length: 31 }, (_, i) => {
        const day = addDays(start, i);
        if (!day.startsWith(prefix)) return null;
        const n = counts.get(day) || 0;
        return (
          <button
            key={day}
            onClick={() => onDay(day)}
            aria-label={day + " · " + n + " discoveries"}
            style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
            className={
              "min-h-11 rounded-lg " +
              (n > 2 ? "bg-accent text-on-accent" : n ? "bg-accent-soft text-fg" : "text-muted hover:bg-hover")
            }
          >
            {i + 1}
            {n > 0 && <span className="block font-semibold">+{n}</span>}
          </button>
        );
      })}
    </div>
  );
}
export function Statistics() {
  const { lib, today } = useJourney();
  const [day, select] = useState(today);
  const [range, set] = useState<Parameters<typeof period>[1]>("Month");
  const date = day >= "1000-01-01" && day <= today ? day : today;
  const [start, end] = period(date, range);
  const all = finished(lib.entries, "", today);
  const rows = all.filter((e) => dateOf(e) >= start && dateOf(e) <= end);
  const year = Number(date.slice(0, 4));
  const [other, compare] = useState(year - 1);
  const options = [...new Set([...years(lib, today), other, year - 1])];
  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      <Card className="space-y-4">
        <CardHeader
          title="Discovery history"
          description={
            all.length + " lifetime completions · " + all.filter((e) => e.first_time).length + " new to you"
          }
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            type="date"
            aria-label="Date"
            value={day}
            min="1000-01-01"
            max={today}
            onChange={(e) => select(e.target.value)}
          />
          <Select aria-label="Period" value={range} onChange={(e) => set(e.target.value as typeof range)}>
            {["Day", "Week", "Month", "Year"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Select>
        </div>
        <p>
          {rows.length} finished or tried · {range === "Week" ? start + " – " + end : start}
        </p>
        {range === "Month" ? (
          <Calendar
            date={date}
            rows={rows}
            onDay={(d) => {
              select(d);
              set("Day");
            }}
          />
        ) : range === "Year" ? (
          <Activity
            data={report(lib, String(year), today)}
            choose={(m) => {
              select(year + "-" + String(m).padStart(2, "0") + "-01");
              set("Month");
            }}
          />
        ) : range === "Week" ? (
          <div className="flex flex-wrap gap-1">
            {[...new Set(rows.map(dateOf))].map((d) => (
              <Button
                size="sm"
                key={d}
                onClick={() => {
                  select(d);
                  set("Day");
                }}
              >
                {d}
              </Button>
            ))}
          </div>
        ) : (
          <Button size="sm" onClick={() => set("Month")}>
            View month
          </Button>
        )}
        <Titles rows={rows} />
      </Card>
      <Card className="space-y-4">
        <label>
          Compare {year} with
          <Select value={other} onChange={(e) => compare(Number(e.target.value))}>
            {options.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </Select>
        </label>
        <div className="grid gap-8 md:grid-cols-2">
          {[year, other].map((y, i) => {
            const data = report(lib, String(y), today);
            return (
              <div key={i} className="min-w-0 space-y-5">
                <h3 className="font-serif text-3xl">
                  {y} · {data.entries.length}
                </h3>
                <Activity
                  data={data}
                  choose={(m) => {
                    select(y + "-" + String(m).padStart(2, "0") + "-01");
                    set("Month");
                  }}
                />
                <Bars title="Categories" rows={data.categories} />
                <Bars title="Genres" rows={data.genres} />
                <Bars title="Ratings" rows={data.ratings} />
                <h3>Favorites</h3>
                <Titles rows={data.favorites} />
              </div>
            );
          })}
        </div>
        <Link href="/journey" className="text-accent-strong underline">
          Edit in Discovery Journey
        </Link>
      </Card>
    </div>
  );
}
