import { expect, it } from "vitest";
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
