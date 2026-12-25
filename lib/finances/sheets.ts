import { previewRows, type Preview } from "./csv";
import { key, type Entry, type Rule } from "./model";

export interface SheetPreview extends Preview {
  pending: number;
  conflicts: number[];
}

export interface SheetReview extends SheetPreview { version: string }
export interface SyncReceipt {
  completed_at: string;
  last_success_at: string | null;
  added: number;
  needs_review: number;
  pending: number;
}
export interface SheetStatus { connected: boolean; receipt?: SyncReceipt | null }

type Imported = Pick<Entry, "email_id" | "raw_merchant" | "day" | "kind" | "cents">;
export type SheetContext = { transactions: Imported[]; rules: Rule[] };

function different(a: Imported, b: Imported) {
  return a.day !== b.day || a.kind !== b.kind || a.cents !== b.cents || key(a.raw_merchant) !== key(b.raw_merchant);
}

// Reconcile by immutable message ID, even if earlier rows were reordered or backfilled.
export function reviewSheet(values: string[][], context: SheetContext): SheetPreview {
  const [header, ...rows] = values;
  const required = ["date", "merchant", "amount", "category", "type", "notes", "email id"];
  if (!header || header.length !== required.length || !required.every(name => header.map(key).includes(name))) {
    throw new Error("Check the seven Transactions headers.");
  }
  if (rows.length > 10000) throw new Error("The sheet exceeds this preview’s row limit.");
  const saved = new Map(context.transactions.filter(t => t.email_id).map(t => [t.email_id, t]));
  const incoming = new Map<string, { entry: Entry; row: number }>();
  const conflicts = new Set<number>();
  const result: SheetPreview = { entries: [], duplicates: 0, conflicts: [], issues: [], pending: 0 };
  rows.forEach((row, index) => {
    const number = index + 2;
    const cells = row.map(cell => cell.trim());
    if (!cells.some(Boolean)) return;
    // The Sheets values API omits trailing empty cells.
    while (cells.length < header.length) cells.push("");
    const parsed = previewRows(header, [cells], context.rules, new Set());
    const entry = parsed.entries[0];
    if (!entry?.email_id) {
      result.issues.push(parsed.issues[0].replace(/^Record 1/, "Row " + number));
      return;
    }
    const id = entry.email_id;
    const previous = saved.get(id);
    if (previous) {
      if (different(previous, entry)) conflicts.add(number);
      else result.duplicates++;
      return;
    }
    const match = incoming.get(id);
    if (!match) incoming.set(id, { entry, row: number });
    else if (different(match.entry, entry) || match.entry.notes !== entry.notes || match.entry.category !== entry.category) {
      conflicts.add(match.row);
      conflicts.add(number);
    } else result.duplicates++;
  });
  for (const { entry, row } of incoming.values()) {
    if (conflicts.has(row)) continue;
    if (result.entries.length < 500) result.entries.push(entry);
    else result.pending++;
  }
  result.conflicts = [...conflicts].sort((a, b) => a - b);
  return result;
}
