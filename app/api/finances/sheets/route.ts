import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { readTransactions, sheetConfig } from "@/lib/finances/google.server";
import { reviewSheet, type SheetContext } from "@/lib/finances/sheets";

type Client = Awaited<ReturnType<typeof createClient>>;
function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function contextRows<T>(client: Client, userId: string, table: string, columns: string, order: string) {
  const rows: T[] = [];
  for (let start = 0; ; start += 500) {
    let query = client.from(table).select(columns).eq("user_id", userId);
    if (table === "finance_transactions") query = query.not("email_id", "is", null);
    const { data, error } = await query.order(order).range(start, start + 499);
    if (error || !data) throw new Error("Ledger unavailable.");
    rows.push(...data as unknown as T[]);
    if (data.length < 500) return rows;
  }
}

export async function POST(request: Request) {
  const action = request.headers.get("x-finance-action");
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      !["status", "preview", "confirm"].includes(action ?? "")) return reply({ error: "Invalid request." }, 403);
  try {
    const client = await createClient();
    const { data, error } = await client.auth.getUser();
    if (error || !data.user || request.headers.get("x-finance-owner") !== data.user.id) {
      return reply({ error: "Session changed." }, 401);
    }
    const owner = data.user.id;
    const config = sheetConfig(owner);
    if (!config) return reply({ connected: false }, action === "status" ? 200 : 403);
    if (action === "status") {
      const status = await client.from("finance_sheet_sync")
        .select("completed_at,last_success_at,added,needs_review,pending").eq("user_id", owner).maybeSingle();
      if (status.error) throw new Error("Status unavailable.");
      return reply({ connected: true, receipt: status.data });
    }
    const [values, transactions, rules] = await Promise.all([
      readTransactions(config),
      contextRows<SheetContext["transactions"][number]>(client, owner, "finance_transactions", "email_id,day,kind,cents,raw_merchant", "id"),
      contextRows<SheetContext["rules"][number]>(client, owner, "finance_rules", "match_key,merchant,category", "match_key"),
    ]);
    const preview = reviewSheet(values, { transactions, rules });
    const version = createHash("sha256").update(JSON.stringify([owner, config.id, preview])).digest("hex");
    if (action === "preview") return reply({ ...preview, version });
    // Only the exact server-rebuilt preview can be committed. Never take financial rows from the request.
    if (request.headers.get("x-finance-version") !== version) {
      return reply({ error: "Preview changed." }, 409);
    }
    const result = await client.rpc("finance_sync_sheet", {
      owner_id: owner, entries: preview.entries,
      review_count: preview.issues.length + preview.conflicts.length, pending_count: preview.pending,
    });
    if (result.error) throw new Error("Sync failed.");
    return reply({ added: result.data });
  } catch {
    return reply({ error: "Could not check the private sheet. Check setup and try again." }, 503);
  }
}
