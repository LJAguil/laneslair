import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { dollars, key, validDay, type Ledger, type Transaction } from "@/lib/finances/model";
import { breakdown, periods, report, shiftPeriod, type Breakdown, type Period, type Purpose, type Purposes, type Report } from "@/lib/finances/statistics";
import { cn, pluralize } from "@/lib/utils";
import { Choice, TextField } from "./forms";
import { SpendingCalendar } from "./spending-calendar";
import { TransactionLine } from "./transactions";

interface Detail {
  name: string;
  rows: Transaction[];
  amounts?: Map<string, number>;
}
type Explore = (detail: Detail) => void;

function Bar({ value, max, color = "bg-accent" }: { value: number; max: number; color?: string }) {
  return <span className="block h-2 overflow-hidden rounded-full bg-raised" aria-hidden="true">
    <span className={cn("block h-full rounded-full", color)} style={{ width: Math.abs(value) / max * 100 + "%" }} />
  </span>;
}

function SpendingGroups({ groups, explore }: { groups: Breakdown[]; explore: Explore }) {
  const peak = groups.reduce((max, group) => Math.max(max, Math.abs(group.cents)), 1);
  if (!groups.length) return <p className="text-sm text-muted">No purchases or refunds in this period.</p>;
  return <ul className="max-h-80 overflow-auto">
    {groups.map(group => <li key={group.name}>
      <button type="button" onClick={() => explore(group)} className="w-full space-y-2 rounded-lg p-2 text-left text-sm hover:bg-hover">
        <span className="flex flex-wrap justify-between gap-2">
          <span className="min-w-0 break-words">{group.name}</span>
          <span className="tabular-nums">{dollars(group.cents)}</span>
        </span>
        <Bar value={group.cents} max={peak} color={group.cents < 0 ? "bg-success" : "bg-accent"} />
      </button>
    </li>)}
  </ul>;
}

function CashFlow({ data }: { data: Report }) {
  const { summary } = data;
  const metrics = [
    ["Income", summary.income], ["Expenses", summary.expenses], ["Refunds", summary.refunds],
    ["Net spending", summary.netSpending], ["Daily average", summary.daily], ["Monthly average", summary.monthly],
  ] as const;
  return <Card>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="text-sm text-muted">Recorded cash flow</h2>
        <p className="mt-1 text-3xl font-semibold tabular-nums">{summary.days ? dollars(summary.flow) : "—"}</p>
      </div>
      <p className="text-xs text-muted">{data.range.start} – {data.range.end}</p>
    </div>
    <dl className="my-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
      {metrics.map(([label, value]) => <div key={label}>
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="break-words text-lg font-medium tabular-nums">{summary.days && value !== null ? dollars(value) : "—"}</dd>
      </div>)}
    </dl>
    <p className="text-xs text-muted">Averages use net spending across {pluralize(summary.days, "recorded day")} and {pluralize(summary.months, "recorded month")}. Missing dates are excluded. Coverage may be partial.</p>
  </Card>;
}

function Trends({ series, explore }: { series: Report["series"]; explore: Explore }) {
  if (!series.length) return null;
  const peak = series.reduce((max, point) => Math.max(max, point.income, point.expenses), 1);
  return <Card>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Income and spending</h3>
        <p className="text-xs"><span className="text-success">Income</span> · <span className="text-accent-strong">Expenses</span> · Cash flow</p>
      </div>
      <ul className="max-h-72 overflow-auto">
        {series.slice().reverse().map(point => <li key={point.label}>
          <button type="button" className="grid w-full gap-2 rounded-lg px-1 py-2 text-left hover:bg-hover sm:grid-cols-[8rem_1fr]"
            onClick={() => explore({ name: point.label, rows: point.rows })}>
            <span className="flex flex-wrap justify-between gap-1 text-sm sm:flex-col">
              {point.label}<span className="font-medium tabular-nums">{dollars(point.flow)}</span>
            </span>
            <span className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-right text-xs tabular-nums">
              <Bar value={point.income} max={peak} color="bg-success" />
              <span className="text-success"><span className="sr-only">Income </span>{dollars(point.income)}</span>
              <Bar value={point.expenses} max={peak} />
              <span className="text-accent-strong"><span className="sr-only">Expenses </span>{dollars(point.expenses)}</span>
            </span>
          </button>
        </li>)}
      </ul>
      <p className="mt-2 text-xs text-muted">Cash flow includes refunds. Select a row to inspect its records.</p>
  </Card>;
}

function Comparisons({ data, explore }: { data: Report; explore: Explore }) {
  const current = data.comparisons[0].spending;
  return <Card>
    <CardHeader title="Monthly comparison" description="Net spending for the selected month and comparable dates." />
    <ul className="divide-y divide-line">{data.comparisons.map((item, index) => {
      const delta = current !== null && item.spending !== null ? current - item.spending : null;
      return <li key={item.start}>
        <button type="button" className="w-full rounded-lg py-3 text-left enabled:hover:bg-hover" disabled={!item.rows.length}
          onClick={() => explore({ name: item.start + " – " + item.end, rows: item.rows })}>
          <span className="flex flex-wrap justify-between gap-2 text-sm">
            {["Selected month", "Previous month", "A year earlier"][index]}
            <span className="font-medium tabular-nums">{item.spending === null ? "No records" : dollars(item.spending)}</span>
          </span>
          <span className="block text-xs text-muted">{item.start} – {item.end}</span>
          {index > 0 && delta !== null && <span className="mt-1 block text-xs text-accent-strong">
            {delta === 0 ? "Same net spending" : dollars(Math.abs(delta)) + (delta > 0 ? " more" : " less") + " in selected month"}
          </span>}
        </button>
      </li>;
    })}</ul>
  </Card>;
}

function PurposePanel({ data, explore, purposes, assign }: {
  data: Report; explore: Explore; purposes: Purposes; assign: (next: Purposes) => void;
}) {
  return <Card>
    <CardHeader title="Essential and discretionary" description="Choose how to group categories for this visit." />
    <SpendingGroups groups={breakdown(data.rows, "purpose", purposes)} explore={explore} />
    {!!data.categories.length && <details className="mt-3">
      <summary className="cursor-pointer text-sm text-accent-strong">Classify categories</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {data.categories.map(group => <Choice key={group.name} label={group.name}
          value={purposes.get(key(group.name)) ?? "Unclassified"}
          onChange={e => assign(new Map(purposes).set(key(group.name), e.target.value as Purpose))}>
          {["Unclassified", "Essential", "Discretionary"].map(label => <option key={label}>{label}</option>)}
        </Choice>)}
      </div>
    </details>}
  </Card>;
}

function RegularCharges({ data, explore, subscriptions, mark }: {
  data: Report; explore: Explore; subscriptions: Set<string>; mark: (next: Set<string>) => void;
}) {
  const selected = data.recurring.filter(item => subscriptions.has(item.id));
  const outlay = selected.reduce((sum, item) => sum + item.rows.length * item.cents, 0);
  return <Card>
    <CardHeader title="Possible recurring expenses" description="Three equal charges from a merchant at weekly, monthly or annual intervals. Confirm subscriptions for this visit." />
    {selected.length > 0 && <p className="text-sm text-accent-strong">{pluralize(selected.length, "subscription")} · {dollars(outlay)} charged in this period</p>}
    {!data.recurring.length && <p className="text-sm text-muted">No matching patterns in this period.</p>}
    {data.recurring.map(item => <div key={item.id} className="mt-2 border-t border-line pt-2">
      <button type="button" className="w-full break-words text-left text-sm hover:text-accent-strong"
        onClick={() => explore({ name: item.merchant, rows: item.rows })}>
        {item.merchant} · {dollars(item.cents)}
        <span className="block text-xs text-muted">{item.cadence} · {pluralize(item.rows.length, "charge")} in period · {dollars(item.cents * item.rows.length)}</span>
      </button>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={subscriptions.has(item.id)} onChange={e => {
          const next = new Set(subscriptions);
          if (e.target.checked) next.add(item.id);
          else next.delete(item.id);
          mark(next);
        }} /> Subscription
      </label>
    </div>)}
  </Card>;
}

export function FinanceStatistics({ ledger, today, openDay }: {
  ledger: Ledger; today: string; openDay: (date: string) => void;
}) {
  const [period, setPeriod] = useState<Period>("Month");
  const [anchor, setAnchor] = useState(today);
  const [detail, explore] = useState<Detail | null>(null);
  const [purposes, assign] = useState<Purposes>(new Map());
  const [subscriptions, mark] = useState(new Set<string>());
  const data = useMemo(() => report(ledger, period, anchor, today), [ledger, period, anchor, today]);
  const next = shiftPeriod(period, anchor, 1);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Report period">
        {periods.map(label => <Button key={label} size="sm" className="max-sm:min-h-11 max-sm:px-2 max-sm:text-xs" aria-pressed={label === period}
          variant={label === period ? "primary" : "ghost"} onClick={() => setPeriod(label)}>{label}</Button>)}
      </div>
      <div className="flex min-w-0 flex-wrap items-end gap-1">
        {period !== "All time" && <Button size="icon" aria-label="Previous period" onClick={() => setAnchor(shiftPeriod(period, anchor, -1))}>
          <ChevronLeft size={17} />
        </Button>}
        <TextField label="Selected date" type="date" max={today} value={anchor} onChange={e => {
          const date = e.target.value;
          if (validDay(date) && date <= today) setAnchor(date);
        }} />
        {period !== "All time" && <Button size="icon" aria-label="Next period" disabled={data.range.end === today}
          onClick={() => setAnchor(next > today ? today : next)}>
          <ChevronRight size={17} />
        </Button>}
      </div>
    </div>
    <CashFlow data={data} />
    <SpendingCalendar history={data.history} today={today} anchor={anchor} select={setAnchor} openDay={openDay} />
    <Trends series={data.series} explore={explore} />
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="min-w-0">
        <CardHeader title="Net spending by category" description="Includes each category’s share of split transactions." />
        <SpendingGroups groups={data.categories} explore={explore} />
      </Card>
      <Card className="min-w-0">
        <CardHeader title="Net spending by merchant" description="Groups purchases and refunds by display name." />
        <SpendingGroups groups={data.merchants} explore={explore} />
      </Card>
      <Comparisons data={data} explore={explore} />
      <Card className="min-w-0">
        <CardHeader title="Largest purchases" />
        <ul>{data.purchases.slice(0, 5).map(t => <li key={t.id}>
          <button type="button" className="flex min-h-12 w-full flex-wrap justify-between gap-2 py-2 text-left text-sm hover:text-accent-strong"
            onClick={() => explore({ name: t.merchant, rows: [t] })}>
            <span className="min-w-0 break-words">{t.merchant}<span className="block text-xs text-muted">{t.day}</span></span>
            <span className="tabular-nums">{dollars(t.cents)}</span>
          </button>
        </li>)}</ul>
        {!data.purchases.length && <p className="text-sm text-muted">No purchases recorded.</p>}
      </Card>
      <PurposePanel data={data} explore={explore} purposes={purposes} assign={assign} />
      <RegularCharges data={data} explore={explore} subscriptions={subscriptions} mark={mark} />
    </div>
    <Card>
      <CardHeader title="Balance history" description="Dated account snapshots in this period." />
      <ul className="max-h-64 divide-y divide-line overflow-auto">
        {data.balances.map(b => <li key={b.account + b.day} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
          <span className="min-w-0 break-words">{b.account} · {b.day}</span>
          <span className="tabular-nums">{b.basis} · {dollars(b.cents)}</span>
        </li>)}
      </ul>
      {!data.balances.length && <p className="text-sm text-muted">Record a balance in Overview to see it here.</p>}
    </Card>
    <Dialog open={!!detail} title="Transaction details" onClose={() => explore(null)}>
      {detail && <div className="max-h-[65dvh] overflow-y-auto">
        <h3 className="break-words font-semibold">{detail.name}</h3>
        <ul>{detail.rows.map(row => <TransactionLine key={row.id} row={row}
          action={detail.amounts && <span className="text-xs text-accent-strong">Counted {dollars(detail.amounts.get(row.id) ?? 0)}</span>} />)}</ul>
      </div>}
    </Dialog>
  </div>;
}
