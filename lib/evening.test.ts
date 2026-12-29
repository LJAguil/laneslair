import { expect, it } from "vitest";
import { dueTomorrow, eveningHabits } from "./evening";
import type { Task, Habit } from "./types";

const today = "2026-12-31";
const task: Task = { id: "a", title: "Task", status: "todo", priority: "high", createdAt: today, dueDate: "2027-01-01" };
const habit: Habit = {
  id: "h", name: "Read", description: "", color: "cyan", isActive: true, trackingType: "quantity",
  dailyTarget: 2, frequency: "daily", targetPerWeek: 7, unit: "pages", streakEnabled: false,
  createdAt: today, checkIns: [today], days: { [today]: { amount: 2, target: 2 } },
};

it("includes only open deadlines on the next local day across New Year", () => {
  expect(dueTomorrow([task, { ...task, status: "done" }, { ...task, status: "cancelled" },
    { ...task, dueDate: today }, { ...task, dueDate: undefined }, { ...task, dueDate: "2027-01-02" }], today)).toEqual([task]);
});

it("puts timed tasks first even for low priority work", () => {
  const early = { ...task, id: "b", dueTime: "08:30", priority: "low", status: "in_progress" } as const;
  const late = { ...task, id: "c", dueTime: "23:59" };
  expect(dueTomorrow([task, late, early], today)).toEqual([early, late, task]);
});

it("keeps track-only logs separate and ignores archived habits", () => {
  expect(eveningHabits([habit, { ...habit, isActive: false }, { ...habit, trackOnly: true },
    { ...habit, checkIns: [], days: {} }], today)).toEqual({ total: 2, met: 1, tracked: 1 });
});

it("does not carry yesterday's logs into a day with no targets", () => {
  expect(eveningHabits([{ ...habit, trackOnly: true }], "2027-01-01")).toEqual({ total: 0, met: 0, tracked: 0 });
});
