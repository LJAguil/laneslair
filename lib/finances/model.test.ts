import { describe, expect, it } from "vitest";
import { budgetUsed, categorize, decimal, parseCents, periodEnd, totals, type Entry, type Budget } from "./model";
import { previewCSV } from "./csv";
import { categorySuggestions } from "./category-suggestions";

const entry: Entry = {
  day: "2040-02-29",
  raw_merchant: "Fable Market",
  merchant: "Fable Market",
  kind: "expense",
  cents: 319,
  category: "Kitchen",
  splits: [],
  email_id: null,
  notes: ""
};
const budget: Budget = { id: "fiction", category: "Kitchen", cost_type: "variable", start_day: "2040-02-01", end_day: "2040-02-29", limit_cents: 900 };
it("keeps amounts exact and rejects ambiguous, fractional-cent or oversized amounts", () => {
  expect(parseCents("$1,234.07")).toBe(123407);
  expect(decimal(parseCents("-0.05", true))).toBe("-0.05");
  expect(parseCents("0.10") + parseCents("0.20")).toBe(30);
  for (const input of ["", "1.005", "1e4", "-4", "12,34", "Infinity", "21474836.48"]) expect(() => parseCents(input)).toThrow();
});
it("nets refunds, excludes movement and honors split amounts at inclusive calendar boundaries", () => {
  const rows: Entry[] = [{ ...entry, category: null, splits: [{ category: "kitchen", cents: 123 }, { category: "Books", cents: 196 }] },
  { ...entry, kind: "refund", cents: 23 }, { ...entry, kind: "withdrawal" }, { ...entry, kind: "transfer" }, { ...entry, kind: "income", cents: 22 }];
  expect(totals(rows)).toEqual({ income: 22, expenses: 319, refunds: 23, netSpending: 296 });
  expect(budgetUsed(budget, [...rows, { ...entry, day: "2040-03-01" }])).toBe(100);
  expect(periodEnd("2040-02-01", 1)).toBe("2040-02-29");
  expect(periodEnd("2040-11-01", 3)).toBe("2041-01-31");
});
const rule = { match_key: "fable market", merchant: "Fable", category: "Books" };
it("suggests only unambiguous expense history across dates, preferring explicit rules", () => {
  const first = { ...entry, id: "A" };
  const second = { ...entry, id: "B", day: "2040-03-04" };
  const pending = { ...entry, id: "C", raw_merchant: "FABLE  Market", category: null };
  const mixed = [first, { ...second, category: "Snacks" }];
  expect(categorySuggestions([first, second], [], [pending])).toMatchObject([{ category: "Kitchen", ids: ["C"] }]);
  expect(categorySuggestions([first, first], [], [pending])).toEqual([]);
  expect(categorySuggestions(mixed, [], [pending])).toEqual([]);
  expect(categorySuggestions(mixed, [rule], [pending, first, { ...pending, kind: "transfer" }]))
    .toMatchObject([{ category: "Books", ids: ["C"] }]);
  expect(categorySuggestions([first, second, { ...pending, splits: [{ category: "Books", cents: 319 }] }], [], [pending])).toEqual([]);
});
it("keeps the original merchant and prioritizes a manual category", () => {
  expect(categorize(" Fable  Market ", "Art", [rule])).toEqual({ raw_merchant: "Fable  Market", merchant: "Fable", category: "Art" });
  expect(categorize("Fable Market", "UNCATEGORIZED", [rule]).category).toBe("Books");
  expect(categorize("Fable Market East", "", [rule]).category).toBeNull();
});
describe("private CSV preview", () => {
  const header = "Date,Merchant,Amount,Category,Type,Notes,Email ID";
  it("handles BOM, quoted commas, newlines, escaped quotes and US dates", () => {
    const csv = '\uFEFF' + header + '\r\n2/29/2040,Fable Market,"-$1,234.56",Uncategorized,Purchase,"Shelf ""A""\nwest",fable-1';
    const preview = previewCSV(csv, [rule], new Set());
    expect(preview.issues).toEqual([]);
    expect(preview.entries[0]).toMatchObject({ day: "2040-02-29", cents: 123456, kind: "expense", notes: 'Shelf "A"\nwest', category: "Books", merchant: "Fable" });
  });
  it("deduplicates within and across files while retaining separate purchases for distinct IDs", () => {
    const row = "2040-01-12,Story Shop,1.19,,expense,,";
    const preview = previewCSV([header, ...["old", "new", "new", "other"].map(id => row + id)].join("\n"), [], new Set(["old"]));
    expect(preview.duplicates).toBe(2);
    expect(preview.entries.map(t => t.email_id)).toEqual(["new", "other"]);
  });
  it("reports incomplete or ambiguous records without exposing raw content in errors", () => {
    const csv = [header, "2040-01-12,Private Merchant,1.19,,unknown,,id", "2041-02-29,Private Merchant,1,,expense,,id",
      "2040-01-13,,2,,expense,,id", "2040-01-12,Private Merchant,1.19,,expense,,",
      "2040-01-12,Private Merchant,1.119,,expense,,id", "2040-01-12,Private Merchant,1,,expense,,id"].join("\n");
    const result = previewCSV(csv, [], new Set());
    expect(result.issues).toHaveLength(5);
    expect(result.issues.join(" ")).not.toContain("Private Merchant");
    expect(result.entries).toHaveLength(1);
  });
  it("rejects malformed headers or CSV before a batch can be written", () => {
    for (const csv of ["", header + ",Date", header + '\n"unterminated', header + '\n"one"x,two'])
      expect(() => previewCSV(csv, [], new Set())).toThrow();
  });
});
