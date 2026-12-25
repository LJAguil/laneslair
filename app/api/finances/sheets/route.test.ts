import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { POST } from "./route";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
const privateKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
const origin = "https://fiction.invalid";
function request(action: string, version = "", owner = "fiction", source = origin) {
  return new Request(origin + "/api/finances/sheets", {
    method: "POST",
    headers: { origin: source, "x-finance-action": action, "x-finance-owner": owner, "x-finance-version": version },
  });
}

const header = ["Date", "Merchant", "Amount", "Category", "Type", "Notes", "Email ID"];
const row = ["3/6/2040", "Fictional Shop", "$1.22", "", "Expense", "", "demo-01"];
const rpc = vi.fn();
const network = vi.fn();
const getUser = vi.fn();
beforeEach(() => {
  vi.stubEnv("FINANCE_SHEET_OWNER_ID", "fiction");
  vi.stubEnv("FINANCE_SHEET_ID", "sample-only");
  vi.stubEnv("FINANCE_SHEET_PRIVATE_KEY", String(privateKey));
  vi.stubEnv("FINANCE_SHEET_SERVICE_EMAIL", "reader@fiction.invalid");
  vi.stubGlobal("fetch", network);
  getUser.mockResolvedValue({ data: { user: { id: "fiction" } }, error: null });
  rpc.mockResolvedValue({ data: 1, error: null });
  const query = {
    select: () => query, eq: () => query, not: () => query, order: () => query,
    range: async () => ({ data: [], error: null }), maybeSingle: async () => ({ data: null, error: null }),
  };
  vi.mocked(createClient).mockResolvedValue({ auth: { getUser }, rpc, from: () => query } as unknown as Awaited<ReturnType<typeof createClient>>);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
function source(values: string[][]) {
  network.mockResolvedValueOnce(Response.json({ access_token: "fake-access" }))
    .mockResolvedValueOnce(Response.json({ values }));
}

it("requires a same-origin request and the pinned verified owner before contacting Google", async () => {
  expect((await POST(request("preview", "", "fiction", "https://other.invalid"))).status).toBe(403);
  expect((await POST(request("preview", "", "stale"))).status).toBe(401);
  getUser.mockResolvedValueOnce({ data: { user: null }, error: new Error("session") });
  expect((await POST(request("preview"))).status).toBe(401);
  getUser.mockResolvedValueOnce({ data: { user: { id: "other" } }, error: null });
  expect((await POST(request("preview", "", "other"))).status).toBe(403);
  expect(await (await POST(request("status"))).json()).toEqual({ connected: true, receipt: null });
  vi.stubEnv("FINANCE_SHEET_ID", "");
  expect((await POST(request("preview"))).status).toBe(403);
  expect(network).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});

it("uses only Sheets read scope, makes a fixed GET and rechecks a preview before committing", async () => {
  source([header, row]);
  const response = await POST(request("preview"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const preview = await response.json();
  expect(JSON.stringify(preview)).not.toMatch(/fake-access|PRIVATE KEY|reader@fiction|sample-only/);
  expect(rpc).not.toHaveBeenCalled();
  const [tokenURL, token] = network.mock.calls[0];
  expect(tokenURL).toBe("https://oauth2.googleapis.com/token");
  const claims = JSON.parse(Buffer.from(token.body.get("assertion").split(".")[1], "base64url").toString());
  expect(claims.scope).toBe("https://www.googleapis.com/auth/spreadsheets.readonly");
  const [url, options] = network.mock.calls[1];
  expect(decodeURIComponent(url)).toContain("https://sheets.googleapis.com/v4/spreadsheets/sample-only/values/Transactions!A:G?");
  expect(options).toMatchObject({ method: "GET", cache: "no-store", redirect: "error", headers: { Authorization: "Bearer fake-access" } });
  source([header, [...row.slice(0, 6), "changed"]]);
  expect((await POST(request("confirm", preview.version))).status).toBe(409);
  expect(rpc).not.toHaveBeenCalled();
  source([header, row]);
  expect(await (await POST(request("confirm", preview.version))).json()).toEqual({ added: 1 });
  expect(rpc).toHaveBeenCalledWith("finance_sync_sheet", {
    owner_id: "fiction", entries: preview.entries, review_count: 0, pending_count: 0,
  });
});

it("previews a batch of month-name dates without writing any records", async () => {
  const labels = ["Debit Card Purchase", "ATM Withdrawal", "Digital Card Purchase"];
  const batch = Array.from({ length: 180 }, (_, i) =>
    ["Dec 9, 2040", ...row.slice(1, 4), labels[i % labels.length], "", "fictional-" + i]);
  source([header, ...batch, ["Feb 30, 2040", ...row.slice(1)]]);
  const response = await POST(request("preview"));
  expect(response.status).toBe(200);
  const preview = await response.json();
  expect(preview.entries).toHaveLength(batch.length);
  expect(preview.entries[0].day).toBe("2040-12-09");
  expect(preview.entries[0].kind).toBe("expense");
  expect(preview.entries[1].kind).toBe("withdrawal");
  expect(preview.entries[2].kind).toBe("expense");
  expect(preview.issues).toHaveLength(1);
  expect(rpc).not.toHaveBeenCalled();
});

it("returns generic errors on a failed sheet read and leaves sync status untouched", async () => {
  network.mockResolvedValueOnce(Response.json({ access_token: "dummy" }))
    .mockResolvedValueOnce(new Response("sensitive upstream details", { status: 403 }));
  const response = await POST(request("preview"));
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("upstream");
  expect(rpc).not.toHaveBeenCalled();
});
