import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { addDays, formatLongDate, parseISODate } from "@/lib/dates";
import { calendarKeyDate } from "@/lib/habit-calendar";
import { dollars, totals, type Transaction } from "@/lib/finances/model";
import { monthOf, moveMonth, trend } from "@/lib/finances/statistics";
import { cn, pluralize } from "@/lib/utils";
import { TransactionLine } from "./transactions";

const colors = ["bg-raised", "bg-accent/20", "bg-accent/40", "bg-accent/70", "bg-accent-strong text-on-accent"];
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });

export function SpendingCalendar({ history, today, anchor, select, openDay }: {
  history: Transaction[];
  today: string;
  anchor: string;
  select: (day: string) => void;
  openDay: (day: string) => void;
}) {
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const start = monthOf(anchor);
  const next = moveMonth(start, 1);
  const count = parseISODate(addDays(next, -1)).getDate();
  const offset = (parseISODate(start).getDay() + 6) % 7;
  const days = trend(history.filter(t => t.day >= start && t.day < next), "Month");
  const indexed = new Map(days.map(d => [d.label, d]));
  const peak = Math.max(1, ...days.map(d => d.expenses));
  const rows = indexed.get(anchor)?.rows ?? [];
  const net = totals(rows).netSpending;

  return <Card className="grid min-w-0 gap-6 md:grid-cols-2">
    <div className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-1">
        <Button size="icon" variant="ghost" aria-label="Previous calendar month" onClick={() => select(moveMonth(start, -1))}>
          <ChevronLeft size={18} />
        </Button>
        <h2 className="font-semibold">{monthLabel.format(parseISODate(start))}</h2>
        <Button size="icon" variant="ghost" aria-label="Next calendar month" disabled={next > today} onClick={() => select(next)}>
          <ChevronRight size={18} />
        </Button>
      </div>
      <div className="mb-2 grid grid-cols-7 text-center text-xs text-muted" aria-hidden="true">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map(d => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label="Daily purchases">
        {Array.from({ length: count }, (_, i) => {
          const date = addDays(start, i);
          const day = indexed.get(date);
          const level = day ? Math.ceil(4 * day.expenses / peak) : 0;
          const label = day ? dollars(day.expenses) + " purchases, " + pluralize(day.rows.length, "record") : "No records";
          return <button key={date} type="button" disabled={date > today}
            ref={element => { if (element) buttons.current.set(date, element); else buttons.current.delete(date); }}
            style={{ gridColumnStart: i === 0 ? offset + 1 : undefined }}
            aria-label={formatLongDate(date) + ". " + label} title={label}
            aria-pressed={date === anchor} tabIndex={date === anchor ? 0 : -1}
            onClick={() => select(date)}
            onKeyDown={event => {
              const target = calendarKeyDate(date, event.key, event.shiftKey);
              if (!target || target > today) return;
              event.preventDefault();
              select(target);
              requestAnimationFrame(() => buttons.current.get(target)?.focus());
            }}
            className={cn("relative h-10 rounded-md text-sm tabular-nums enabled:hover:brightness-125 disabled:opacity-30 sm:h-12",
              day ? colors[level] : "bg-canvas text-muted", date === anchor && "ring-2 ring-fg")}>
            {i + 1}
            {day && <span aria-hidden="true" className="absolute inset-x-0 bottom-1 mx-auto size-1 rounded-full bg-current" />}
          </button>;
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1 text-xs text-muted">
        Purchases · less
        {colors.slice(1).map(color => <span key={color} aria-hidden="true" className={cn("size-3 rounded-sm", color)} />)}
        more <span className="ml-auto">• Recorded day</span>
      </div>
    </div>
    <div className="min-w-0">
      <div aria-live="polite">
        <h3 className="text-sm text-muted">{formatLongDate(anchor)}</h3>
        {rows.length ? <p className="mt-1 text-xl font-semibold tabular-nums">{dollars(net)} net spending</p> :
          <p className="mt-2 text-sm text-muted">No transactions recorded on this date.</p>}
      </div>
      <ul className="mt-2 max-h-64 overflow-y-auto">{rows.map(row => <TransactionLine key={row.id} row={row} />)}</ul>
      <Button variant="ghost" size="sm" className="mt-3" onClick={() => openDay(anchor)}>Open day in Transactions</Button>
    </div>
  </Card>;
}
