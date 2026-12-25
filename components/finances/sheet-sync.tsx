import { useState } from "react";
import { Button } from "@/components/ui/button";
import { dollars } from "@/lib/finances/model";
import type { SheetReview, SheetStatus } from "@/lib/finances/sheets";
import type { Controls } from "./forms";

export function SheetSync({ repo, save }: Controls) {
  const [status, setStatus] = useState<SheetStatus | null>(null);
  const [review, setReview] = useState<SheetReview | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");

  async function check(preview: boolean) {
    setReading(true);
    setError("");
    setReview(null);
    try {
      const state = await repo.sheetStatus();
      setStatus(state);
      if (preview && state.connected) setReview(await repo.previewSheet());
    } catch {
      setError("Unable to check the sheet. Check your access, connection and Transactions headers.");
    } finally {
      setReading(false);
    }
  }
  const receipt = status?.receipt;
  return <details className="rounded-xl border border-line p-4"
    onToggle={event => { if (event.currentTarget.open && !reading) void check(false); }}>
    <summary className="cursor-pointer font-medium">Google Sheets · Read only</summary>
    <div className="mt-3 space-y-3 text-sm">
      {status?.connected === false && <p className="text-muted">Private sheet setup is pending. You can import a CSV below.</p>}
      {status?.connected && <>
        <p className="text-muted">Last successful sync · {receipt?.last_success_at ? new Date(receipt.last_success_at).toLocaleString() : "None yet"}</p>
        {receipt && (receipt.pending > 0 || receipt.needs_review > 0) &&
          <p>Last partial sync · {receipt.added} added · {receipt.needs_review} need review · {receipt.pending} left to import</p>}
        <p className="text-muted">Check Transactions for new Email IDs. Existing ledger entries keep your edits.</p>
        <Button onClick={() => check(true)} disabled={reading}>Preview sheet</Button>
      </>}
      {reading && <p role="status">Checking…</p>}
      {error && <p role="alert">{error} <Button size="sm" onClick={() => check(false)}>Retry</Button></p>}
      {review && <>
        <p role="status">{review.entries.length} new · {review.duplicates} already seen · {review.conflicts.length + review.issues.length} need review</p>
        {!!review.pending && <p>Preview again after this batch for {review.pending} additional rows.</p>}
        {!!review.conflicts.length && <p className="break-words text-warning">Conflicting Email IDs on rows {review.conflicts.join(", ")}. These rows will be skipped.</p>}
        {!!review.issues.length && <details>
          <summary className="cursor-pointer">Review skipped rows</summary>
          <ul className="max-h-44 overflow-auto">{review.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>
        </details>}
        <ul className="max-h-64 divide-y divide-line overflow-auto">
          {review.entries.map(row => <li className="break-words py-2" key={row.email_id}>
            {row.day} · {row.merchant} · {row.kind} · {dollars(row.cents)} · {row.category ?? "Uncategorized"}
            {row.notes && <p className="text-xs text-muted">{row.notes}</p>}
          </li>)}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={async () => {
            const saved = await save(async () => {
              const { added } = await repo.syncSheet(review.version);
              return `Sheet check complete. Added ${added} transactions.`;
            });
            setReview(null);
            if (saved) await check(false);
          }}>{review.entries.length ? "Import reviewed rows" : "Record check"}</Button>
          <Button onClick={() => setReview(null)}>Discard preview</Button>
        </div>
      </>}
    </div>
  </details>;
}
