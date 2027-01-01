import { beforeEach, expect, it, vi } from "vitest";
import { journeyRepository } from "./repository";
import { draft, goals2027 } from "./model";

const mock = vi.hoisted(() => ({ client: {} }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => mock.client }));
const owner = "fictional";
const getUser = vi.fn(async () => ({ data: { user: { id: owner } } }));
const single = vi.fn();
const upsert = vi.fn();
const update = vi.fn();
const insert = vi.fn();
const eq = vi.fn();
const cursor = vi.fn();
let entries: unknown[] = [];
let goals: unknown[] = [];
beforeEach(() => {
  vi.clearAllMocks();
  goals = [];
  entries = [];
  mock.client = {
    auth: { getUser },
    from: (name: string) => {
      let after = false;
      const api = {
        select: () => api,
        order: () => api,
        limit: () => api,
        delete: () => api,
        eq: (field: string, value: unknown) => {
          eq(field, value);
          return api;
        },
        gt: (field: string, value: string) => {
          cursor(field, value);
          after = true;
          return api;
        },
        single,
        insert: (row: unknown) => {
          insert(row);
          return api;
        },
        update: (row: unknown) => {
          update(row);
          return api;
        },
        upsert: (rows: unknown[], options: unknown) => {
          upsert(rows, options);
          goals.push(...rows);
          return {};
        },
        then: (resolve: (r: unknown) => void) =>
          resolve({
            data:
              name === "journey_goals"
                ? goals
                : name === "journey_entries"
                  ? entries.slice(after ? 500 : 0, after ? 1000 : 500)
                  : [],
          }),
      };
      return api;
    },
  };
});
it("pages through history, seeds only on the main view and keeps customizations", async () => {
  entries = Array.from({ length: 501 }, (_, i) => ({ id: String(i), user_id: owner }));
  goals = [{ ...goals2027[0], user_id: owner, target: 32, archived: true }];
  const repo = journeyRepository(owner);
  const read = await repo.load();
  expect(read.entries.length).toBe(501);
  expect(cursor).toHaveBeenCalledWith("id", "499");
  expect(upsert).not.toHaveBeenCalled();
  const seeded = await repo.load(true);
  expect(seeded.goals.length).toBe(14);
  expect(seeded.goals[0]).toMatchObject({ target: 32, archived: true });
  await repo.load(true);
  expect(upsert).toHaveBeenCalledTimes(1);
  expect(upsert.mock.calls[0][1]).toEqual({ onConflict: "user_id,id", ignoreDuplicates: true });
});
it("rejects a late read on account change and blocks foreign rows", async () => {
  const repo = journeyRepository(owner);
  getUser
    .mockResolvedValueOnce({ data: { user: { id: owner } } })
    .mockResolvedValueOnce({ data: { user: { id: "different" } } });
  await expect(repo.load()).rejects.toThrow(/account/);
  entries = [{ id: "a", user_id: "wrong" }];
  await expect(repo.load()).rejects.toThrow(/open/);
  expect(upsert).not.toHaveBeenCalled();
});
it("guards mutations by owner, row, revision and rejects stale responses", async () => {
  const repo = journeyRepository(owner);
  const row = { ...draft("2027-01-01"), title: "Fiction", revision: 3 };
  single.mockResolvedValueOnce({ error: { code: "PGRST116" } });
  await expect(repo.write({ table: "entries", row })).rejects.toThrow(/another device/);
  expect(update).toHaveBeenCalledWith({ ...row, revision: 4, user_id: owner });
  expect(eq.mock.calls).toEqual([
    ["user_id", owner],
    ["id", row.id],
    ["revision", 3],
  ]);
  single.mockResolvedValueOnce({ data: { id: row.id, user_id: "wrong" } });
  await expect(repo.write({ table: "entries", row, remove: true })).rejects.toThrow(/unconfirmed/);
  getUser.mockResolvedValueOnce({ data: { user: { id: "changed" } } });
  await expect(repo.write({ table: "entries", row: { ...row, revision: 0 } })).rejects.toThrow(/account/);
  expect(insert).not.toHaveBeenCalled();
});
