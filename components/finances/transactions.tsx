import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { previewCSV, type Preview } from "@/lib/finances/csv";
import { allocations, dollars, key, parseCents, type Ledger, type Transaction } from "@/lib/finances/model";
import { Choice, EntryForm, RuleForm, TextField, type Controls } from "./forms";
import { SheetSync } from "./sheet-sync";
import { categorySuggestions } from "@/lib/finances/category-suggestions";

export function TransactionLine({ row, action }: {
  row: Transaction;
  action?: React.ReactNode
}) {
  return <li className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-3 last:border-0">
    <div className="min-w-0 flex-1">
      <p className="break-words font-medium">{row.merchant}</p>
      <p className="break-words text-xs text-muted">{row.day} · {row.kind} · {allocations(row).map(p => p.category + (row.splits.length ? " " + dollars(p.cents) : "")).join(" / ")}</p>
      {row.notes && <p className="whitespace-pre-wrap break-words text-sm text-subtle">{row.notes}</p>}
    </div>
    <span className="tabular-nums">{dollars(row.cents)}</span>
    {action}
  </li>;
}

function CSVImport({ ledger, repo, save }: Controls & {
  ledger: Ledger
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  return <details className="rounded-xl border border-line p-4">
    <summary className="cursor-pointer font-medium">Import CSV</summary>
    <p className="my-3 text-sm text-muted">Choose a Transactions export to preview. Email IDs protect previously imported rows. Amounts use USD and the Type column sets their direction.</p>
    <TextField
      label="CSV file"
      type="file"
      accept=".csv,text/csv"
      disabled={reading}
      onChange={async e => {
        const file = e.target.files?.[0];
        e.target.value = "";
        setPreview(null);
        setError("");
        if (!file) return;
        setReading(true);
        try {
          if (file.size > 2_000_000) throw new Error("Choose a CSV under 2 MB.");
          setPreview(previewCSV(await file.text(), ledger.rules, new Set(ledger.transactions.flatMap(t => t.email_id ? [t.email_id] : []))));
        } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not read the file."); }
        finally { setReading(false); }
      }} />
    {reading && <p role="status">Reading file…</p>}
    {error && <p role="alert">{error}</p>}
    {preview && <div className="mt-3 space-y-3">
      <p>{preview.entries.length} ready · {preview.duplicates} already seen · {preview.issues.length} need review</p>
      {!!preview.issues.length && <details>
        <summary>Review skipped records</summary>
        <ul>{preview.issues.map(s => <li key={s} className="text-sm">{s}</li>)}</ul>
      </details>}
      {!!preview.entries.length && <details>
        <summary>View ready records</summary>
        <ul className="max-h-64 overflow-auto">
          {preview.entries.map(t => <li key={t.email_id} className="break-words py-1 text-sm">{t.day} · {t.merchant} · {t.kind} · {dollars(t.cents)} · {t.category ?? "Uncategorized"}</li>)}
        </ul>
      </details>}
      <Button
        variant="primary"
        disabled={!preview.entries.length}
        onClick={async () => {
          if (await save(async () => {
            const count = await repo.importCSV(preview.entries);
            return `Imported ${count} transactions. ${preview.entries.length - count} additional duplicates skipped.`;
          })) setPreview(null);
        }}>Import ready records</Button>
    </div>}
    <p className="mt-3 text-xs text-subtle">Last completed CSV import · {ledger.imports[0] ? new Date(ledger.imports[0].completed_at).toLocaleString() : "None yet"}</p>
  </details>;
}

export function Transactions({ ledger, today, repo, save, initialDay }: Controls & {
  ledger: Ledger;
  today: string;
  initialDay: string
}) {
  const [editor, setEditor] = useState<Transaction | "new" | null>(null);
  const [search, setSearch] = useState(""), [category, setCategory] = useState("");
  const [start, setStart] = useState(initialDay), [end, setEnd] = useState(initialDay);
  const [minimum, setMinimum] = useState(""), [maximum, setMaximum] = useState("");
  const [review, setReview] = useState(false), [bulk, setBulk] = useState("");
  const [selected, setSelected] = useState<string[]>([]), [limit, setLimit] = useState(40);
  const controls = { repo, save };
  let low = 0, high = Infinity, warning = "";
  try {
    if (minimum) low = parseCents(minimum);
    if (maximum) high = parseCents(maximum);
  }
  catch { warning = "Enter valid USD amounts."; }
  if ((end && start > end) || low > high) warning = "Check the filter range.";
  const rows = ledger.transactions.filter(t => !warning && (!review || (!t.category && !t.splits.length)) &&
    (!start || t.day >= start) && (!end || t.day <= end) && t.cents >= low && t.cents <= high &&
    key([t.raw_merchant, t.merchant, t.notes].join(" ")).includes(key(search)) &&
    (!category || allocations(t).some(p => key(p.category) === key(category))));
  const visible = rows.slice(0, limit);
  const suggestions = review ? categorySuggestions(ledger.transactions, ledger.rules, visible) : [];
  const chosen = visible.filter(t => selected.includes(t.id)).map(t => t.id);
  const reviewCount = ledger.transactions.filter(t => !t.category && !t.splits.length).length;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-semibold">Transactions</h2>
      <Button variant="primary" onClick={() => setEditor("new")}>Add transaction</Button>
    </div>
    {editor && <Card>
      <CardHeader title={editor === "new" ? "New transaction" : "Edit transaction"} />
      <EntryForm
        key={editor === "new" ? "new" : editor.id}
        {...controls}
        today={today}
        rules={ledger.rules}
        initial={editor === "new" ? undefined : editor}
        close={() => setEditor(null)} />
    </Card>}
    <SheetSync {...controls} />
    <CSVImport {...controls} ledger={ledger} />
    <details className="rounded-xl border border-line p-4">
      <summary className="cursor-pointer font-medium">Merchant rules · {ledger.rules.length}</summary>
      <p className="my-3 text-sm text-muted">Rules normalize the merchant on new entries and fill blank categories. An explicit category takes priority.</p>
      <RuleForm {...controls} />
      {ledger.rules.map(r => <details key={r.match_key} className="mt-3">
        <summary className="cursor-pointer break-words">{r.match_key} → {r.merchant} · {r.category}</summary>
        <RuleForm rule={r} {...controls} />
      </details>)}
    </details>
    <Card>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Search merchant or notes" type="search" value={search} onChange={e => setSearch(e.target.value)} />
        <Choice
          label="Queue"
          value={review ? "review" : "all"}
          onChange={e => {
            setReview(e.target.value === "review");
            setSelected([]);
          }}>
          <option value="all">All transactions</option>
          <option value="review">Uncategorized ({reviewCount})</option>
        </Choice>
      </div>
      <details className="my-3">
        <summary className="cursor-pointer text-sm text-accent-strong">Date, category and amount filters</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <TextField label="From date" type="date" value={start} onChange={e => setStart(e.target.value)} />
          <TextField label="Through date" type="date" value={end} onChange={e => setEnd(e.target.value)} />
          <TextField label="Category" list="finance-categories" value={category} onChange={e => setCategory(e.target.value)} />
          <TextField label="Minimum amount" inputMode="decimal" value={minimum} onChange={e => setMinimum(e.target.value)} />
          <TextField label="Maximum amount" inputMode="decimal" value={maximum} onChange={e => setMaximum(e.target.value)} />
        </div>
      </details>
      {warning && <p role="alert">{warning}</p>}
      {!!suggestions.length && <details className="mb-3 rounded-lg bg-raised p-3 text-sm">
        <summary className="cursor-pointer font-medium">Suggested categories · {suggestions.length}</summary>
        <p className="my-2 text-xs text-muted">Choose a group to review the selected purchases before applying the category.</p>
        <ul className="max-h-64 divide-y divide-line overflow-auto">
          {suggestions.map(group => <li key={group.merchant} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="min-w-0 break-words">{group.merchant} → {group.category}
              <span className="block text-xs text-muted">{group.reason}</span>
            </span>
            <Button size="sm" onClick={() => {
              setSelected(group.ids);
              setBulk(group.category);
            }}>Review {group.ids.length}</Button>
          </li>)}
        </ul>
      </details>}
      {review && !!visible.length && <div className="flex flex-wrap items-end gap-2 border-y border-line py-3">
        <Button onClick={() => setSelected(visible.slice(0, 40).map(t => t.id))}>Select first {Math.min(40, visible.length)}</Button>
        <TextField
          label="Assign category"
          value={bulk}
          list="finance-categories"
          maxLength={80}
          onChange={e => setBulk(e.target.value)} />
        <Button
          disabled={!chosen.length || !bulk.trim()}
          onClick={async () => {
            if (await save(async () => `Categorized ${await repo.bulkCategory(chosen, bulk.trim())} transactions.`)) setSelected([]);
          }}>Apply to {chosen.length}</Button>
      </div>}
      <p className="mt-3 text-xs text-subtle">{rows.length} matching transactions</p>
      <ul>
        {visible.map(t => <TransactionLine
          key={t.id}
          row={t}
          action={<>
            {review && <input
              type="checkbox"
              aria-label={`Select ${t.merchant} on ${t.day}`}
              checked={selected.includes(t.id)}
              disabled={!selected.includes(t.id) && chosen.length >= 40}
              onChange={e => setSelected(e.target.checked ? [...chosen, t.id] : chosen.filter(id => id !== t.id))} />}
            <Button
              size="sm"
              aria-label={`Edit ${t.merchant} on ${t.day}`}
              onClick={() => {
                setEditor(t);
                window.scrollTo({ top: 0 });
              }}>Edit</Button></>} />)}
      </ul>
      {visible.length < rows.length && <Button onClick={() => setLimit(limit + 40)}>Show more</Button>}
    </Card>
  </div>;
}
