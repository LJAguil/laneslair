import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { decimal, dollars, parseCents, type Ledger, type SavingsGoal } from "@/lib/finances/model";
import { completion, forecast, goalOrder } from "@/lib/finances/planning";
import { Choice, TextField, value, type Controls } from "./forms";

const priorities = ["High", "Normal", "Low"];

export function GoalProgress({ goal }: { goal: SavingsGoal }) {
  const percent = Math.floor(goal.allocated_cents * 100 / goal.target_cents);
  return <div className="space-y-2">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="min-w-0 break-words font-medium">{goal.name}</h3>
      <span className="text-sm tabular-nums text-accent-strong">{percent}%</span>
    </div>
    <ProgressBar label={goal.name} value={percent} />
    <p className="text-sm text-muted">{dollars(goal.allocated_cents)} of {dollars(goal.target_cents)} · {goal.target_day}</p>
  </div>;
}

function GoalForm({ initial, close, repo, save }: Controls & { initial?: SavingsGoal; close: () => void }) {
  const [id] = useState(() => initial?.id ?? crypto.randomUUID());
  return <form className="space-y-4" onSubmit={async event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (await save(async () => {
      const target = parseCents(value(fields, "target"));
      const allocated = parseCents(value(fields, "allocated") || "0");
      if (!value(fields, "name") || !target) throw new Error("Enter a name and a positive savings target.");
      if (allocated > target) throw new Error("The reserved amount exceeds the goal target.");
      await repo.saveGoal({
        id, name: value(fields, "name"), target_cents: target, allocated_cents: allocated,
        target_day: value(fields, "date"), priority: Number(value(fields, "priority")),
        monthly_cents: parseCents(value(fields, "monthly") || "0"),
      });
    })) close();
  }}>
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField label="Goal name" name="name" required maxLength={100} defaultValue={initial?.name} />
      <TextField label="Target date" name="date" type="date" required defaultValue={initial?.target_day} />
      <TextField label="Target (USD)" name="target" inputMode="decimal" required defaultValue={initial && decimal(initial.target_cents)} />
      <TextField label="Already reserved (USD)" name="allocated" inputMode="decimal" defaultValue={initial && decimal(initial.allocated_cents)} />
      <Choice label="Priority" name="priority" defaultValue={initial?.priority ?? 2}>
        {priorities.map((label, index) => <option value={index + 1} key={label}>{label}</option>)}
      </Choice>
      <TextField label="Monthly pace (optional)" name="monthly" inputMode="decimal" defaultValue={initial && decimal(initial.monthly_cents)} />
    </div>
    <p className="text-xs text-muted">Only the amount already reserved comes out of your available funds. Monthly pace estimates a finish date.</p>
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="primary">Save goal</Button>
      <Button onClick={close}>Cancel</Button>
      {initial && <Button variant="danger" onClick={async () => {
        if (confirm("Remove this goal and release its virtual reservation?") && await save(() => repo.removePlanningItem("goals", id))) close();
      }}>Remove goal</Button>}
    </div>
  </form>;
}

export function Goals({ ledger, today, repo, save, openBudget }: Controls & {
  ledger: Ledger; today: string; openBudget: () => void;
}) {
  const [editing, setEditing] = useState<SavingsGoal | "new" | null>(null);
  const result = forecast(ledger, today);
  const reserved = ledger.goals.reduce((sum, goal) => sum + goal.allocated_cents, 0);
  return <div className="space-y-4">
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm text-muted">Reserved across goals</h2>
          <p className="text-2xl font-semibold tabular-nums">{dollars(reserved)}</p>
        </div>
        <Button variant="primary" onClick={() => setEditing("new")}>New goal</Button>
      </div>
      <p className="mt-3 text-sm text-muted">Goals reserve money within the accounts in your plan. Add each dollar to one goal only.</p>
      {result.issue !== null ? <div className="mt-3 space-y-2 text-sm">
        <p>{result.issue}</p><Button size="sm" onClick={openBudget}>Open Budget</Button>
      </div> : <p className="mt-3 text-sm text-muted">
        {result.estimated && "Includes older or estimated balances. "}
        {result.lowest < 0 ? `Projected gap of ${dollars(-result.lowest)}. Review reservations and bills before adding more.` :
          `Up to ${dollars(result.lowest)} available for extra contributions through ${ledger.plan?.end_day}. Suggestions use priority, then target date.`}
      </p>}
    </Card>
    {editing && <Card>
      <CardHeader title={editing === "new" ? "New savings goal" : "Edit savings goal"} />
      <GoalForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? undefined : editing}
        close={() => setEditing(null)} repo={repo} save={save} />
    </Card>}
    <div className="grid gap-4 md:grid-cols-2">
      {goalOrder(ledger.goals).map(goal => {
        const extra = result.suggestions?.find(item => item.goal.id === goal.id)?.suggestion;
        return <Card key={goal.id} className="min-w-0 space-y-3">
          <GoalProgress goal={goal} />
          <p className="text-sm">{priorities[goal.priority - 1]} priority · {dollars(goal.target_cents - goal.allocated_cents)} left</p>
          <p className="text-sm text-muted">Estimated finish · {completion(goal, today)}
            {goal.monthly_cents > 0 && goal.allocated_cents < goal.target_cents && " at " + dollars(goal.monthly_cents) + "/month"}
          </p>
          {extra !== undefined && goal.allocated_cents < goal.target_cents &&
            <p className="text-sm text-accent-strong">Suggested one-time contribution · {dollars(extra)}</p>}
          <Button size="sm" aria-label={"Edit goal " + goal.name} onClick={() => setEditing(goal)}>Edit goal</Button>
        </Card>;
      })}
    </div>
  </div>;
}
