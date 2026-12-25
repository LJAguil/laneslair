import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const a = "10000000-1000-4000-8000-000000000001", b = "20000000-2000-4000-8000-000000000002";
const tables = ["transactions", "rules", "budgets", "balances", "imports", "goals", "schedule", "plan"];
const item = {
  day: "2040-01-12",
  raw_merchant: "Example Stall",
  merchant: "Example Stall",
  kind: "expense",
  cents: 147,
  category: null,
  notes: "",
  email_id: "fiction-001"
};
const db = new PGlite();
const identity = (id: string) => db.exec(`set role authenticated;set request.jwt.claim.sub='${id}'`);
const batch = (owner: string, entries: unknown[]) => db.query<{
  n: number
}>("select public.finance_import_csv($1,$2) n", [owner, JSON.stringify(entries)]);
const count = async (table: string) => (await db.query<{
  n: number
}>(`select count(*)::int n from public.finance_${table}`)).rows[0].n;
beforeAll(async () => {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
    create table auth.users(id uuid primary key);insert into auth.users values ('${a}'),('${b}');
    create function auth.uid() returns uuid language sql stable as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
    grant usage on schema auth,public to authenticated;
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;`);
  await db.exec(readFileSync("docs/finances/schema-proposal.sql", "utf8"));
  await db.exec(readFileSync("docs/finances/planning-proposal.sql", "utf8"));
}, 30000);
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec("reset role");
  for (const table of tables) await db.exec(`truncate table public.finance_${table}`);
});
it("denies anonymous access and table-wide privileges under Supabase-style default grants", async () => {
  await db.exec("reset role;set role anon");
  for (const table of tables) {
    await expect(count(table)).rejects.toThrow();
    await expect(db.exec(`delete from public.finance_${table}`)).rejects.toThrow();
  }
  await expect(batch(a, [item])).rejects.toThrow();
});
it("removes the project's background service role grants on finance data", async () => {
  await db.exec("set role service_role");
  for (const table of tables) await expect(count(table)).rejects.toThrow(/permission denied/);
  await expect(batch(a, [item])).rejects.toThrow(/permission denied/);
});
it("isolates every table across owners, including attempted forgery and reassignment", async () => {
  await identity(a);
  const inserts: Record<string, string> = {
    goals: "(user_id,name,target_cents,allocated_cents,target_day,priority) values ($1,'Studio',324,12,'2041-01-01',2)",
    schedule: "(user_id,name,kind,cents,first_day,frequency) values ($1,'Rental','bill',188,'2040-01-01','monthly')",
    plan: "(user_id,end_day,accounts,daily_cents,buffer_cents) values ($1,'2041-01-01',array['Studio'],301,519)",
    rules: "(user_id,match_key,merchant,category) values ($1,'shop','Shop','Books')",
    budgets: "(user_id,category,start_day,end_day,cost_type) values ($1,'Books','2040-02-01','2040-02-29','variable')",
    balances: "(user_id,account,day,cents,basis) values ($1,'Fictional','2040-02-01',2345,'estimated')",
    transactions: "(user_id,day,raw_merchant,merchant,kind,cents) values ($1,'2040-01-01','ABC','ABC','transfer',84)",
    imports: "(user_id,added,skipped_duplicates) values ($1,0,0)",
  };
  for (const t of tables) {
    await db.query(`insert into public.finance_${t} ${inserts[t]}`, [a]);
    await expect(db.query(`update public.finance_${t} set user_id=$1`, [b])).rejects.toThrow();
    await expect(db.exec(`truncate public.finance_${t}`)).rejects.toThrow();
  }
  await identity(b);
  for (const t of tables) {
    expect(await count(t)).toBe(0);
    await expect(db.query(`insert into public.finance_${t} ${inserts[t]}`, [a])).rejects.toThrow();
    expect((await db.exec(`update public.finance_${t} set user_id='${b}' returning user_id`))[0].rows).toEqual([]);
    await db.exec(`delete from public.finance_${t}`);
  }
  await expect(batch(a, [item])).rejects.toThrow();
  await identity(a);
  for (const t of tables) expect(await count(t)).toBe(1);
});
it("atomically imports rows and receipts, tolerates retries, preserves edits and scopes IDs per owner", async () => {
  await identity(a);
  expect((await batch(a, [item, item])).rows[0].n).toBe(1);
  await db.exec("update finance_transactions set notes='Owner edit' where email_id='fiction-001'");
  expect((await batch(a, [item])).rows[0].n).toBe(0);
  expect((await db.query("select notes from finance_transactions where email_id='fiction-001'")).rows).toEqual([{ notes: "Owner edit" }]);
  const before = await count("imports");
  await expect(batch(a, [{ ...item, email_id: "new" }, { ...item, email_id: "bad", cents: 0 }])).rejects.toThrow();
  await expect(batch(a, [{ ...item, email_id: " " }])).rejects.toThrow();
  expect(await count("imports")).toBe(before);
  expect((await db.query("select id from finance_transactions where email_id='new'")).rows).toEqual([]);
  await identity(b);
  expect((await batch(b, [item])).rows[0].n).toBe(1);
  expect(await count("transactions")).toBe(1);
});
it("requires exact, positive split allocations and rejects category double counting", async () => {
  await identity(b);
  await batch(b, [item]);
  const set = (parts: unknown, category: string | null) => db.query("update finance_transactions set splits=$1, category=$2", [JSON.stringify(parts), category]);
  const valid = [{ category: "Fiction", cents: 100 }, { category: "Props", cents: 47 }];
  await set(valid, null);
  await expect(set(valid, "Books")).rejects.toThrow();
  for (const parts of [[{ category: "Books", cents: 146 }], [{ category: "", cents: 147 }], [{ category: "Books", cents: 147.5 }], {}, [{}]])
    await expect(set(parts, null)).rejects.toThrow();
});
