import { addDays, daysBetween, parseISODate } from "@/lib/dates";
import type { Balance, Ledger, SavingsGoal, ScheduledItem } from "./model";
import { moveMonth } from "./statistics";

export function latestBalances(balances: Balance[], today: string) {
  const latest = new Map<string, Balance>();
  for (const balance of balances) {
    const previous = latest.get(balance.account);
    if (balance.day <= today && (!previous || previous.day < balance.day)) latest.set(balance.account, balance);
  }
  return latest;
}

export interface Occurrence { item: ScheduledItem; day: string }

// Anchor every occurrence to the original date so January 31 resumes on March 31.
function occurrence(item: ScheduledItem, index: number) {
  if (index === 0) return item.first_day;
  if (item.frequency === "once") return null;
  if (item.frequency === "weekly") return addDays(item.first_day, 7 * index);
  return moveMonth(item.first_day, index * (item.frequency === "yearly" ? 12 : 1));
}

export function upcoming(items: ScheduledItem[], today: string, end: string) {
  const events: Occurrence[] = [];
  for (const item of items) {
    // An outstanding bill blocks a forecast until reviewed. Past income is never projected.
    const cutoff = item.kind === "income" && (!item.settled_through || item.settled_through < today)
      ? addDays(today, -1) : item.settled_through;
    let index = 0;
    if (cutoff && item.first_day < cutoff) {
      const from = parseISODate(item.first_day), through = parseISODate(cutoff);
      const years = through.getFullYear() - from.getFullYear();
      if (item.frequency === "monthly") index = years * 12 + through.getMonth() - from.getMonth();
      if (item.frequency === "yearly") index = years;
      if (item.frequency === "weekly") index = Math.floor(daysBetween(item.first_day, cutoff) / 7);
    }
    for (;; index++) {
      const day = occurrence(item, index);
      if (!day || day > end || (item.last_day && day > item.last_day)) break;
      if (cutoff && day <= cutoff) continue;
      events.push({ item, day });
      if (day < today) break;
    }
  }
  return events.sort((a, b) => a.day.localeCompare(b.day) || a.item.kind.localeCompare(b.item.kind));
}

export function goalOrder(goals: SavingsGoal[]) {
  return [...goals].sort((a, b) => a.priority - b.priority || a.target_day.localeCompare(b.target_day) || a.id.localeCompare(b.id));
}

export function contributionPlan(goals: SavingsGoal[], available: number) {
  let left = Math.max(0, available);
  return goalOrder(goals).map(goal => {
    const suggestion = Math.min(left, goal.target_cents - goal.allocated_cents);
    left -= suggestion;
    return { goal, suggestion };
  });
}

export function completion(goal: SavingsGoal, today: string) {
  const remaining = goal.target_cents - goal.allocated_cents;
  if (remaining === 0) return "Fully funded";
  if (!goal.monthly_cents) return "Set a monthly pace for an estimate";
  const months = Math.ceil(remaining / goal.monthly_cents);
  return months > 1200 ? "Over 100 years at this pace" : moveMonth(today, months);
}

export function forecast(ledger: Ledger, today: string, purchase = 0, includeExpected = false) {
  const { plan, balances, goals, schedule } = ledger;
  if (!plan) return { issue: "Choose your accounts, spending estimate and end date to see a forecast." } as const;
  const days = daysBetween(today, plan.end_day) + 1;
  if (days < 1 || days > 731) return { issue: "Choose an end date from today through the next 730 days." } as const;
  const latest = latestBalances(balances, today);
  const accounts = [...new Set(plan.accounts)];
  const selected = accounts.map(account => latest.get(account)).filter((b): b is Balance => !!b);
  if (!selected.length || selected.length !== accounts.length) return { issue: "Record a balance for each selected account." } as const;
  const events = upcoming(schedule, today, plan.end_day);
  if (events.some(event => event.day < today)) return { issue: "Review overdue bills in Budget before using this forecast." } as const;
  const opening = selected.reduce((total, b) => total + b.cents, 0);
  const reserved = goals.reduce((total, goal) => total + goal.allocated_cents, 0);
  let remaining = opening - reserved - plan.buffer_cents - purchase;
  let lowest = remaining;
  let shortfall = remaining < 0 ? today : null;
  let bills = 0, income = 0, cursor = 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(today, i);
    remaining -= plan.daily_cents;
    let receipts = 0;
    while (cursor < events.length && events[cursor].day === day) {
      const { item } = events[cursor++];
      if (item.kind === "bill") {
        bills += item.cents;
        remaining -= item.cents;
      } else if (includeExpected) receipts += item.cents;
    }
    // A payment due today must be covered before an expected deposit later that day.
    lowest = Math.min(lowest, remaining);
    if (remaining < 0 && !shortfall) shortfall = day;
    remaining += receipts;
    income += receipts;
  }
  return {
    issue: null, opening, reserved, bills, income, remaining, lowest, shortfall,
    days, dailyTotal: days * plan.daily_cents, selected,
    suggestions: contributionPlan(goals, lowest),
    estimated: selected.some(b => b.basis === "estimated" || b.day !== today),
  } as const;
}
