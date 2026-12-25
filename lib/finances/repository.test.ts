import { afterEach, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/client";
import { financeRepository } from "./repository";

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
function mockClient(client: unknown) { vi.mocked(createClient).mockReturnValue(client as ReturnType<typeof createClient>); }
afterEach(() => vi.resetAllMocks());
it("rejects mutations from an old screen after an account switch", async () => {
  const from = vi.fn(), rpc = vi.fn();
  mockClient({ auth: { getUser: async () => ({ data: { user: { id: "other-owner" } }, error: null }) }, from, rpc });
  const repo = financeRepository("first-owner");
  await expect(repo.previewSheet()).rejects.toThrow(/session/);
  await expect(repo.syncSheet("test")).rejects.toThrow(/session/);
  await expect(repo.savePlan({ accounts: ["Props"], end_day: "2040-01-01", daily_cents: 32, buffer_cents: 55 })).rejects.toThrow(/session/);
  await expect(repo.removePlanningItem("goals", "fiction")).rejects.toThrow(/session/);
  await expect(repo.saveBalance({ account: "Props", cents: 98, day: "2040-03-02", basis: "confirmed" })).rejects.toThrow(/session/);
  await expect(repo.bulkCategory(["id"], "Art")).rejects.toThrow(/session/);
  await expect(repo.importCSV([])).rejects.toThrow(/session/);
  expect(from).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});
function fakeRead(ids: string[], failTable?: string, code?: string) {
  const pages: {
    table: string;
    start: number
  }[] = [];
  const getUser = vi.fn(async () => ({ data: { user: { id: ids.shift() } }, error: null }));
  mockClient({
    auth: { getUser },
    from: (table: string) => {
      const query = {
        select: () => query,
        order: () => query,
        eq: (column: string, owner: string) => {
          expect([column, owner]).toEqual(["user_id", "fiction"]);
          return query;
        },
        range: async (start: number) => {
          pages.push({ table, start });
          if (table === failTable) return { error: { code, message: "fictional error" }, data: null };
          const size = table === "finance_transactions" ? (start === 0 ? 500 : 1) : 0;
          return { data: Array.from({ length: size }, (_, i) => ({ id: String(start + i) })), error: null };
        }
      };
      return query;
    }
  });
  return pages;
}

it("reads beyond the first page with explicit owner filters", async () => {
  const pages = fakeRead(["fiction", "fiction"]);
  expect((await financeRepository("fiction").load()).transactions).toHaveLength(501);
  expect(pages).toContainEqual({ table: "finance_transactions", start: 500 });
});
it("discards a read when identity changes or a source fails", async () => {
  fakeRead(["fiction", "other-owner"]);
  await expect(financeRepository("fiction").load()).rejects.toThrow(/session/);
  fakeRead(["fiction"], "finance_balances");
  await expect(financeRepository("fiction").load()).rejects.toThrow(/connection/);
});
it("keeps the previous ledger usable while planning tables await approval", async () => {
  fakeRead(["fiction", "fiction"], "finance_goals", "PGRST205");
  const ledger = await financeRepository("fiction").load();
  expect(ledger.planningUnavailable).toBe(true);
  expect(ledger.transactions).toHaveLength(501);
  fakeRead(["fiction"], "finance_goals", "42501");
  await expect(financeRepository("fiction").load()).rejects.toThrow(/connection/);
});
