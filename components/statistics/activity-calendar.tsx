import { Check, CircleSlash, Minus } from "lucide-react";
import { useRef, useState } from "react";
import { formatLongDate, parseISODate } from "@/lib/dates";
import { calendarDays, calendarKeyDate, historyFor, historyLabels, type HistoryState } from "@/lib/habit-calendar";
import { amountLabel } from "@/lib/habits";
import type { Habit } from "@/lib/types";
import { cn, pluralize } from "@/lib/utils";

const styles: Record<HistoryState, string> = {
  complete: "bg-accent-strong text-on-accent",
  logged: "bg-accent-strong text-on-accent",
  partial: "bg-warning/20 text-warning",
  zero: "bg-raised text-muted ring-1 ring-inset ring-line-strong",
  "no-log": "bg-raised/70 text-muted",
  future: "text-subtle/60",
  "before-creation": "text-subtle/60",
};

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthName = new Intl.DateTimeFormat("en-US", { month: "long" });

export function ActivityLegend({ habit }: { habit: Habit }) {
  const keys: HistoryState[] = [habit.trackOnly ? "logged" : "complete"];
  if (!habit.trackOnly && habit.trackingType === "quantity") keys.push("partial");
  keys.push("zero", "no-log");
  return <ul aria-label="Calendar key" className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
    {keys.map(key => <li key={key} className="flex items-center gap-1.5">
      <span aria-hidden="true" className={cn("grid size-3.5 place-items-center rounded", styles[key])}>
        {key === "zero" && <CircleSlash size={11} />}
      </span>
      {historyLabels[key]}
    </li>)}
  </ul>;
}

function monthDates(month: string) {
  return calendarDays(month).filter(date => date.startsWith(month.slice(0, 7)));
}

function firstColumn(date: string) {
  return (parseISODate(date).getDay() + 6) % 7 + 1;
}

function dayDetails(habit: Habit, date: string, today: string) {
  if (date > today) return { text: historyLabels.future, state: "future" as const };
  const { log, state } = historyFor(habit, date, today);
  let text = historyLabels[state];
  if (log && habit.trackingType === "quantity") {
    const target = habit.trackOnly ? "" : ` of ${amountLabel(log.target, habit.unit)}`;
    text = `${amountLabel(log.amount, habit.unit)}${target} · ${text}`;
  }
  return { text, state };
}

type CalendarProps = { habit: Habit; today: string; month: string };

export function MonthCalendar({ habit, today, month, initialDay }: CalendarProps & { initialDay: string }) {
  const [selected, setSelected] = useState(initialDay);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const dates = monthDates(month);
  return <div>
    <div className="mb-2 grid grid-cols-7 text-center text-xs text-muted" aria-hidden="true">
      {weekdays.map(day => <span key={day}>{day}</span>)}
    </div>
    <div role="group" aria-label="Daily activity" className="grid grid-cols-7 gap-1 sm:gap-2">
      {dates.map((date, index) => {
        const { state, text } = dayDetails(habit, date, today);
        const label = `${formatLongDate(date)}. ${text}`;
        return <button key={date} type="button" disabled={date > today}
          ref={node => { if (node) buttons.current.set(date, node); else buttons.current.delete(date); }}
          style={{ minWidth: 0, gridColumnStart: index === 0 ? firstColumn(date) : undefined }}
          aria-label={label} title={label} aria-pressed={date === selected}
          aria-current={date === today ? "date" : undefined} tabIndex={date === selected ? 0 : -1}
          onClick={() => setSelected(date)}
          onKeyDown={event => {
            const next = calendarKeyDate(date, event.key);
            if (!next || !dates.includes(next) || next > today) return;
            event.preventDefault();
            setSelected(next);
            buttons.current.get(next)?.focus();
          }}
          className={cn("flex h-12 flex-col items-center justify-center gap-0.5 rounded-lg text-sm font-medium tabular-nums enabled:hover:brightness-125 sm:h-16",
            styles[state], date === selected && "ring-2 ring-fg ring-offset-1 ring-offset-panel",
            date === today && "underline underline-offset-2")}>
          {Number(date.slice(-2))}
          {state === "zero" ? <CircleSlash size={13} /> :
            state === "partial" ? <Minus size={13} /> :
            state === "complete" || state === "logged" ? <Check size={13} /> : <span className="h-[13px]" />}
        </button>;
      })}
    </div>
    <div aria-live="polite" aria-atomic="true" className="mt-4 flex flex-wrap items-center justify-between gap-1 rounded-xl bg-canvas/60 px-4 py-3 text-sm">
      <time dateTime={selected} className="font-medium">{formatLongDate(selected)}</time>
      <span className="break-words text-muted">{dayDetails(habit, selected, today).text}</span>
    </div>
    <p className="mt-2 text-xs text-muted">Select a day or use the arrow keys to see its record.</p>
  </div>;
}

export function YearCalendar({ habit, today, month, first, counts, open }: CalendarProps & {
  first: string; counts: number[]; open: (month: string) => void;
}) {
  return <div className="grid grid-cols-2 gap-2 @min-[30rem]:grid-cols-3 @min-[30rem]:gap-3 @min-[44rem]:grid-cols-4">
    {counts.map((count, index) => {
      const start = `${month.slice(0, 4)}-${String(index + 1).padStart(2, "0")}-01`;
      const name = monthName.format(parseISODate(start));
      const dates = monthDates(start);
      const available = start <= today && start >= first;
      return <button type="button" key={start} disabled={!available} onClick={() => open(start)}
        aria-label={`${name} ${start.slice(0, 4)}, ${pluralize(count, "active day")}`}
        className="flex min-w-0 flex-col gap-2 rounded-xl border border-line p-1.5 enabled:hover:border-accent disabled:opacity-50 @min-[30rem]:p-3">
        <span className="flex w-full items-center justify-between text-xs font-medium">
          {name}<span className="text-accent-strong">{available ? count : "–"}</span>
        </span>
        <span aria-hidden="true" className="grid w-full grid-cols-7 gap-px text-[10px] tabular-nums @min-[20rem]:gap-0.5 @min-[20rem]:text-xs">
          {dates.map((date, i) => {
            const state = date > today ? "future" : historyFor(habit, date, today).state;
            return <span key={date} style={{ gridColumnStart: i === 0 ? firstColumn(date) : undefined }}
              className={cn("grid h-4 place-items-center rounded-sm sm:h-5", styles[state], state === "zero" && "line-through")}>
              {Number(date.slice(-2))}
            </span>;
          })}
        </span>
      </button>;
    })}
  </div>;
}
