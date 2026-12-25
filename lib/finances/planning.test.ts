import { expect, it } from "vitest";
import type { Ledger, SavingsGoal, ScheduledItem } from "./model";
import { completion, contributionPlan, forecast, upcoming } from "./planning";

const today = "2040-01-31";
const goal: SavingsGoal = {
  id: "stand", name: "Display stand", priority: 2, target_cents: 2400,
  allocated_cents: 400, monthly_cents: 1000, target_day: "2040-09-11",
};
const bill: ScheduledItem = {
  id: "event", name: "Studio", kind: "bill", cents: 820, first_day: today,
  frequency: "monthly", last_day: null, settled_through: null,
};
const ledger: Ledger = {
  transactions: [], rules: [], imports: [], budgets: [],
  plan: { accounts: ["Studio"], end_day: "2040-02-02", daily_cents: 120, buffer_cents: 80 },
  goals: [goal], schedule: [bill],
  balances: [
    { account: "Studio", day: today, basis: "confirmed", cents: 2400 },
    { account: "Studio", day: "2040-01-30", basis: "confirmed", cents: 3900 },
    { account: "Studio", day: "2040-02-05", basis: "estimated", cents: 4200 },
    { account: "Other account", day: today, basis: "confirmed", cents: 5200 },
  ],
};
it("reserves each bucket once, selecting the newest eligible snapshot per included account", () => {
  const duplicate = { ...ledger.plan!, accounts: ["Studio", "Studio"] };
  const result = forecast({ ...ledger, plan: duplicate }, today);
  expect(result).toMatchObject({
    opening: 2400, reserved: 400, days: 3, dailyTotal: 360, bills: 820,
    lowest: 740, remaining: 740, estimated: false, shortfall: null,
  });
  expect(result.suggestions?.[0].suggestion).toBe(740);
});
it("keeps expected income optional and exposes a shortfall even with a positive ending balance", () => {
  const income: ScheduledItem = { ...bill, kind: "income", id: "show", cents: 2250, first_day: "2040-02-01", frequency: "once" };
  const scenario = { ...ledger, schedule: [income, bill] };
  expect(forecast(scenario, today).income).toBe(0);
  const before = structuredClone(scenario);
  expect(forecast(scenario, today, 900, true)).toMatchObject({
    lowest: -40, shortfall: "2040-02-01", remaining: 2090, income: 2250,
  });
  expect(scenario).toEqual(before);
});
it("handles month ends, leap years and settled dates without losing the original schedule", () => {
  expect(upcoming([bill], today, "2040-03-31").map(e => e.day)).toEqual([today, "2040-02-29", "2040-03-31"]);
  const settled = { ...bill, settled_through: "2040-02-29", last_day: "2040-03-31" };
  expect(upcoming([settled], "2040-03-01", "2040-06-15").map(e => e.day)).toEqual(["2040-03-31"]);
  expect(upcoming([{ ...bill, first_day: "2040-02-29", frequency: "yearly" }], today, "2041-03-01").map(e => e.day))
    .toEqual(["2040-02-29", "2041-02-28"]);
  expect(upcoming([{ ...bill, frequency: "weekly" }], today, "2040-02-14")).toHaveLength(3);
});
it("requires reconciliation of overdue bills and ignores past expected payments", () => {
  expect(forecast(ledger, "2040-02-01").issue).toMatch(/overdue/);
  const old = { ...bill, first_day: "2040-01-29", kind: "income" as const };
  expect(forecast({ ...ledger, schedule: [old] }, today, 0, true).income).toBe(0);
});
it("distinguishes missing, stale and estimated snapshots and a depleted reserve", () => {
  expect(forecast({ ...ledger, balances: [] }, today).issue).toMatch(/balance/);
  expect(forecast({ ...ledger, plan: null }, today).issue).toMatch(/accounts/);
  expect(forecast({ ...ledger, balances: ledger.balances.slice(1) }, today).estimated).toBe(true);
  const estimate = { ...ledger.balances[0], basis: "estimated" as const, cents: 220 };
  const result = forecast({ ...ledger, balances: [estimate] }, today);
  expect(result).toMatchObject({ shortfall: today, estimated: true });
  expect(result.suggestions?.[0].suggestion).toBe(0);
});
it("distributes a finite surplus in order, respecting caps and target dates", () => {
  const first = { ...goal, id: "priority", priority: 1, target_cents: 510 };
  const second = { ...goal, id: "soon", target_day: "2040-02-01" };
  expect(contributionPlan([goal, second, first], 480).map(item => [item.goal.id, item.suggestion]))
    .toEqual([["priority", 110], ["soon", 370], ["stand", 0]]);
  expect(completion(goal, today)).toBe("2040-03-31");
  expect(completion({ ...goal, monthly_cents: 0 }, today)).toMatch(/monthly pace/);
  expect(completion({ ...goal, allocated_cents: 2400 }, today)).toBe("Fully funded");
});
