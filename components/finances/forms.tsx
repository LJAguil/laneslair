import { useId, useState, type ComponentProps, type ReactNode, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { categorize, decimal, key, kinds, parseCents, periodEnd, type Budget, type Rule, type Transaction } from "@/lib/finances/model";
import type { FinanceRepository } from "@/lib/finances/repository";

export type Save = (operation: () => Promise<string | void>) => Promise<boolean>;
export interface Controls {
  repo: FinanceRepository;
  save: Save
}

export const value = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
export function TextField({ label, ...props }: ComponentProps<typeof Input> & {
  label: string
}) {
  const id = useId();
  return <Field label={label} htmlFor={id}><Input {...props} id={id} /></Field>;
}

export function Choice({ label, children, ...props }: ComponentProps<typeof Select> & {
  label: string;
  children: ReactNode
}) {
  const id = useId();
  return <Field label={label} htmlFor={id}><Select {...props} id={id}>{children}</Select></Field>;
}

const submitData = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return new FormData(event.currentTarget);
};
export function EntryForm({ initial, today, rules, repo, save, close }: Controls & {
  initial?: Transaction;
  today: string;
  rules: Rule[];
  close: () => void
}) {
  const [id] = useState(() => initial?.id ?? crypto.randomUUID());
  const [parts, setParts] = useState(() => initial?.splits.map(p => ({ category: p.category, amount: decimal(p.cents) })) ?? []);
  return <form
    className="space-y-3"
    onSubmit={async event => {
      const f = submitData(event);
      if (await save(async () => {
        const cents = parseCents(value(f, "amount"));
        if (!cents) throw new Error("Enter an amount greater than zero.");
        const raw = value(f, "raw");
        if (!raw) throw new Error("Enter a merchant or income source.");
        const fields = categorize(raw, value(f, "category"), rules);
        if (initial && raw === initial.raw_merchant) fields.merchant = initial.merchant;
        if (initial) fields.category = value(f, "category") || null;
        const splits = parts.map(p => ({ category: p.category.trim(), cents: parseCents(p.amount) }));
        if (splits.length && (splits.some(p => !p.category || !p.cents) || splits.reduce((sum, p) => sum + p.cents, 0) !== cents))
          throw new Error("Give each split a category and amount. The splits must add up to the transaction.");
        await repo.saveTransaction({
          ...fields,
          id,
          day: value(f, "day"),
          cents,
          kind: value(f, "kind") as Transaction["kind"],
          category: splits.length ? null : fields.category,
          splits,
          notes: value(f, "notes"),
          email_id: initial?.email_id ?? null
        });
      })) close();
    }}>
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField label="Merchant or source" name="raw" required maxLength={240} defaultValue={initial?.raw_merchant} />
      <TextField label="Date" name="day" type="date" required defaultValue={initial?.day ?? today} />
      <Choice label="Transaction type" name="kind" defaultValue={initial?.kind ?? "expense"}>
        {kinds.map(k => <option key={k} value={k}>{k === "withdrawal" ? "Cash withdrawal" : k}</option>)}
      </Choice>
      <TextField
        label="Amount (USD)"
        name="amount"
        required
        inputMode="decimal"
        defaultValue={initial && decimal(initial.cents)} />
      {!parts.length && <TextField
        label="Category"
        name="category"
        list="finance-categories"
        maxLength={80}
        defaultValue={initial?.category ?? ""}
        placeholder={initial ? "Uncategorized" : "Use merchant rule if blank"} />}
      <TextField label="Notes" name="notes" maxLength={4000} defaultValue={initial?.notes} />
    </div>
    {parts.map((p, i) => <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end" key={i}>
      <TextField
        label={`Split ${i + 1} category`}
        list="finance-categories"
        required
        maxLength={80}
        value={p.category}
        onChange={e => setParts(parts.map((v, j) => j === i ? { ...v, category: e.target.value } : v))} />
      <TextField
        label="Split amount (USD)"
        required
        inputMode="decimal"
        value={p.amount}
        onChange={e => setParts(parts.map((v, j) => j === i ? { ...v, amount: e.target.value } : v))} />
      <Button onClick={() => setParts(parts.filter((_, j) => i !== j))}>Remove split</Button>
    </div>)}
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setParts([...parts, { category: "", amount: "" }])}>Add split</Button>
      <Button variant="primary" type="submit">Save transaction</Button>
      <Button onClick={close}>Cancel</Button>
    </div>
  </form>;
}

export function RuleForm({ rule, repo, save }: Controls & {
  rule?: Rule
}) {
  return <form
    className="grid items-end gap-3 sm:grid-cols-2"
    onSubmit={e => {
      const f = submitData(e);
      void save(async () => { await repo.saveRule({ match_key: key(value(f, "match")), merchant: value(f, "merchant"), category: value(f, "category") }); });
    }}>
    <TextField
      label="Original merchant (exact match)"
      name="match"
      required
      readOnly={!!rule}
      maxLength={240}
      defaultValue={rule?.match_key} />
    <TextField label="Display merchant" name="merchant" required maxLength={240} defaultValue={rule?.merchant} />
    <TextField
      label="Default category"
      name="category"
      list="finance-categories"
      required
      maxLength={80}
      defaultValue={rule?.category} />
    <Button type="submit">Save rule</Button>
  </form>;
}

export function BudgetForm({ budget, today, repo, save, close }: Controls & {
  budget?: Budget;
  today: string;
  close: () => void
}) {
  const [id] = useState(() => budget?.id ?? crypto.randomUUID());
  const [start, setStart] = useState(budget?.start_day ?? today.slice(0, 7) + "-01");
  const [end, setEnd] = useState(budget?.end_day ?? periodEnd(start, 1));
  const setPeriod = (months: number) => {
    const anchor = start || today;
    const month = Number(anchor.slice(5, 7));
    const fromMonth = months === 3 ? Math.floor((month - 1) / 3) * 3 + 1 : month;
    const first = anchor.slice(0, 4) + "-" + String(fromMonth).padStart(2, "0") + "-01";
    setStart(first);
    setEnd(periodEnd(first, months));
  };
  return <form
    className="space-y-3"
    onSubmit={async e => {
      const f = submitData(e);
      if (await save(async () => {
        await repo.saveBudget({
          id,
          category: value(f, "category"),
          start_day: start,
          end_day: end,
          cost_type: value(f, "type") as Budget["cost_type"],
          limit_cents: value(f, "limit") ? parseCents(value(f, "limit")) : null
        });
      })) close();
    }}>
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setPeriod(1)}>Calendar month</Button>
      <Button onClick={() => setPeriod(3)}>Calendar quarter</Button>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField label="Start date" type="date" required value={start} onChange={e => setStart(e.target.value)} />
      <TextField label="End date" type="date" required min={start} value={end} onChange={e => setEnd(e.target.value)} />
      <TextField
        label="Category"
        name="category"
        list="finance-categories"
        required
        maxLength={80}
        defaultValue={budget?.category} />
      <TextField
        label="Period limit (USD)"
        name="limit"
        inputMode="decimal"
        placeholder="Leave blank to track only"
        defaultValue={budget?.limit_cents != null ? decimal(budget.limit_cents) : ""} />
      <Choice label="Expense pattern" name="type" defaultValue={budget?.cost_type ?? "variable"}>
        <option value="variable">Variable</option>
        <option value="fixed">Fixed</option>
      </Choice>
    </div>
    <div className="flex gap-2">
      <Button type="submit" variant="primary">Save budget</Button>
      <Button onClick={close}>Cancel</Button>
    </div>
  </form>;
}

export function BalanceForm({ today, repo, save }: Controls & {
  today: string
}) {
  return <form
    className="mt-3 grid items-end gap-3 sm:grid-cols-2"
    onSubmit={e => {
      const f = submitData(e);
      void save(async () => {
        await repo.saveBalance({
          account: value(f, "account"),
          day: value(f, "day"),
          basis: value(f, "basis") as "confirmed" | "estimated",
          cents: parseCents(value(f, "amount"), true)
        });
      });
    }}>
    <TextField label="Account name" name="account" list="finance-accounts" required maxLength={100} />
    <TextField label="Balance (USD)" name="amount" inputMode="decimal" required />
    <TextField label="As of" type="date" name="day" required max={today} defaultValue={today} />
    <Choice label="Balance source" name="basis">
      <option value="confirmed">Confirmed by me</option>
      <option value="estimated">My estimate</option>
    </Choice>
    <Button type="submit">Save balance</Button>
  </form>;
}
