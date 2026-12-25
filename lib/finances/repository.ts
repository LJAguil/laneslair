import { createClient } from "@/lib/supabase/client";
import type { SheetReview, SheetStatus } from "./sheets";
import type { Balance, Budget, Entry, Ledger, Receipt, Rule, SavingsGoal, ScheduledItem, SpendingPlan, Transaction } from "./model";

class MissingPlanningSchema extends Error {}

export function financeRepository(userId: string) {
  const client = createClient();
  async function verify() {
    const { data, error } = await client.auth.getUser();
    if (error || data.user?.id !== userId) throw new Error("Your session changed. Reopen Finances.");
  }
  function check(error: unknown) {
    if (error) throw new Error("Finances could not complete the request. Check the connection and database setup.");
  }
  async function rows<T>(table: string, columns: string, order: string[]): Promise<T[]> {
    const result: T[] = [];
    for (let start = 0; ; start += 500) {
      let query = client.from("finance_" + table).select(columns).eq("user_id", userId);
      for (const column of order) query = query.order(column);
      const { data, error } = await query.range(start, start + 499);
      if (error?.code === "PGRST205" && ["goals", "schedule", "plan"].includes(table)) {
        throw new MissingPlanningSchema();
      }
      check(error);
      if (!data) throw new Error("Incomplete finance response.");
      result.push(...data as unknown as T[]);
      if (data.length < 500) return result;
    }
  }
  async function loadPlanning() {
    try {
      const [goals, schedule, plans] = await Promise.all([
        rows<SavingsGoal>("goals", "id,name,target_cents,allocated_cents,monthly_cents,target_day,priority", ["priority", "target_day", "id"]),
        rows<ScheduledItem>("schedule", "id,name,kind,cents,first_day,last_day,frequency,settled_through", ["first_day", "id"]),
        rows<SpendingPlan>("plan", "end_day,accounts,daily_cents,buffer_cents", ["user_id"]),
      ]);
      return { goals, schedule, plan: plans[0] ?? null };
    } catch (error) {
      if (!(error instanceof MissingPlanningSchema)) throw error;
      return { planningUnavailable: true, goals: [], schedule: [], plan: null };
    }
  }
  async function put(table: string, value: object, conflict: string) {
    await verify();
    const { error } = await client.from("finance_" + table).upsert({ ...value, user_id: userId }, { onConflict: conflict });
    check(error);
  }
  async function sheetRequest<T>(action: string, version?: string): Promise<T> {
    await verify();
    const response = await fetch("/api/finances/sheets", {
      method: "POST", cache: "no-store", redirect: "error",
      headers: { "x-finance-action": action, "x-finance-owner": userId, "x-finance-version": version ?? "" },
    });
    if (response.status === 409) throw new Error("The preview changed. Check the sheet again before importing.");
    if (!response.ok) throw new Error("Sheet sync unavailable. Check your connection and private sheet setup.");
    const result = await response.json();
    await verify();
    return result as T;
  }
  return {
    sheetStatus: () => sheetRequest<SheetStatus>("status"),
    previewSheet: () => sheetRequest<SheetReview>("preview"),
    syncSheet: (version: string) => sheetRequest<{ added: number }>("confirm", version),
    async load(): Promise<Ledger> {
      await verify();
      const [transactions, rules, budgets, balances, imports, planning] = await Promise.all([
        rows<Transaction>("transactions", "id,day,raw_merchant,merchant,kind,cents,category,splits,notes,email_id", ["day", "id"]),
        rows<Rule>("rules", "match_key,merchant,category", ["match_key"]),
        rows<Budget>("budgets", "id,category,start_day,end_day,limit_cents,cost_type", ["start_day", "id"]),
        rows<Balance>("balances", "account,day,cents,basis", ["account", "day"]),
        rows<Receipt>("imports", "id,completed_at,added,skipped_duplicates", ["completed_at", "id"]),
        loadPlanning(),
      ]);
      await verify();
      return {
        ...planning,
        transactions: transactions.reverse(),
        rules,
        budgets: budgets.reverse(),
        balances: balances.reverse(),
        imports: imports.reverse()
      };
    },
    saveGoal: (goal: SavingsGoal) => put("goals", goal, "user_id,id"),
    saveSchedule: (item: ScheduledItem) => put("schedule", item, "user_id,id"),
    savePlan: (plan: SpendingPlan) => put("plan", plan, "user_id"),
    async removePlanningItem(table: "goals" | "schedule", id: string) {
      await verify();
      const { error } = await client.from("finance_" + table).delete().eq("user_id", userId).eq("id", id);
      check(error);
    },
    saveTransaction: (t: Transaction) => put("transactions", t, "user_id,id"),
    saveRule: (r: Rule) => put("rules", r, "user_id,match_key"),
    saveBudget: (b: Budget) => put("budgets", b, "user_id,id"),
    saveBalance: (b: Balance) => put("balances", b, "user_id,account,day"),
    async bulkCategory(ids: string[], category: string) {
      await verify();
      const { data, error } = await client.from("finance_transactions").update({ category })
        .eq("user_id", userId).in("id", ids).is("category", null).eq("splits", "[]").select("id");
      check(error);
      return data?.length ?? 0;
    },
    async importCSV(entries: Entry[]) {
      await verify();
      const { data, error } = await client.rpc("finance_import_csv", { owner_id: userId, entries });
      check(error);
      return Number(data);
    },
  };
}

export type FinanceRepository = ReturnType<typeof financeRepository>;
