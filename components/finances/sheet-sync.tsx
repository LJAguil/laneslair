import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { dollars } from "@/lib/finances/model";
import type { SheetReview, SheetStatus } from "@/lib/finances/sheets";
import type { Controls } from "./forms";

export function SheetSync({ repo, save, tab }: Controls & { tab: string }) {
  const [status, setStatus] = useState<SheetStatus | null>(null);
  const [review, setReview] = useState<SheetReview | null>(null);
  const [reading, setReading] = useState(true);
  const [error, setError] = useState("");
  const request = useRef<symbol | null>(null);

  const check = useCallback(async (preview: boolean) => {
    const id = Symbol();
    request.current = id;
    setReading(true);
    setError("");
    setReview(null);
    try {
      const state = await repo.sheetStatus();
      if (id !== request.current) return;
      setStatus(state);
      if (preview && state.connected) {
        const result = await repo.previewSheet();
        if (id === request.current) setReview(result);
      }
    } catch {
      if (id === request.current) setError("Unable to check the sheet. Check your access, connection and Transactions headers.");
    } finally {
      if (id === request.current) setReading(false);
    }
  }, [repo]);

  // One read per visible workspace. Tab changes reuse the preview and never confirm it.
  useEffect(() => {
    const timer = setTimeout(() => void check(true), 0);
    return () => {
      clearTimeout(timer);
      request.current = null;
    };
  }, [check]);

  const count = review ? review.entries.length + review.pending : 0;
  const issues = review ? review.conflicts.length + review.issues.length : 0;
  if (tab !== "Transactions" && tab !== "Overview") return null;
  if (tab === "Overview" && !count && !issues && !error) {
    if (!reading && !review) return null;
    return <p role="status" className="text-sm text-muted">
      {reading ? "Checking Google Sheets…" : "Google Sheets · No new transactions"}
    </p>;
  }
  const receipt = status?.receipt;
  return <details key={tab} className="rounded-xl border border-line p-4">
    <summary className="cursor-pointer font-medium">
      <span>Google Sheets · Read only</span>
      <span className="block text-sm text-accent-strong" aria-live="polite">
        {reading ? "Checking…" : error ? "Check failed · Retry" : review ?
          count || issues ? `Review ${count} new · ${issues} need attention` : "No new transactions" : ""}
      </span>
    </summary>
    <div className="mt-3 space-y-3 text-sm">
      {status?.connected === false && <p className="text-muted">Private sheet setup is pending. You can import a CSV below.</p>}
      {status?.connected && <>
        <p className="text-muted">Last successful sync · {receipt?.last_success_at ? new Date(receipt.last_success_at).toLocaleString() : "None yet"}</p>
        {receipt && (receipt.pending > 0 || receipt.needs_review > 0) &&
          <p>Last partial sync · {receipt.added} added · {receipt.needs_review} need review · {receipt.pending} left to import</p>}
        <p className="text-muted">Finances checks when you open it. Only confirmed imports save new transactions.</p>
        <Button onClick={() => check(true)} disabled={reading}>Preview sheet</Button>
      </>}
      {reading && <p role="status">Checking…</p>}
      {error && <p role="alert">{error} <Button size="sm" onClick={() => check(true)}>Retry</Button></p>}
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
