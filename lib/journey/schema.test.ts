import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";
import { goals2027 } from "./model";
it("isolates all Journey records and enforces uniqueness, dates, year scope and status", async () => {
  const db = new PGlite();
  const a = "11111111-1111-4111-8111-111111111111",
    b = "22222222-2222-4222-8222-222222222222";
  try {
    await db.exec(`create role authenticated; create role anon; create schema auth;
      create table auth.users (id uuid primary key); insert into auth.users values ('${a}'), ('${b}');
      create function auth.uid() returns uuid language sql stable as $$select current_setting('request.jwt.claim.sub')::uuid$$;
      grant usage on schema auth,public to authenticated;`);
    await db.exec(readFileSync("docs/journey/schema-proposal.sql", "utf8"));
    const login = (id: string) => db.exec(`set role authenticated; set request.jwt.claim.sub='${id}'`);
    const tables = ["journey_entries", "journey_goals", "journey_notes"];
    const insert = (owner: string, title = "Blue Sky") =>
      db.query(
        "insert into journey_entries(user_id,title,category,status,discovered,completed) values ($1,$2,'movie','completed','2026-12-31','2027-01-01')",
        [owner, title],
      );
    await db.exec("set role anon");
    for (const t of tables) await expect(db.exec("select * from " + t)).rejects.toThrow();
    await login(a);
    await insert(a);
    await expect(insert(a, " BLUE   sky ")).rejects.toThrow(/unique/);
    for (const change of [
      "rating=6",
      "status='planned'",
      "started='2027-01-02'",
      "category='tv'",
      "category='unknown'",
    ])
      await expect(db.exec("update journey_entries set " + change)).rejects.toThrow();
    await db.exec(`insert into journey_notes(user_id,id,body) values ('${a}','Q1','A memory')`);
    for (const g of [...goals2027, ...goals2027])
      await db.query(
        "insert into journey_goals(user_id,id,year,title,category,target) values ($1,$2,$3,$4,$5,$6) on conflict (user_id,id) do nothing",
        [a, g.id, g.year, g.title, g.category, g.target],
      );
    await db.exec(
      `insert into journey_goals(user_id,id,year,title,category,target) values ('${a}','next',2028,'Read books','book',1)`,
    );
    for (const t of tables) await expect(db.exec(`update ${t} set user_id='${b}'`)).rejects.toThrow();
    await login(b);
    await expect(insert(a, "Forged")).rejects.toThrow();
    for (const t of tables) {
      expect((await db.query("select * from " + t)).rows).toEqual([]);
      expect((await db.query("update " + t + " set revision=2 returning id")).rows).toEqual([]);
    }
    await insert(b);
    await db.exec("delete from journey_entries; delete from journey_notes");
    await login(a);
    for (const [i, t] of tables.entries())
      expect((await db.query("select * from " + t)).rows.length).toBe([1, 15, 1][i]);
    await expect(db.exec("delete from journey_goals")).rejects.toThrow();
    await db.exec("update journey_entries set revision=2");
    expect((await db.query("delete from journey_entries where revision=1 returning id")).rows).toEqual([]);
  } finally {
    await db.close();
  }
}, 30000);
