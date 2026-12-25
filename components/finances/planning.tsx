import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { addDays } from "@/lib/dates";
import { budgetUsed, decimal, dollars, parseCents, type Ledger, type ScheduledItem } from "@/lib/finances/model";
import { forecast, latestBalances, upcoming } from "@/lib/finances/planning";
import { Choice, TextField, value, type Controls } from "./forms";

type Props = { ledger: Ledger; today: string };
type Result = ReturnType<typeof forecast>;

function runway(result: Result, end: string) {
  if (result.issue !== null) return result.issue;
  return result.shortfall ? "First shortfall on " + result.shortfall : "Covered through " + end;
}

function PlanForm({ ledger, today, repo, save, close }: Props & Controls & { close: () => void }) {
  const plan = ledger.plan;
  const accounts = [...latestBalances(ledger.balances, today).values()];
  if (!accounts.length) return <p className="text-sm text-muted">Record a balance in Overview before creating a plan.</p>;
  return <form className="space-y-4" onSubmit={async event => {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    if (await save(async () => {
      const accounts = f.getAll("account").map(String);
      if (!accounts.length) throw new Error("Choose at least one account for this plan.");
      await repo.savePlan({
        accounts, end_day: value(f, "end"), daily_cents: parseCents(value(f, "daily")),
        buffer_cents: parseCents(value(f, "buffer") || "0"),
      });
    })) close();
  }}>
    <fieldset>
      <legend className="text-sm font-medium">Which accounts fund this plan?</legend>
      {accounts.map(b => <label key={b.account} className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" name="account" value={b.account} defaultChecked={plan?.accounts.includes(b.account)} />
        <span className="min-w-0 break-words">{b.account} · {dollars(b.cents)} · {b.basis} · {b.day}</span>
      </label>)}
    </fieldset>
    <div className="grid gap-3 sm:grid-cols-3">
      <TextField label="Plan through" type="date" required name="end" min={today} max={addDays(today, 730)} defaultValue={plan?.end_day} />
      <TextField label="Daily spending (USD)" inputMode="decimal" required name="daily" defaultValue={plan && decimal(plan.daily_cents) || ""} />
      <TextField label="Extra buffer (USD)" inputMode="decimal" name="buffer" defaultValue={plan && decimal(plan.buffer_cents) || ""} />
    </div>
    <p className="text-xs text-muted">Enter everyday spending outside scheduled bills. The buffer is extra money to keep aside after goal reservations. Category limits track your spending separately.</p>
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="primary">Save plan</Button>
      <Button onClick={close}>Cancel</Button>
    </div>
  </form>;
}

function ScheduleForm({ initial, repo, save, close }: Controls & { initial?: ScheduledItem; close: () => void }) {
  const [id] = useState(() => initial?.id ?? crypto.randomUUID());
  const [frequency, setFrequency] = useState(initial?.frequency ?? "once");
  return <form className="space-y-4" onSubmit={async event => {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    if (await save(async () => {
      const cents = parseCents(value(f, "amount"));
      const first = value(f, "first");
      const last = value(f, "last") || null;
      if (!value(f, "name") || !cents) throw new Error("Enter a name and a positive amount.");
      if (last && last < first) throw new Error("Check the final date for this schedule.");
      await repo.saveSchedule({
        id, name: value(f, "name"), cents, first_day: first, last_day: last, frequency,
        kind: value(f, "kind") as ScheduledItem["kind"],
        settled_through: initial?.first_day === first && initial.frequency === frequency ? initial.settled_through : null,
      });
    })) close();
  }}>
    <div className="grid gap-3 sm:grid-cols-2">
      <Choice label="Type" name="kind" defaultValue={initial?.kind ?? "bill"}>
        <option value="bill">Bill</option><option value="income">Expected income</option>
      </Choice>
      <TextField label="Name" required name="name" maxLength={100} defaultValue={initial?.name} />
      <TextField label="Amount (USD)" inputMode="decimal" required name="amount" defaultValue={initial && decimal(initial.cents)} />
      <Choice label="Repeat" value={frequency} onChange={e => setFrequency(e.target.value as ScheduledItem["frequency"])}>
        <option value="once">Once</option><option value="weekly">Weekly</option>
        <option value="monthly">Monthly</option><option value="yearly">Yearly</option>
      </Choice>
      <TextField label="First date" type="date" required name="first" defaultValue={initial?.first_day} />
      {frequency !== "once" && <TextField label="Last date (optional)" type="date" name="last" defaultValue={initial?.last_day ?? ""} />}
    </div>
    {initial?.settled_through && <p className="text-xs text-muted">Settled through {initial.settled_through}. Changing the first date or frequency restarts the schedule.</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="primary">Save schedule</Button>
      <Button onClick={close}>Cancel</Button>
      {initial && <Button variant="danger" onClick={async () => {
        if (confirm("Remove this schedule from the forecast?") && await save(() => repo.removePlanningItem("schedule", id))) close();
      }}>Remove schedule</Button>}
    </div>
  </form>;
}

function Schedule({ ledger, today, ...controls }: Props & Controls) {
  const [editing, edit] = useState<ScheduledItem | "new" | null>(null);
  const events = upcoming(ledger.schedule, today, addDays(today, 730));
  return <Card>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">Bills and expected income</h2>
      <Button onClick={() => edit("new")}>Add schedule</Button>
    </div>
    <p className="mb-3 text-sm text-muted">Mark an occurrence settled once it appears in your balance. This updates the forecast only.</p>
    {editing && <ScheduleForm {...controls} key={editing === "new" ? "new" : editing.id}
      initial={editing === "new" ? undefined : editing} close={() => edit(null)} />}
    {ledger.schedule.map(item => {
      const next = events.find(event => event.item.id === item.id);
      return <div key={item.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <div className="min-w-0 break-words">
          <h3 className="font-medium">{item.name} · {dollars(item.cents)}</h3>
          <p className="text-xs text-muted">{item.kind === "bill" ? "Bill" : "Expected income"} · {item.frequency} · {next ?
            (next.day < today ? "Overdue " : "Next ") + next.day : "No pending dates within two years"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {next && next.day <= today && <Button size="sm" onClick={() => controls.save(() =>
            controls.repo.saveSchedule({ ...item, settled_through: next.day }))}>Mark settled</Button>}
          <Button size="sm" aria-label={"Edit schedule " + item.name} onClick={() => edit(item)}>Edit</Button>
        </div>
      </div>;
    })}
  </Card>;
}

export function ForecastSummary({ ledger, today }: Props) {
  const result = forecast(ledger, today);
  if (result.issue !== null) return <p className="text-sm text-muted">{result.issue}</p>;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h3 className="text-sm text-muted">{result.lowest < 0 ? "Projected gap" : "Estimated extra spending available"}</h3>
        <p className="text-3xl font-semibold tabular-nums">{dollars(Math.abs(result.lowest))}</p>
      </div>
      <p className="text-sm text-accent-strong">{runway(result, ledger.plan!.end_day)}</p>
    </div>
    <p className="text-xs text-muted">Based on {result.days} days starting today, after bills, daily spending, reserved savings and buffer. Expected income excluded.</p>
    {result.estimated && <p className="text-sm text-warning">This plan includes an estimated or older balance. Update it in Overview before relying on this projection.</p>}
    <details>
      <summary className="cursor-pointer text-sm text-muted">How this is calculated</summary>
      <dl className="mt-3 space-y-2 text-sm">
        {result.selected.map(b => <div className="flex flex-wrap justify-between gap-2" key={b.account}>
          <dt className="min-w-0 break-words">{b.account} · {b.basis} · {b.day}</dt><dd>{dollars(b.cents)}</dd>
        </div>)}
        {Object.entries({ "Reserved goals": result.reserved, Buffer: ledger.plan!.buffer_cents, Bills: result.bills, "Everyday spending": result.dailyTotal })
          .map(([label, amount]) => <div key={label} className="flex flex-wrap justify-between gap-2">
            <dt>{label}</dt><dd>−{dollars(amount)}</dd>
          </div>)}
      </dl>
    </details>
  </div>;
}

function Simulator({ ledger, today }: Props) {
  const [amount, setAmount] = useState("");
  const [includeExpected, toggle] = useState(false);
  const [category, choose] = useState("");
  let purchase = 0;
  let error = "";
  try { purchase = parseCents(amount || "0"); }
  catch { error = "Enter a valid purchase amount in USD."; }
  const before = forecast(ledger, today, 0, includeExpected);
  const after = forecast(ledger, today, purchase, includeExpected);
  const budgets = ledger.budgets.filter(b => b.start_day <= today && today <= b.end_day && b.limit_cents !== null);
  const budget = budgets.find(b => b.id === category);
  if (before.issue !== null || after.issue !== null) return null;
  const end = ledger.plan!.end_day;
  return <Card>
    <CardHeader title="Try a purchase" description="Compare a purchase today with your current plan. This is a simulation." />
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField label="Purchase price (USD)" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} />
      {!!budgets.length && <Choice label="Check a category budget" value={category} onChange={e => choose(e.target.value)}>
        <option value="">Choose a budget</option>
        {budgets.map(b => <option key={b.id} value={b.id}>{b.category} · through {b.end_day}</option>)}
      </Choice>}
    </div>
    <label className="my-3 flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" checked={includeExpected} onChange={e => toggle(e.target.checked)} />
      Include expected income on scheduled dates
    </label>
    {error ? <p role="alert">{error}</p> : <div aria-live="polite" className="space-y-3 text-sm">
      {includeExpected && <p className="text-warning">Scenario includes {dollars(after.income)} of expected receipts, after same-day costs.</p>}
      {after.estimated && <p className="text-muted">Includes older or estimated balances.</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {[before, after].map((result, i) => <div key={i} className="space-y-1 rounded-xl bg-raised p-3">
          <p className="text-muted">{i ? "With purchase" : "Without purchase"}</p>
          <p className="text-xl font-medium tabular-nums">{dollars(result.remaining)}</p>
          <p className="text-xs">Left on {end}</p>
          <p>{runway(result, end)}</p>
        </div>)}
      </div>
      {after.shortfall && <p className="text-warning">Largest gap · {dollars(-after.lowest)} before the plan ends.</p>}
      {budget && <p>{budget.category} remaining after purchase · {dollars(budget.limit_cents! - budgetUsed(budget, ledger.transactions) - purchase)}</p>}
      {after.suggestions.map(({ goal, suggestion }, index) => {
        const original = before.suggestions[index].suggestion;
        return original === suggestion ? null : <p key={goal.id} className="break-words">
          {goal.name} · possible extra contribution changes from {dollars(original)} to {dollars(suggestion)}.
        </p>;
      })}
      <p className="text-xs text-muted">Already reserved savings stay protected in both scenarios.</p>
    </div>}
  </Card>;
}

export function Planning(props: Props & Controls) {
  const [editing, edit] = useState(false);
  return <>
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Spending plan</h2>
        {!editing && <Button onClick={() => edit(true)}>{props.ledger.plan ? "Edit plan" : "Create plan"}</Button>}
      </div>
      {editing ? <PlanForm {...props} close={() => edit(false)} /> : <ForecastSummary {...props} />}
      {editing && !props.ledger.balances.length && <Button onClick={() => edit(false)}>Close</Button>}
    </Card>
    <Schedule {...props} />
    <Simulator {...props} />
  </>;
}
