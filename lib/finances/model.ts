export const kinds = ["expense", "income", "refund", "transfer", "withdrawal"] as const;
export type Kind = typeof kinds[number];
export interface Split {
  category: string;
  cents: number
}

export interface Entry {
  day: string;
  raw_merchant: string;
  merchant: string;
  kind: Kind;
  cents: number;
  category: string | null;
  splits: Split[];
  notes: string;
  email_id: string | null;
}

export interface Transaction extends Entry {
  id: string
}

export interface Rule {
  match_key: string;
  merchant: string;
  category: string
}

export interface Budget {
  id: string;
  category: string;
  start_day: string;
  end_day: string;
  limit_cents: number | null;
  cost_type: "fixed" | "variable";
}

export interface Balance {
  account: string;
  day: string;
  cents: number;
  basis: "confirmed" | "estimated"
}

export interface Receipt {
  id: string;
  completed_at: string;
  added: number;
  skipped_duplicates: number
}

export interface SavingsGoal {
  id: string;
  name: string;
  target_cents: number;
  allocated_cents: number;
  monthly_cents: number;
  target_day: string;
  priority: number;
}

export interface ScheduledItem {
  id: string;
  name: string;
  kind: "bill" | "income";
  cents: number;
  first_day: string;
  last_day: string | null;
  frequency: "once" | "weekly" | "monthly" | "yearly";
  settled_through: string | null;
}

export interface SpendingPlan {
  end_day: string;
  accounts: string[];
  daily_cents: number;
  buffer_cents: number;
}

export interface Ledger {
  planningUnavailable?: boolean;
  goals: SavingsGoal[];
  schedule: ScheduledItem[];
  plan: SpendingPlan | null;
  transactions: Transaction[];
  rules: Rule[];
  budgets: Budget[];
  balances: Balance[];
  imports: Receipt[];
}

export function parseCents(input: string, signed = false): number {
  const raw = input.trim();
  if (!/^-?\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw))
    throw new Error("Enter a dollar amount with at most two decimal places.");
  const [whole, fraction = ""] = raw.replace(/[-$,]/g, "").split(".");
  const value = Number(whole + fraction.padEnd(2, "0")) * (raw.startsWith("-") ? -1 : 1);
  if ((!signed && value < 0) || Math.abs(value) > 2147483647) throw new Error("Amount is outside the supported range.");
  return value;
}

export function decimal(cents: number) {
  return (cents < 0 ? "-" : "") + Math.floor(Math.abs(cents) / 100) + "." + String(Math.abs(cents) % 100).padStart(2, "0");
}

export const dollars = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
export const key = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
export function categorize(raw: string, category: string, rules: Rule[]) {
  const rule = rules.find(r => r.match_key === key(raw));
  const named = category.trim();
  return {
    raw_merchant: raw.trim(),
    merchant: rule?.merchant ?? raw.trim(),
    category: (key(named) === "uncategorized" ? "" : named) || rule?.category || null
  };
}

export function validDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith("0000")) return false;
  const date = new Date(day + "T12:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === day;
}

export function allocations(t: Entry) {
  return t.splits.length ? t.splits : [{ category: t.category ?? "Uncategorized", cents: t.cents }];
}

export function totals(entries: Entry[]) {
  let income = 0, expenses = 0, refunds = 0;
  for (const t of entries) {
    if (t.kind === "income") income += t.cents;
    if (t.kind === "expense") expenses += t.cents;
    if (t.kind === "refund") refunds += t.cents;
  }
  return { income, expenses, refunds, netSpending: expenses - refunds };
}

export function budgetUsed(b: Budget, entries: Entry[]) {
  let cents = 0;
  for (const t of entries) {
    if (t.day < b.start_day || t.day > b.end_day || (t.kind !== "expense" && t.kind !== "refund")) continue;
    for (const part of allocations(t)) if (key(part.category) === key(b.category))
      cents += t.kind === "expense" ? part.cents : -part.cents;
  }
  return cents;
}

export function periodEnd(day: string, months: number) {
  const [year, month] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 0, 12)).toISOString().slice(0, 10);
}
