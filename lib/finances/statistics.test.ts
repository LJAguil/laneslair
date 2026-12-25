import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FinanceStatistics } from "@/components/finances/statistics";
import { breakdown, comparisons, moveMonth, periodRange, recurring, report, summarize, trend } from "./statistics";
import { type Ledger, type Transaction } from "./model";

function purchase(day: string, changes: Partial<Transaction> = {}): Transaction {
  return {
    id: day, merchant: "Craft Studio", raw_merchant: "Craft Studio 002",
    day, category: "Materials", kind: "expense", cents: 1342,
    notes: "", email_id: null, splits: [], ...changes,
  };
}

const today = "2040-03-08";
const ledger: Ledger = {
  goals: [], schedule: [], plan: null,
  rules: [], imports: [], budgets: [],
  balances: [
    { day: "2038-12-01", account: "Test studio", basis: "confirmed", cents: 225 },
    { day: "2040-03-02", account: "Test studio", basis: "estimated", cents: 420 },
  ],
  transactions: [purchase("2040-03-15"), purchase("2040-03-03"), purchase("2040-02-29"), purchase("2039-02-01")],
};

it("uses inclusive week boundaries, leap days and partial periods", () => {
  expect(periodRange("Week", "2040-01-01", today, "")).toEqual({ start: "2039-12-26", end: "2040-01-01" });
  expect(periodRange("Month", "2040-02-17", today, "").end).toBe("2040-02-29");
  expect(periodRange("Year", today, today, "").end).toBe(today);
  expect(moveMonth("2040-02-29", -12)).toBe("2039-02-28");
  expect(moveMonth("2040-03-31", -1)).toBe("2040-02-29");
  expect(report(ledger, "Day", "2040-02-29", today).rows).toHaveLength(1);
});
it("excludes future activity and preserves the distinction between snapshots and flow", () => {
  const all = report(ledger, "All time", today, today);
  expect(all.range).toEqual({ start: "2038-12-01", end: today });
  expect(all.rows).toHaveLength(3);
  expect(all.summary.flow).toBe(-4026);
  expect(all.balances.map(b => b.basis)).toEqual(["estimated", "confirmed"]);
  expect(report(ledger, "Month", today, today).balances).toHaveLength(1);
});
it("uses distinct represented dates for averages and excludes internal movement", () => {
  const rows = [
    purchase("2040-01-01", { cents: 111 }),
    purchase("2040-01-01", { kind: "refund", cents: 159 }),
    purchase("2040-01-03", { kind: "transfer" }),
    purchase("2040-03-02", { kind: "income", cents: 862 }),
    purchase("2040-03-02", { kind: "withdrawal" }),
  ];
  expect(summarize(rows)).toMatchObject({ days: 3, months: 2, daily: -16, monthly: -24, netSpending: -48, flow: 910 });
  expect(summarize([])).toMatchObject({ daily: null, monthly: null });
  expect(trend(rows, "Year").map(t => [t.label, t.flow])).toEqual([["2040-01", 48], ["2040-03", 862]]);
});
it("attributes only the matching share of a split, including repeated categories and refunds", () => {
  const rows = [
    purchase("2040-01-01", { category: null, splits: [
      { category: "Ink", cents: 110 }, { category: "ink", cents: 32 }, { category: "Paper", cents: 1200 },
    ] }),
    purchase("2040-01-02", { merchant: "CRAFT  studio", category: "Ink", kind: "refund", cents: 100 }),
    purchase("2040-01-03", { category: null, kind: "income" }),
  ];
  const groups = breakdown(rows, "category");
  expect(groups.map(g => [g.name, g.cents])).toEqual([["Paper", 1200], ["Ink", 42]]);
  expect(groups[1].rows).toHaveLength(2);
  expect(groups[1].amounts.get("2040-01-01")).toBe(142);
  expect(breakdown(rows, "merchant").map(g => g.cents)).toEqual([1242]);
  expect(breakdown(rows, "purpose", new Map([["ink", "Essential"]])).map(g => [g.name, g.cents]))
    .toEqual([["Unclassified", 1200], ["Essential", 42]]);
});
it("uses matching elapsed dates for partial months and distinguishes missing history", () => {
  const partial = comparisons(ledger.transactions, today, today);
  expect(partial.map(c => c.end)).toEqual(["2040-03-08", "2040-02-08", "2039-03-08"]);
  expect(partial.map(c => c.spending)).toEqual([1342, null, null]);
  expect(comparisons(ledger.transactions, "2040-02-01", today).map(c => c.end))
    .toEqual(["2040-02-29", "2040-01-31", "2039-02-28"]);
});
it("requires three regularly spaced charges and counts only charges in the requested range", () => {
  const rows = ["2040-01-31", "2040-02-29", "2040-03-31"].map(day => purchase(day));
  const range = { start: "2040-03-01", end: "2040-03-31" };
  expect(recurring(rows, range)[0]).toMatchObject({ cadence: "Monthly", rows: [rows[2]] });
  expect(recurring(rows, { ...range, end: today })).toEqual([]);
  expect(recurring([...rows.slice(0, 2), purchase("2040-03-31", { cents: 33 })], range)).toEqual([]);
  expect(recurring([...rows.slice(0, 2), purchase("2040-03-05")], range)).toEqual([]);
});
it("renders accessible period controls and distinct labels for no records and recorded days", () => {
  const html = renderToStaticMarkup(createElement(FinanceStatistics, { ledger, today, openDay: () => {} }));
  expect(html).toContain('aria-label="Report period"');
  expect(html).toContain("March 3, 2040. $13.42 purchases, 1 record");
  expect(html).toContain("March 8, 2040. No records");
  expect(html).toContain("Open day in Transactions");
  expect(html).not.toContain("Craft Studio 002");
});
