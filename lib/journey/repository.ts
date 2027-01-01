import { createClient } from "@/lib/supabase/client";
import { goals2027, type Library } from "./model";
import { recapNotes } from "./recaps";

type Table = keyof Library;
export type Change = { [K in Table]: { table: K; row: Library[K][number]; remove?: boolean } }[Table];
export class JourneyError extends Error {}

export function journeyRepository(owner: string) {
  const client = createClient();
  async function verify() {
    const { data, error } = await client.auth.getUser();
    if (error || data.user?.id !== owner)
      throw new JourneyError("Check your account and connection, then reload Journey.");
  }
  async function read<K extends Table>(table: K) {
    const rows: Library[K][number][] = [];
    let cursor = "";
    for (;;) {
      let query = client
        .from("journey_" + table)
        .select("*")
        .eq("user_id", owner)
        .order("id")
        .limit(500);
      if (cursor) query = query.gt("id", cursor);
      const { data, error } = await query;
      if (error || !data || data.some((r) => r.user_id !== owner))
        throw new JourneyError("Couldn’t open your Journey. Check the connection and database setup.");
      for (const raw of data) {
        const row = { ...raw };
        delete row.user_id;
        rows.push(row as Library[K][number]);
      }
      if (data.length < 500) return rows as Library[K];
      cursor = data[data.length - 1].id;
    }
  }
  return {
    async load(seed = false, today?: string): Promise<Library> {
      await verify();
      const [entries, goals, notes] = await Promise.all([read("entries"), read("goals"), read("notes")]);
      const missing = goals2027.filter((g) => !goals.some((row) => row.id === g.id));
      if (seed && missing.length) {
        const { error } = await client.from("journey_goals").upsert(
          missing.map((g) => ({ ...g, user_id: owner })),
          { onConflict: "user_id,id", ignoreDuplicates: true },
        );
        if (error) throw new JourneyError("Couldn’t prepare the 2027 goals. Retry when connected.");
      }
      const annual = seed && missing.length ? await read("goals") : [...goals, ...missing];
      const pending = seed && today ? recapNotes({ entries, goals: annual, notes }, today) : [];
      if (pending.length) {
        const { error } = await client.from("journey_notes").upsert(
          pending.map((n) => ({ ...n, user_id: owner })),
          { onConflict: "user_id,id", ignoreDuplicates: true },
        );
        // A failed archive can be retried next visit without blocking manual logging.
        if (!error) notes.push(...pending);
      }
      await verify();
      return { entries, goals: annual, notes };
    },
    async write({ table, row, remove }: Change) {
      await verify();
      const db = client.from("journey_" + table);
      const values: Record<string, unknown> = { ...row, user_id: owner, revision: row.revision + 1 };
      const request =
        remove || row.revision
          ? (remove ? db.delete() : db.update(values))
              .eq("user_id", owner)
              .eq("id", row.id)
              .eq("revision", row.revision)
          : db.insert(values);
      const { data, error } = await request.select("id,user_id,revision").single();
      if (error?.code === "23505" && table !== "entries")
        throw new JourneyError(
          table === "goals"
            ? "A goal with this name already exists for that year."
            : "Already saved. Refresh to see the latest version.",
        );
      if (error?.code === "23505")
        throw new JourneyError(
          "Already saved. Edit the original, or add a distinct edition for another work with the same title.",
        );
      if (error?.code === "PGRST116")
        throw new JourneyError("This changed on another device. Refresh before editing again.");
      if (error || data?.user_id !== owner || data.id !== row.id)
        throw new JourneyError("Save unconfirmed. Check your details and refresh before retrying.");
      await verify();
    },
  };
}
