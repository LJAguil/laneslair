import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { HabitLoadState } from "@/components/habits/habit-load-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { FilterChips } from "@/components/ui/filter-chips";
import { parseISODate } from "@/lib/dates";
import { habitActivity, type HabitActivity } from "@/lib/habit-activity";
import { monthStart, shiftCalendarMonth } from "@/lib/habit-calendar";
import { amountLabel, habitStreakValue, streakUnit } from "@/lib/habits";
import { useAppActions, useAppState } from "@/lib/store/app-store";
import type { Habit } from "@/lib/types";
import { pluralize } from "@/lib/utils";
import { ActivityLegend, MonthCalendar, YearCalendar } from "./activity-calendar";

type Scale = "month" | "year";
const fullMonth = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });
const fullDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

export function HabitHistoryView() {
  const { habits, habitsStatus, today } = useAppState();
  const { loadHabits } = useAppActions();
  const [choice, setChoice] = useState("");
  const [scale, setScale] = useState<Scale>("month");
  const [cursor, setCursor] = useState<string | null>(null);
  const habit = habits.find(item => item.id === choice) ?? habits.find(item => item.isActive) ?? habits[0];
  if (habitsStatus !== "ready") return <HabitLoadState />;
  if (!habit) return <Card>
    <h2 className="font-semibold">Your calendar starts with a habit</h2>
    <p className="mt-2 text-sm text-muted">Add a habit to see check-ins, amounts and patterns over time.</p>
    <Link className="mt-3 inline-block text-sm text-accent-strong hover:underline" href="/habits">Open Habits</Link>
  </Card>;

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 grow items-center gap-2 sm:max-w-sm">
        <Select aria-label="Choose a habit" className="min-w-0" value={habit.id}
          onChange={event => setChoice(event.target.value)}>
          {habits.map(item => <option key={item.id} value={item.id}>
            {item.name}{item.isActive ? "" : " (archived)"}
          </option>)}
        </Select>
        <Button size="icon" aria-label="Refresh habit history" title="Refresh habit history" onClick={() => void loadHabits()}>
          <RefreshCw size={16} aria-hidden="true" />
        </Button>
      </div>
      <FilterChips label="Calendar view" value={scale} onChange={setScale}
        options={[{ value: "month", label: "Month" }, { value: "year", label: "Year" }]} />
    </div>
    <HabitReport habit={habit} today={today} scale={scale} cursor={cursor} move={setCursor}
      openMonth={month => { setCursor(month); setScale("month"); }} />
  </>;
}

type ReportProps = {
  habit: Habit; today: string; scale: Scale; cursor: string | null;
  move: (month: string | null) => void; openMonth: (month: string) => void;
};

export function HabitReport({ habit, today, scale, cursor, move, openMonth }: ReportProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const lifetime = habitActivity(habit, today);
  const current = monthStart(today);
  const first = monthStart(lifetime.earliest);
  const month = !cursor || cursor > current ? current : cursor < first ? first : cursor;
  const annual = scale === "year";
  const prefix = month.slice(0, annual ? 4 : 7);
  const title = annual ? prefix : fullMonth.format(parseISODate(month));
  const period = habitActivity(habit, today, prefix);
  const initialDay = period.lastLog ?? (month === current ? today : month);
  const back = shiftCalendarMonth(month, annual ? -12 : -1);
  const next = shiftCalendarMonth(month, annual ? 12 : 1);
  const isCurrent = today.startsWith(prefix);

  function showMonth(start: string) {
    openMonth(start);
    // A late month can be several screens down on a phone.
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "nearest" });
  }

  return <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
    <section aria-label="Habit calendar" className="@container min-w-0 rounded-2xl border border-line bg-panel p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 ref={heading} tabIndex={-1} aria-live="polite" className="scroll-mt-24 text-lg font-semibold">{title}</h2>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" aria-label={`Previous ${scale}`} disabled={first.startsWith(prefix)}
            onClick={() => move(back)}><ChevronLeft size={18} /></Button>
          <Button size="sm" disabled={isCurrent} onClick={() => move(null)}>Today</Button>
          <Button size="icon" variant="ghost" aria-label={`Next ${scale}`} disabled={isCurrent}
            onClick={() => move(next)}><ChevronRight size={18} /></Button>
        </div>
      </div>
      <div className="my-4 flex flex-wrap gap-x-7 gap-y-3 border-y border-line py-4">
        <Metric label="Active days" value={String(period.active)} />
        {habit.trackingType === "quantity" && <>
          {period.reached !== null && <Metric label="Days at target" value={String(period.reached)} />}
          <Metric label="Total" value={amountLabel(period.total, habit.unit)} />
          <Metric label="Avg. per logged day" value={period.mean === null ? "—" : amountLabel(period.mean, habit.unit)} />
        </>}
        {habit.trackingType === "check" && <Metric label="Last active" value={period.lastActive ? fullDate.format(parseISODate(period.lastActive)) : "—"} />}
      </div>
      <div className="mb-4 space-y-2">
        <ActivityLegend habit={habit} />
        {!period.logged && <p className="text-sm text-muted">No records for this {scale}.</p>}
        {annual && <p className="text-xs text-muted">Each month shows its active days. Choose a month to see individual records.</p>}
      </div>
      {annual ? <YearCalendar habit={habit} today={today} month={month} first={first} counts={period.months} open={showMonth} />
        : <MonthCalendar key={habit.id + month} habit={habit} today={today} month={month} initialDay={initialDay} />}
    </section>
    <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-1">
      <WeekdayChart period={period} title={title} />
      <Card className="space-y-3 text-sm">
        <h2 className="font-semibold">All time</h2>
        <p className="break-words text-muted">{habit.name}{!habit.isActive && " (archived)"}</p>
        <dl className="space-y-2">
          <Row label="Active days" value={String(lifetime.active)} />
          {habit.trackingType === "quantity" && <>
            <Row label="Total" value={amountLabel(lifetime.total, habit.unit)} />
            {lifetime.reached !== null && <Row label="Days at target" value={String(lifetime.reached)} />}
          </>}
          {!habit.trackOnly && habit.streakEnabled && habit.isActive &&
            <Row label="Current streak" value={pluralize(habitStreakValue(habit, today), streakUnit(habit))} />}
          {lifetime.lastActive && <Row label="Last active" value={fullDate.format(parseISODate(lifetime.lastActive))} />}
        </dl>
        {lifetime.lastActive && !lifetime.lastActive.startsWith(prefix) &&
          <button className="text-accent-strong hover:underline" onClick={() => showMonth(monthStart(lifetime.lastActive!))}>
            See last active month
          </button>}
        <p className="border-t border-line pt-3 text-xs leading-relaxed text-muted">
          {habit.trackingType === "quantity"
            ? "Any positive amount counts as activity. Averages include recorded zeros and skip blank days."
            : "Each check-in counts as one active day."}
          {!habit.trackOnly && habit.trackingType === "quantity" && " Each day uses its saved target."}
          {" "}Blank days have no record.
        </p>
        <Link href="/habits" className="inline-block text-accent-strong hover:underline">Open Habits</Link>
      </Card>
    </div>
  </div>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0">
    <div className="text-xs text-muted">{label}</div>
    <div className="mt-1 break-words text-lg font-semibold tabular-nums">{value}</div>
  </div>;
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3">
    <dt className="shrink-0 text-muted">{label}</dt><dd className="min-w-0 break-words text-right tabular-nums">{value}</dd>
  </div>;
}

function WeekdayChart({ period, title }: { period: HabitActivity; title: string }) {
  const max = Math.max(1, ...period.weekdays);
  return <Card>
    <h2 className="text-sm font-semibold">Active days by weekday</h2>
    <p className="mt-1 text-xs text-muted">{pluralize(period.logged, "logged day")} in {title}</p>
    <ul className="mt-4 flex items-end gap-2">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, index) => {
        const count = period.weekdays[index];
        return <li key={day} className="flex min-w-0 flex-1 flex-col-reverse items-center gap-1 text-[11px] text-muted">
          <span>{day}</span>
          <span className="flex h-16 w-full items-end rounded bg-raised">
            <span className="w-full rounded bg-accent" style={{ height: `${count / max * 100}%` }} />
          </span>
          <span className="tabular-nums text-fg">{count}</span>
        </li>;
      })}
    </ul>
  </Card>;
}
