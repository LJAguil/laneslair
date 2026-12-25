"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { addDays, localToday } from "@/lib/dates";
import { allocations, budgetUsed, dollars, totals, type Budget, type Ledger } from "@/lib/finances/model";
import { goalOrder, latestBalances, upcoming } from "@/lib/finances/planning";
import { ForecastSummary, Planning } from "./planning";
import { GoalProgress, Goals } from "./goals";
import type { FinanceRepository } from "@/lib/finances/repository";
import { BalanceForm, BudgetForm, type Controls, type Save } from "./forms";
import { Transactions, TransactionLine } from "./transactions";
import { FinanceStatistics } from "./statistics";
import { SheetSync } from "./sheet-sync";

const tabs = ["Overview", "Transactions", "Budget", "Statistics", "Goals"] as const;
type Tab = typeof tabs[number];
function download(ledger: Ledger) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 2, currency: "USD", ...ledger }, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "lanes-lair-finances.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function BudgetSummary({ budget, ledger }: {
  budget: Budget;
  ledger: Ledger
}) {
  const used = budgetUsed(budget, ledger.transactions);
  return <div className="min-w-0">
    <p className="break-words font-medium">{budget.category}</p>
    <p className="text-xs text-subtle">{budget.start_day} – {budget.end_day} · {budget.cost_type}</p>
    <p className="mt-1 text-sm">{dollars(used)} used · {budget.limit_cents === null ? "Track only" : dollars(budget.limit_cents - used) + " remaining"}</p>
    {budget.limit_cents !== null && budget.limit_cents > 0 && <progress
      className="mt-1 h-1.5 w-full accent-accent"
      aria-label={budget.category + " budget used"}
      max={budget.limit_cents}
      value={Math.max(0, Math.min(used, budget.limit_cents))} />}
  </div>;
}

function Budgets({ ledger, today, ...controls }: Controls & {
  ledger: Ledger;
  today: string
}) {
  const [editor, setEditor] = useState<Budget | "new" | null>(null);
  return <Card>
    <CardHeader
      title="Category budgets"
      description="Set one limit for the whole period, including a plan funded by a single lump sum."
      action={<Button onClick={() => setEditor("new")}>New budget</Button>} />
    {editor && <BudgetForm
      key={editor === "new" ? "new" : editor.id}
      budget={editor === "new" ? undefined : editor}
      today={today}
      close={() => setEditor(null)}
      {...controls} />}
    {!ledger.budgets.length && !editor && <p className="text-sm text-muted">Choose a category and the dates your money needs to cover.</p>}
    {ledger.budgets.map(b => <div key={b.id} className="mt-4 grid gap-2 border-t border-line pt-3 sm:grid-cols-[1fr_auto]">
      <BudgetSummary budget={b} ledger={ledger} />
      <div className="flex items-start gap-2">
        <span className="text-xs text-muted">
          {b.end_day < today ? "Past" : b.start_day > today ? "Upcoming" : "Active"}
        </span>
        <Button size="sm" onClick={() => setEditor(b)}>Edit</Button>
      </div>
    </div>)}
  </Card>;
}

function MonthTotals({ ledger, today }: {
  ledger: Ledger;
  today: string
}) {
  const month = ledger.transactions.filter(t => t.day.slice(0, 7) === today.slice(0, 7) && t.day <= today);
  const summary = totals(month);
  return <Card>
    <CardHeader title="Month to date" description={"Recorded transactions through " + today} />
    {month.length ? <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {Object.entries({ "Income": summary.income, "Expenses": summary.expenses, "Refunds": summary.refunds, "Net spending": summary.netSpending }).map(([label, v]) => <div key={label}>
        <dt className="text-xs text-subtle">{label}</dt>
        <dd className="text-xl font-medium tabular-nums">{dollars(v)}</dd>
      </div>)}
    </dl> :
      <p className="text-sm text-muted">No transactions recorded this month.</p>}
  </Card>;
}

function Overview({ ledger, today, open, ...controls }: Controls & {
  ledger: Ledger;
  today: string;
  open: (t: Tab) => void
}) {
  const latest = latestBalances(ledger.balances, today);
  const bills = upcoming(ledger.schedule, today, addDays(today, 30)).filter(event => event.item.kind === "bill");
  const budgets = ledger.budgets.filter(b => b.start_day <= today && today <= b.end_day);
  return <div className="space-y-4">
    <Card className="border-accent/30">
      <CardHeader title="Account balances" description="Your latest dated balance for each account." />
      {latest.size ? <dl className="grid gap-4 sm:grid-cols-2">
        {[...latest.values()].map(b => <div key={b.account}>
          <dt className="break-words text-sm text-muted">{b.account}</dt>
          <dd className="mt-1 text-3xl font-semibold tabular-nums">{dollars(b.cents)}</dd>
          <dd className="mt-1 text-xs text-subtle">{b.basis === "confirmed" ? "Confirmed" : "Estimated"} · {b.day}</dd>
        </div>)}
      </dl> :
        <p className="text-sm text-muted">Record a balance from your account to establish a starting point.</p>}
      <details className="mt-4">
        <summary className="cursor-pointer text-sm text-accent-strong">Record a balance</summary>
        <BalanceForm {...controls} today={today} />
      </details>
    </Card>
    {!ledger.planningUnavailable && <Card>
      <CardHeader title="Runway" action={<Button size="sm" onClick={() => open("Budget")}>Plan spending</Button>} />
      <ForecastSummary ledger={ledger} today={today} />
    </Card>}
    <MonthTotals ledger={ledger} today={today} />
    {!ledger.planningUnavailable && <div className="grid gap-4 lg:grid-cols-2">
      <Card className="min-w-0">
        <CardHeader title="Upcoming bills" description="Next 30 days and overdue bills" />
        {!bills.length && <p className="text-sm text-muted">No bills scheduled in this window.</p>}
        <ul className="max-h-56 divide-y divide-line overflow-auto">
          {bills.map(({ item, day }) => <li key={item.id + day} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
            <span className="min-w-0 break-words">{item.name} · {day < today ? "Overdue " : ""}{day}</span>
            <span>{dollars(item.cents)}</span>
          </li>)}
        </ul>
      </Card>
      <Card className="min-w-0">
        <CardHeader title="Savings goals" action={<Button size="sm" onClick={() => open("Goals")}>Manage</Button>} />
        {!ledger.goals.length && <p className="text-sm text-muted">Reserve part of your balance for a goal.</p>}
        <div className="space-y-4">{goalOrder(ledger.goals).slice(0, 3).map(goal => <GoalProgress key={goal.id} goal={goal} />)}</div>
      </Card>
    </div>}
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title="Remaining budget" action={<Button size="sm" onClick={() => open("Budget")}>Budgets</Button>} />
        <div className="space-y-4">
          {budgets.map(b => <BudgetSummary key={b.id} ledger={ledger} budget={b} />)}
        </div>
        {!budgets.length && <p className="text-sm text-muted">No category budgets cover today.</p>}
      </Card>
      <Card>
        <CardHeader
          title="Recent transactions"
          action={<Button size="sm" onClick={() => open("Transactions")}>View all</Button>} />
        <ul>{ledger.transactions.slice(0, 4).map(t => <TransactionLine key={t.id} row={t} />)}</ul>
        {!ledger.transactions.length && <p className="text-sm text-muted">Add a transaction or preview a CSV to start your ledger.</p>}
      </Card>
    </div>
  </div>;
}

export function FinanceWorkspace({ repo }: {
  repo: FinanceRepository
}) {
  const [today] = useState(localToday);
  const [tab, setTab] = useState<Tab>("Overview"), [initialDay, setInitialDay] = useState("");
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem("finance-hide") === "yes"; } catch { return false; } });
  const [ledger, setLedger] = useState<Ledger | null>(null), [message, setMessage] = useState(""), [error, setError] = useState("");
  const [attempt, retry] = useState(0), [busy, setBusy] = useState(false);
  const generation = useRef(0), saving = useRef(false);
  useEffect(() => {
    const current = ++generation.current;
    repo.load().then(result => { if (current === generation.current) setLedger(result); })
      .catch(() => { if (current === generation.current) setError("Finances could not load. Check your connection and finance database setup."); });
    return () => { generation.current = current + 1; };
  }, [repo, attempt]);
  const save: Save = async operation => {
    if (saving.current) return false;
    const current = generation.current;
    saving.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const notice = await operation();
      if (current !== generation.current) return false;
      try {
        const next = await repo.load();
        if (current !== generation.current) return false;
        setLedger(next);
        setMessage(notice || "Saved.");
      } catch {
        if (current !== generation.current) return false;
        setLedger(null);
        setError("Saved, but the updated ledger could not load. Retry loading.");
      }
      return true;
    } catch (cause) {
      if (current === generation.current) setError(cause instanceof Error ? cause.message : "Could not save.");
      return false;
    } finally {
      saving.current = false;
      if (current === generation.current) setBusy(false);
    }
  };
  const controls = { save, repo };
  const open = (next: Tab, day = "") => {
    setInitialDay(day);
    setTab(next);
    setError("");
    setMessage("");
  };
  const categories = new Set(ledger ? [...ledger.transactions.flatMap(t => allocations(t).map(p => p.category)),
  ...ledger.budgets.map(b => b.category), ...ledger.rules.map(r => r.category)] : []);
  return <section className="mx-auto min-w-0 max-w-5xl">
    <PageHeader
      title="Finances"
      actions={<Button
        aria-pressed={hidden}
        onClick={() => {
          const next = !hidden;
          setHidden(next);
          try { localStorage.setItem("finance-hide", next ? "yes" : "no"); } catch {/* Preference is optional. */ }
        }}>
        {hidden ? <Eye size={16} /> : <EyeOff size={16} />}
        {hidden ? "Show finances" : "Hide balances"}
      </Button>} />
    {hidden ? <Card><p className="text-sm text-muted">Financial details are hidden on this device.</p></Card> : <>
      <nav aria-label="Finance sections" className="mb-5 flex flex-wrap justify-between border-b border-line pb-2 sm:justify-start sm:gap-1">
        {tabs.map(t => <Button
          key={t}
          size="sm"
          className="max-sm:min-h-11 max-sm:px-1.5 max-sm:text-xs"
          disabled={busy || !ledger}
          aria-current={tab === t ? "page" : undefined}
          variant={tab === t ? "secondary" : "ghost"}
          onClick={() => open(t)}>
          {t}
        </Button>)}
      </nav>
      {error && <p role="alert" className="mb-3 rounded-lg border border-danger/40 p-3 text-sm">{error}</p>}
      {message && <p role="status" className="mb-3 text-sm text-accent-strong">{message}</p>}
      {!ledger && (error ? <Button onClick={() => {
        setError("");
        retry(n => n + 1);
      }}>Retry loading</Button> : <p role="status">Loading finance records…</p>)}
      {ledger && <fieldset disabled={busy} className="min-w-0 space-y-4">
        <datalist id="finance-categories">
          {[...categories].sort().map(c => <option key={c} value={c} />)}
        </datalist>
        <datalist id="finance-accounts">
          {[...new Set(ledger.balances.map(b => b.account))].map(a => <option key={a} value={a} />)}
        </datalist>
        <SheetSync {...controls} tab={tab} />
        {tab === "Overview" && <Overview {...controls} ledger={ledger} today={today} open={open} />}
        {tab === "Transactions" && <Transactions key={initialDay} {...controls} ledger={ledger} today={today} initialDay={initialDay} />}
        {tab === "Budget" && <>
          {!ledger.planningUnavailable && <Planning {...controls} ledger={ledger} today={today} />}
          <Budgets {...controls} ledger={ledger} today={today} />
        </>}
        {tab === "Statistics" && <FinanceStatistics ledger={ledger} today={today} openDay={day => open("Transactions", day)} />}
        {tab === "Goals" && (ledger.planningUnavailable
          ? <Card>Goals and forecasts need the Phase 3 database setup.</Card>
          : <Goals {...controls} ledger={ledger} today={today} openBudget={() => open("Budget")} />)}
        {tab === "Overview" && <details className="text-sm text-muted">
          <summary className="cursor-pointer">Export finance data</summary>
          <p className="my-2">Downloads your finance records, including amounts, notes and import IDs, as a private JSON file.
            {ledger.planningUnavailable && " Planning data is unavailable and excluded."}</p>
          <Button onClick={() => download(ledger)}>Download JSON</Button>
        </details>}
      </fieldset>}
    </>}
  </section>;
}
