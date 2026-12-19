"use client";

import { ArrowRight, CheckCircle2, Inbox, ListChecks, Target } from "lucide-react";
import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { CaptureForm } from "@/components/inbox/capture-form";
import { GoalsCard, HabitsCard, ProjectsCard } from "@/components/dashboard/dashboard-cards";
import { OverviewStats } from "@/components/dashboard/overview-stats";
import { WeeklyActivityCard } from "@/components/dashboard/weekly-activity-card";
import { TaskList } from "@/components/tasks/task-list";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { TaskDataError } from "@/lib/data/tasks";
import { isCheckedIn, isOpen, sortTasks } from "@/lib/selectors";
import { useAppActions, useAppState } from "@/lib/store/app-store";
import { relevantTasks } from "@/lib/today";
import { UpcomingReminders } from "./upcoming-reminders";
import { FeaturedPuzzleCard as PuzzleCard } from "@/components/play/featured-puzzle-card";
import { captureIsUnsorted } from "@/lib/journal";
import { DailyPlanning } from "./daily-planning";
import { EveningWrap } from "./evening-wrap";
import { TodayCustomization, TodayShortcuts } from "./today-customization";
import { useDailyPreferences } from "./daily-preferences-provider";
import { Vesper } from "./vesper";

export function TodayView({ discover }: { discover?: ReactNode }) {
  const { value: preferences } = useDailyPreferences();
  const { today, now, tasks, habits, habitsStatus, inboxNotes, inboxStatus, focus,journalSources,journalIndexStatus } = useAppState();
  const focusId = focus?.date === today ? focus.taskId : undefined;
  const upcoming = relevantTasks(tasks, today, focusId ?? undefined, now);
  const activeHabits=habits.filter(habit=>habit.isActive);
  const targetHabits=activeHabits.filter(habit=>!habit.trackOnly);
  const completedHabits=targetHabits.filter(habit=>isCheckedIn(habit,today)).length;
  const captures=inboxNotes.filter(note=>captureIsUnsorted(note,journalSources)).length;
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Vesper key={today} today={today} now={now} discover={discover} />
      <TodayShortcuts />
      <div className="overflow-hidden rounded-2xl border border-line bg-panel">
        <OverviewStats />
        <nav aria-label="Your day at a glance" className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line px-4 py-3 text-sm text-muted">
          <Link href="/habits" className="rounded hover:text-fg hover:underline">{habitsStatus === "ready" ? targetHabits.length ? `${completedHabits}/${targetHabits.length} habit targets reached` : activeHabits.length ? "Log a habit" : "Start a habit" : "Your habits"}</Link>
          <Link href="/inbox" className="rounded hover:text-fg hover:underline">{inboxStatus==="ready"&&journalIndexStatus==="ready"?`${captures} ${captures===1?"thought":"thoughts"} to sort`:"Your Inbox"}</Link>
          <a href="#progress" className="rounded text-accent-strong hover:underline">Your progress</a>
        </nav>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="min-w-0 max-lg:contents lg:space-y-5">
          <FocusCard />
          <div className="order-2 min-w-0 space-y-5">
            <DailyPlanning />
            {!preferences.hidden.includes("habits") && <HabitsCard limit={3} />}
            {!preferences.hidden.includes("wrap") && <EveningWrap />}
          </div>
        </div>
        <div className="min-w-0 max-lg:contents lg:space-y-5">
          {!preferences.hidden.includes("capture") && <Card>
            <CardHeader title="Quick capture" description="Ideas don’t need a plan yet." icon={<Inbox className="h-5 w-5" aria-hidden="true" />}
              action={<Link href="/inbox" className="text-sm text-accent-strong hover:underline">Inbox</Link>} />
            <CaptureForm compact />
          </Card>}
          <div className="order-3 min-w-0 space-y-5">
            {!preferences.hidden.includes("reminders") && <UpcomingReminders />}
            {!preferences.hidden.includes("radar") && <Card>
              <CardHeader title="On your radar" description="Overdue work, the next 7 days, and important undated tasks."
                icon={<ListChecks className="h-5 w-5" />} />
              <TaskList tasks={upcoming} compact emptyTitle="A little breathing room" emptyDescription="Nothing else urgent or due soon. You can choose any task as your focus." />
              <Link href="/tasks" className={buttonClasses("ghost", "sm", "mt-4 min-h-11")}>All tasks<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            </Card>}
            {!preferences.hidden.includes("play") && <PuzzleCard />}
          </div>
        </div>
      </div>
      <section id="progress" aria-labelledby="progress-heading" className="scroll-mt-24 space-y-4 border-t border-line pt-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="progress-heading" className="text-lg font-semibold">Your progress</h2><p className="mt-1 text-sm text-muted">Your saved projects, personal goals, and the last seven days.</p></div>
          <Link href="/statistics" className="inline-flex min-h-11 items-center text-sm text-accent-strong hover:underline">More statistics</Link>
        </div>
        {!preferences.hidden.includes("progress") ? <>
          <div className="grid items-start gap-5 lg:grid-cols-2"><ProjectsCard /><GoalsCard /></div>
          <WeeklyActivityCard />
        </> : <p className="text-sm text-muted">Progress cards are hidden. Show them again in Customize Today below.</p>}
      </section>
      <TodayCustomization />
      <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted">
        <Link href="/projects" className="hover:text-fg hover:underline">Your projects</Link>
        <Link href="/review" className="hover:text-fg hover:underline">Weekly review</Link>
        <Link href="/habits" className="hover:text-fg hover:underline">Habits & goals</Link>
      </div>
    </div>
  );
}

function FocusCard() {
  const { today, tasks, tasksStatus, focus, focusStatus, focusError } = useAppState();
  const { loadFocus } = useAppActions();
  const currentId = focus?.date === today ? focus.taskId : null;
  const task = tasks.find((t) => t.id === currentId);
  return (
    <Card id="focus" tabIndex={-1} className="min-w-0 scroll-mt-24 border-accent/30">
      <CardHeader title="Your next move" description="One thing to give your attention to today." icon={<Target className="h-5 w-5" />} />
      {focusStatus === "loading" && <p role="status" className="text-sm text-muted">Loading today’s focus…</p>}
      {focusStatus === "error" && <div role="alert" className="space-y-3"><p className="text-sm text-danger">{focusError}</p><Button onClick={() => void loadFocus()}>Retry focus</Button></div>}
      {focusStatus === "ready" && <>
        {tasksStatus !== "ready" ? <TaskList tasks={[]} /> : <>
          {task && <>
            {task.status === "done" && <p className="mb-3 flex items-center gap-2 text-sm text-success"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />You finished your focus. Keep it here or choose another.</p>}
            {task.status === "cancelled" && <p className="mb-3 text-sm text-muted">This task was cancelled. Choose a new focus when you’re ready.</p>}
            <TaskList tasks={[task]} compact />
          </>}
          {!task && <p className="text-sm text-muted">{currentId ? "That task is no longer available. Pick a fresh focus." : "Pick one task. The rest can wait their turn."}</p>}
          {currentId?<details key={`${today}/${currentId}`} className="mt-4"><summary className="cursor-pointer rounded-lg py-2 text-sm text-muted hover:text-fg">Change today’s focus</summary><FocusPicker currentId={currentId} /></details>:<FocusPicker key={today} currentId="" />}
        </>}
      </>}
    </Card>
  );
}

function FocusPicker({ currentId }: { currentId: string }) {
  const { tasks, today, savingFocus } = useAppState();
  const { setFocus } = useAppActions();
  const [choice, setChoice] = useState(currentId);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const choices = sortTasks(tasks.filter((t) => isOpen(t) || t.id === currentId));
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try { await setFocus(choice || null, today); }
    catch (err) { setError(err instanceof TaskDataError ? err.message : "Couldn't save your focus. Please try again."); }
  }
  return (
    <form onSubmit={submit} className="mt-4 space-y-2" aria-busy={savingFocus}>
      <label htmlFor={id} className="text-sm text-muted">{currentId ? "Change today’s focus" : "Choose today’s focus"}</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select id={id} value={choice} onChange={(e) => setChoice(e.target.value)} disabled={savingFocus} className="min-w-0 flex-1">
          <option value="">No focus selected</option>
          {currentId && !tasks.some((t) => t.id === currentId) && <option value={currentId}>Unavailable task</option>}
          {choices.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </Select>
        <Button type="submit" variant="primary" disabled={savingFocus || choice === currentId}>{savingFocus ? "Saving…" : "Save focus"}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </form>
  );
}
