import { expect, it } from "vitest";
import { previewCSV } from "./csv";
import { totals } from "./model";
import { reviewSheet, type SheetContext } from "./sheets";

const header = ["Date", "Merchant", "Amount", "Category", "Type", "Notes", "Email ID"];
const row = ["3/6/2040", "Studio  North", "$7.31", "Uncategorized", "purchase", "Print stock", "fictional"];
const context: SheetContext = {
  transactions: [],
  rules: [{ match_key: "studio north", merchant: "North", category: "Supplies" }],
};

it("parses formatted sheet values, applies merchant rules and keeps explicit categories", () => {
  const other = [...row];
  other[3] = "Gifts";
  other[6] = "second";
  const preview = reviewSheet([header, row, [], other, row], context);
  expect(preview.duplicates).toBe(1);
  expect(preview.entries).toMatchObject([
    { day: "2040-03-06", merchant: "North", category: "Supplies", cents: 731 },
    { category: "Gifts", email_id: "second" },
  ]);
  const history = { ...context, transactions: preview.entries.map(t => ({ ...t, category: "Edited locally" })) };
  const earlier = ["2040-01-02", "Bookshop", "3", "", "Expense", "", "backfill"];
  const repeat = reviewSheet([header, earlier, other, row], history);
  expect(repeat.duplicates).toBe(2);
  expect(repeat.entries.map(t => t.email_id)).toEqual(["backfill"]);
});
it("reads abbreviated and full month names and deduplicates across display formats", () => {
  const dates = ["Mar 6, 2040", "March 06, 2040", "MAR\u00a06, 2040", "Feb 29, 2040", "Dec 31, 2040"];
  const values = [header, ...dates.map((date, i) => [date, ...row.slice(1, 6), "sample-" + i])];
  const preview = reviewSheet(values, context);
  expect(preview.issues).toEqual([]);
  expect(preview.entries.map(entry => entry.day)).toEqual([
    "2040-03-06", "2040-03-06", "2040-03-06", "2040-02-29", "2040-12-31",
  ]);
  const repeat = reviewSheet([header, [...row.slice(0, 6), "sample-0"]], { ...context, transactions: preview.entries });
  expect(repeat.duplicates).toBe(1);
  expect(repeat.conflicts).toEqual([]);
});
it("accepts a quoted month-name date in the CSV fallback", () => {
  const csv = [header.join(","), ['"September 7, 2040"', ...row.slice(1)].join(",")].join("\n");
  const preview = previewCSV(csv, [], new Set());
  expect(preview.issues).toEqual([]);
  expect(preview.entries[0].day).toBe("2040-09-07");
});
it("keeps impossible dates, unknown months and malformed years out of the import", () => {
  const invalid = ["Feb 29, 2041", "April 31, 2040", "Mars 6, 2040", "Mar 6, 40", "Mar 6, 2040 extra"];
  const result = reviewSheet([header, ...invalid.map(date => [date, ...row.slice(1)])], context);
  expect(result.entries).toEqual([]);
  expect(result.issues).toHaveLength(invalid.length);
});
it("distinguishes blank from unfamiliar types without guessing from amount signs", () => {
  const values = [" ", "unfamiliar label", "unfamiliar label"].map((type, i) =>
    ["Mar 6, 2040", "Studio North", i === 1 ? "-1.01" : "1.01", "", type, "", "demo-" + i]);
  const result = reviewSheet([header, ...values], context);
  expect(result.entries).toEqual([]);
  expect(result.issues).toHaveLength(3);
  expect(result.issues[0]).toMatch(/Row 2 .*Missing transaction type/);
  expect(result.issues[1]).toMatch(/Row 3 .*Unknown transaction type/);
  expect(result.issues.join(" ")).not.toContain("unfamiliar label");
});
it("preserves known types, transfers and withdrawals across Sheets and CSV", () => {
  const labels = ["Expense", "purchase", "Debit", "Refund", "Income", "Internal   Transfer", "Transfer", "Cash withdrawal", "Withdrawal"];
  const values = labels.map((label, i) => ["3/6/2040", "Studio North", "1.01", "", label, "", "studio-" + i]);
  const expected = ["expense", "expense", "expense", "refund", "income", "transfer", "transfer", "withdrawal", "withdrawal"];
  const sheet = reviewSheet([header, ...values], context);
  expect(sheet.entries.map(entry => entry.kind)).toEqual(expected);
  const csv = previewCSV([header, ...values].map(fields => fields.join(",")).join("\n"), context.rules, new Set());
  expect(csv.entries).toEqual(sheet.entries);
});
it("counts debit card purchases once and excludes ATM withdrawals from spending", () => {
  const values = [
    ["Apr 3, 2040", "Art Shop", "-$4.15", "", "Debit Card Purchase", "", "demo-shop"],
    ["Apr 3, 2040", "Studio ATM", "$20.00", "", "ATM Withdrawal", "", "demo-atm"],
  ];
  const sheet = reviewSheet([header, ...values], context);
  expect(sheet.issues).toEqual([]);
  expect(sheet.entries.map(entry => entry.kind)).toEqual(["expense", "withdrawal"]);
  expect(totals(sheet.entries)).toEqual({ expenses: 415, netSpending: 415, refunds: 0, income: 0 });
  const csv = previewCSV([header.join(","), ...values.map(([date, ...rest]) =>
    ['"' + date + '"', ...rest].join(","))].join("\n"), [], new Set());
  expect(csv.entries).toEqual(sheet.entries);
  const retry = reviewSheet([header, ...values.map(fields => {
    const copy = [...fields];
    copy[4] = copy[4].toLowerCase().replaceAll(" ", "   ");
    return copy;
  })], { ...context, transactions: sheet.entries });
  expect(retry).toMatchObject({ entries: [], duplicates: 2, conflicts: [], issues: [] });
});
it("quarantines conflicting rows and identifies incomplete cells by sheet row number", () => {
  const changed = [...row];
  changed[2] = "1.12";
  const result = reviewSheet([header, row, changed, [], row.slice(0, 5)], context);
  expect(result.conflicts).toEqual([2, 3]);
  expect(result.entries).toEqual([]);
  expect(result.issues[0]).toMatch(/Row 5 .*Email ID/);
  const transactions = reviewSheet([header, row], context).entries;
  const existing = reviewSheet([header, changed], { ...context, transactions });
  expect(existing.conflicts).toEqual([2]);
  expect(existing.entries).toHaveLength(0);
});
it("rejects header drift and batches history without losing rows", () => {
  expect(() => reviewSheet([header.slice(1), row], context)).toThrow(/headers/);
  const values = [header, ...Array.from({ length: 502 }, (_, i) => [...row.slice(0, 6), String(i)])];
  const first = reviewSheet(values, context);
  expect(first.entries).toHaveLength(500);
  expect(first.pending).toBe(2);
  const last = reviewSheet(values, { ...context, transactions: first.entries });
  expect(last.entries.map(t => t.email_id)).toEqual(["500", "501"]);
  expect(last.pending).toBe(0);
});
