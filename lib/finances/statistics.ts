import { addDays, daysBetween, parseISODate, toISODate } from "@/lib/dates";
import { allocations, key, totals, type Ledger, type Transaction } from "./model";

export const periods = ["Day", "Week", "Month", "Year", "All time"] as const;
export type Period = typeof periods[number];
export interface Range { start: string; end: string }
export type Purpose = "Essential" | "Discretionary" | "Unclassified";
export type Purposes = Map<string, Purpose>;

export function monthOf(day: string) {
  return day.slice(0, 7) + "-01";
}

export function moveMonth(day: string, offset: number) {
  const month = parseISODate(monthOf(day));
  month.setMonth(month.getMonth() + offset);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  month.setDate(Math.min(parseISODate(day).getDate(), last.getDate()));
  return toISODate(month);
}

export function periodRange(period: Period, anchor: string, today: string, first: string): Range {
  const month = monthOf(anchor);
  const year = anchor.slice(0, 4);
  const monday = addDays(anchor, -((parseISODate(anchor).getDay() + 6) % 7));
  const ranges: Record<Period, Range> = {
    Day: { start: anchor, end: anchor },
    Week: { start: monday, end: addDays(monday, 6) },
    Month: { start: month, end: addDays(moveMonth(month, 1), -1) },
    Year: { start: year + "-01-01", end: year + "-12-31" },
    "All time": { start: first, end: today },
  };
  const range = ranges[period];
  return { start: range.start, end: range.end > today ? today : range.end };
}

export function shiftPeriod(period: Period, anchor: string, direction: number) {
  if (period === "Day") return addDays(anchor, direction);
  if (period === "Week") return addDays(anchor, direction * 7);
  return moveMonth(anchor, direction * (period === "Year" ? 12 : 1));
}

export function inRange(day: string, range: Range) {
  return day >= range.start && day <= range.end;
}

export function summarize(rows: Transaction[]) {
  const result = totals(rows);
  const days = new Set(rows.map(t => t.day)).size;
  const months = new Set(rows.map(t => t.day.slice(0, 7))).size;
  return {
    ...result, days, months,
    flow: result.income - result.netSpending,
    daily: days ? Math.round(result.netSpending / days) : null,
    monthly: months ? Math.round(result.netSpending / months) : null,
  };
}

export interface Breakdown {
  name: string;
  cents: number;
  rows: Transaction[];
  amounts: Map<string, number>;
}

export function breakdown(rows: Transaction[], group: "merchant" | "category" | "purpose", purposes: Purposes = new Map()) {
  const groups = new Map<string, Breakdown>();
  for (const row of rows) {
    if (row.kind !== "expense" && row.kind !== "refund") continue;
    const parts = group === "merchant" ? [{ category: row.merchant, cents: row.cents }] : allocations(row);
    for (const part of parts) {
      const name = group === "purpose" ? purposes.get(key(part.category)) ?? "Unclassified" : part.category;
      const id = key(name);
      const item: Breakdown = groups.get(id) ?? { name, cents: 0, rows: [], amounts: new Map() };
      const amount = row.kind === "expense" ? part.cents : -part.cents;
      if (!item.amounts.has(row.id)) item.rows.push(row);
      item.amounts.set(row.id, (item.amounts.get(row.id) ?? 0) + amount);
      item.cents += amount;
      groups.set(id, item);
    }
  }
  return [...groups.values()].sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
}

export function comparisons(history: Transaction[], anchor: string, today: string) {
  const current = periodRange("Month", anchor, today, anchor);
  const partial = current.end === today && addDays(today, 1).slice(0, 7) === today.slice(0, 7);
  return [0, -1, -12].map(offset => {
    const start = moveMonth(current.start, offset);
    const end = partial ? moveMonth(current.end, offset) : addDays(moveMonth(start, 1), -1);
    const rows = history.filter(t => inRange(t.day, { start, end }));
    return { start, end, rows, spending: rows.length ? totals(rows).netSpending : null };
  });
}

export function trend(rows: Transaction[], period: Period) {
  const groups = new Map<string, Transaction[]>();
  for (const row of rows) {
    const label = period === "Year" || period === "All time" ? row.day.slice(0, 7) : row.day;
    const bucket = groups.get(label) ?? [];
    bucket.push(row);
    groups.set(label, bucket);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([label, items]) => ({ label, rows: items, ...summarize(items) }));
}

// Require three distinct charges, with the same amount and approximately regular intervals.
export function recurring(history: Transaction[], range: Range) {
  const candidates = new Map<string, Transaction[]>();
  for (const t of history) {
    if (t.kind !== "expense" || t.day > range.end) continue;
    const id = JSON.stringify([key(t.merchant), t.cents]);
    const matches = candidates.get(id) ?? [];
    matches.push(t);
    candidates.set(id, matches);
  }
  const results = [];
  for (const [id, matches] of candidates) {
    matches.sort((a, b) => a.day.localeCompare(b.day));
    if (matches.length < 3) continue;
    const tail = matches.slice(-3);
    const gaps = [daysBetween(tail[0].day, tail[1].day), daysBetween(tail[1].day, tail[2].day)];
    const cadence = [
      { label: "Weekly", days: 7, tolerance: 1 },
      { label: "Monthly", days: 30, tolerance: 3 },
      { label: "Annual", days: 365, tolerance: 3 },
    ].find(c => gaps.every(gap => Math.abs(gap - c.days) <= c.tolerance));
    if (!cadence) continue;
    let start = matches.length - 3;
    while (start > 0 && Math.abs(daysBetween(matches[start - 1].day, matches[start].day) - cadence.days) <= cadence.tolerance) start--;
    const rows = matches.slice(start).filter(t => inRange(t.day, range));
    if (rows.length) results.push({ id, cadence: cadence.label, rows, merchant: tail[2].merchant, cents: tail[2].cents });
  }
  return results;
}

export function report(ledger: Ledger, period: Period, anchor: string, today: string) {
  const history = ledger.transactions.filter(t => t.day <= today);
  const first = [...history, ...ledger.balances].reduce((day, item) => item.day < day ? item.day : day, today);
  const range = periodRange(period, anchor, today, first);
  const rows = history.filter(t => inRange(t.day, range));
  const balances = ledger.balances.filter(b => inRange(b.day, range)).sort((a, b) => b.day.localeCompare(a.day));
  const purchases = rows.filter(t => t.kind === "expense").sort((a, b) => b.cents - a.cents);
  return {
    range, rows, balances, history, purchases,
    summary: summarize(rows), categories: breakdown(rows, "category"), merchants: breakdown(rows, "merchant"),
    comparisons: comparisons(history, anchor, today), series: trend(rows, period), recurring: recurring(history, range),
  };
}

export type Report = ReturnType<typeof report>;
