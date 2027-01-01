"use client";

import { MoonStar, NotebookPen } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { TaskList } from "@/components/tasks/task-list";
import { Card, CardHeader } from "@/components/ui/card";
import { dailyReview } from "@/lib/daily-review";
import { formatTime } from "@/lib/dates";
import { dueTomorrow, eveningHabits } from "@/lib/evening";
import { isOpen } from "@/lib/selectors";
import { useAppState } from "@/lib/store/app-store";
import { OptionalJourney } from "@/components/journey/picks";

export function EveningWrap() {
  const { tasks, today, tasksStatus, focus, focusStatus, habits, habitsStatus, journalDates = [], journalIndexStatus } = useAppState();
  const ready = tasksStatus === "ready";
  const review = dailyReview(tasks, today, focusStatus === "ready" && focus?.date === today ? focus.taskId : null);
  const tomorrow = ready ? dueTomorrow(tasks, today) : [];
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const expanded = expandedDay === today;
  const progress = habitsStatus === "ready" ? eveningHabits(habits, today) : null;
  const written = journalIndexStatus === "ready" && journalDates.some(entry => entry.date === today);
  const message = ready && review.focus?.status === "done"
    ? "You finished your main focus. What helped you get it done?"
    : progress && progress.total > 0 && progress.met === progress.total
      ? "You hit every habit target today. Which one felt easiest?"
      : ready && review.completed.length > 0
        ? "You finished work today. What made tomorrow a little easier?"
        : progress?.tracked
          ? "You took time to track your day. What did you notice?"
          : ready && tomorrow.length > 0
            ? "Tomorrow has a deadline. What small step would help you get started?"
            : "What’s one moment from today you’d like to remember?";

  return <Card className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
    <CardHeader title="Close out the day" icon={<MoonStar className="size-5" />} />
    <dl className="grid grid-cols-2 gap-3 rounded-xl border border-line p-3 text-sm">
      <div>
        <dt className="text-muted">Tasks finished</dt>
        <dd className="text-xl font-semibold tabular-nums">{ready ? review.completed.length : "—"}</dd>
      </div>
      <div>
        <dt className="text-muted">Habit targets met</dt>
        <dd className="text-xl font-semibold tabular-nums">{progress ? progress.total ? `${progress.met} / ${progress.total}` : <span className="text-sm">No targets</span> : "—"}</dd>
      </div>
    </dl>
    {progress && habits.some(h => h.isActive && h.trackOnly) && <p className="text-sm text-muted">Just track · {progress.tracked} {progress.tracked === 1 ? "habit" : "habits"} logged</p>}
    {!progress && <p className="text-sm text-muted">{habitsStatus === "loading" ? "Loading habits…" : "Habit progress unavailable."}</p>}
    {!ready ? <TaskList tasks={[]} /> : <>
      {review.completed.length > 0 && <details>
        <summary className="cursor-pointer py-2 text-sm text-accent-strong">See completed work</summary>
        <TaskList tasks={review.completed} compact />
      </details>}
      {focusStatus !== "ready" && <p className="text-xs text-muted">Today’s focus is unavailable.</p>}
      {review.focus && (isOpen(review.focus)
        ? <div><h3 className="text-sm font-medium">Still on your mind</h3><TaskList tasks={[review.focus]} compact /></div>
        : <p className="break-words text-sm">{review.focus.status === "done" ? "Focus finished" : "Focus cancelled"} · {review.focus.title}</p>)}
      <div className="border-t border-line pt-3 text-sm">
        <h3 className="font-semibold">Due tomorrow{tomorrow.length > 0 && ` · ${tomorrow.length}`}</h3>
        {tomorrow.length === 0 ? <p className="mt-1 text-muted">No tasks due tomorrow.</p> :
          <ul className="mt-2 space-y-2">{(expanded ? tomorrow : tomorrow.slice(0, 3)).map(task =>
            <li key={task.id} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words">{task.title}</span>
              <span className="shrink-0 text-xs text-muted">{task.dueTime ? formatTime(`${task.dueDate}T${task.dueTime}`) : "Any time"}</span>
            </li>)}</ul>}
        {tomorrow.length > 3 && <button type="button" aria-expanded={expanded} className="min-h-11 text-accent-strong underline"
          onClick={() => setExpandedDay(expanded ? null : today)}>
          {expanded ? "Show fewer deadlines" : `Show all ${tomorrow.length} deadlines`}
        </button>}
      </div>
    </>}
    <OptionalJourney mode="evening" />
    <div className="rounded-xl bg-accent/10 px-4 pt-3 text-sm">
      <p>{message}</p>
      {!written && <p className="mt-2 text-xs text-muted">{journalIndexStatus === "ready" ? "No entry saved today." :
        journalIndexStatus === "loading" ? "Checking today’s journal…" : "Journal status unavailable."}</p>}
      <Link href={`/journal?date=${today}`} className="inline-flex min-h-11 items-center gap-2 text-accent-strong underline">
        <NotebookPen className="size-4" aria-hidden="true" />
        {written ? "Entry saved · Revisit today’s journal" : "Reflect in Journal"}
      </Link>
    </div>
  </Card>;
}
