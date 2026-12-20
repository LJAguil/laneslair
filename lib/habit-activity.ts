import { parseISODate } from "./dates";
import { habitStartDate } from "./habits";
import type { Habit } from "./types";

// Periods are local calendar keys (YYYY or YYYY-MM). Empty means all saved history.
export function habitActivity(habit: Habit, today: string, period = "") {
  const weekdays = Array<number>(7).fill(0);
  const months = Array<number>(12).fill(0);
  let logged = 0, active = 0, reached = 0, total = 0;
  let earliest = habitStartDate(habit);
  let lastActive: string | undefined;
  let lastLog: string | undefined;

  for (const [date, { amount, target }] of Object.entries(habit.days)) {
    if (date > today || !date.startsWith(period)) continue;
    // Keep older imports visible even if they predate the current creation date.
    if (date < earliest) earliest = date;
    if (!lastLog || date > lastLog) lastLog = date;
    logged++;
    if (amount <= 0) continue;

    active++;
    total += amount;
    if (amount >= target) reached++;
    if (!lastActive || date > lastActive) lastActive = date;
    const day = parseISODate(date);
    weekdays[(day.getDay() + 6) % 7]++;
    months[day.getMonth()]++;
  }

  return {
    earliest, lastActive, lastLog, weekdays, months, logged, active,
    reached: habit.trackOnly ? null : reached,
    total, mean: logged ? total / logged : null,
  };
}

export type HabitActivity = ReturnType<typeof habitActivity>;
