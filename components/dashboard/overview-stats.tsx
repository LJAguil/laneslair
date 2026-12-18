"use client";

import { AlertTriangle, CalendarCheck, CheckCircle2, ListTodo, type LucideIcon } from "lucide-react";
import { taskStats } from "@/lib/selectors";
import { useAppState } from "@/lib/store/app-store";
import { cn } from "@/lib/utils";

interface Stat {
  label: string;
  short?: string;
  value: number | null;
  icon: LucideIcon;
  iconClass: string;
}

/** Keep all four counts on one line, including on a phone. */
export function OverviewStats() {
  const { tasks, tasksStatus, today, now } = useAppState();
  const s = taskStats(tasks, today, now);
  // Show a dash, not a misleading 0, while tasks are loading or failed to load.
  const v = (n: number) => (tasksStatus === "ready" ? n : null);

  const stats: Stat[] = [
    { label: "Outstanding", short: "Open", value: v(s.outstanding), icon: ListTodo, iconClass: "text-accent-strong bg-accent-soft" },
    { label: "Due today", value: v(s.dueToday), icon: CalendarCheck, iconClass: "text-warning bg-warning/10" },
    { label: "Overdue", value: v(s.overdue), icon: AlertTriangle, iconClass: "text-danger bg-danger/10" },
    { label: "Completed today", short: "Done today", value: v(s.completedToday), icon: CheckCircle2, iconClass: "text-success bg-success/10" },
  ];

  return (
    <section aria-label="Daily overview">
      <dl className="grid grid-cols-4 gap-px bg-line">
        {stats.map(({ label, short, value, icon: Icon, iconClass }) => (
          <div key={label} className="flex min-w-0 items-center justify-center gap-3 bg-panel px-1 py-3 md:justify-start md:px-3">
            <span className={cn("hidden size-9 shrink-0 place-items-center rounded-xl md:grid", iconClass)} aria-hidden="true">
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 text-center md:text-left">
              <dt className="text-xs text-muted max-[360px]:text-[11px] sm:text-sm">
                {short ? <><span className="sm:hidden">{short}</span><span className="hidden sm:inline">{label}</span></> : label}
              </dt>
              <dd className="text-xl font-semibold tabular-nums">
                {value ?? (
                  <>
                    <span aria-hidden="true" className="text-subtle">–</span>
                    <span className="sr-only">{tasksStatus === "loading" ? "Loading" : "Unavailable"}</span>
                  </>
                )}
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}
