import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";

it("isolates saved stories and feedback across accounts, including upserts and deletes", async () => {
  const db = new PGlite();
  const a = "11111111-1111-4111-8111-111111111111", b = "22222222-2222-4222-8222-222222222222";
  try {
    await db.exec(`
      create role authenticated; create role anon; create schema auth;
      create table auth.users (id uuid primary key);
      insert into auth.users values ('${a}'), ('${b}');
      create function auth.uid() returns uuid language sql stable as $$select current_setting('request.jwt.claim.sub')::uuid$$;
      grant usage on schema auth,public to authenticated;
    `);
    await db.exec(readFileSync("database/migrations/20261219_002_discover_reactions.sql","utf8"));
    const insert = (id: string) => db.exec(`insert into public.discover_reactions values
      ('${id}', '2026-12-20','brief-0','A headline','World',true,null)
      on conflict (user_id, issue_date, story_id) do update set reaction='more'`);
    const rows = async () => (await db.query("select reaction from public.discover_reactions")).rows;
    await db.exec("set role anon");
    await expect(rows()).rejects.toThrow();
    await expect(insert(a)).rejects.toThrow();
    await db.exec(`set role authenticated; set request.jwt.claim.sub='${a}'`);
    await insert(a); await insert(a);
    expect(await rows()).toEqual([{reaction:"more"}]);
    await expect(db.exec(`update public.discover_reactions set user_id='${b}'`)).rejects.toThrow();
    await db.exec(`set request.jwt.claim.sub='${b}'`);
    expect(await rows()).toEqual([]);
    await expect(insert(a)).rejects.toThrow();
    await insert(b);
    await db.exec("delete from public.discover_reactions");
    await db.exec(`set request.jwt.claim.sub='${a}'`);
    expect(await rows()).toEqual([{reaction:"more"}]);
    await db.exec("delete from public.discover_reactions");
    expect(await rows()).toEqual([]);
  } finally { await db.close(); }
}, 20000);
