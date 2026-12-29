import { addDays } from "./dates";
import { isCheckedIn, isOpen, sortTasks } from "./selectors";
import type { Habit, Task } from "./types";

export function eveningHabits(habits: Habit[], today: string) {
  const active = habits.filter(h => h.isActive);
  const goals = active.filter(h => !h.trackOnly);
  return {
    total: goals.length,
    met: goals.filter(h => isCheckedIn(h, today)).length,
    tracked: active.filter(h => h.trackOnly && isCheckedIn(h, today)).length,
  };
}

export function dueTomorrow(tasks: Task[], today: string) {
  const tomorrow = addDays(today, 1);
  return sortTasks(tasks.filter(t => isOpen(t) && t.dueDate === tomorrow))
    .sort((a, b) => (a.dueTime ?? "24:00").localeCompare(b.dueTime ?? "24:00"));
}
