import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HabitReport } from "@/components/statistics/habit-history-view";
import { StatisticsView } from "@/components/statistics/statistics-view";
import { habitActivity } from "./habit-activity";
import type { Habit } from "./types";

const store = vi.hoisted(() => ({ state: vi.fn(), load: vi.fn() }));
vi.mock("@/lib/store/app-store", () => ({
  useAppState: store.state,
  useAppActions: () => ({ loadHabits: store.load }),
}));

const today = "2024-03-04";
const habit: Habit = {
  id: "practice", name: "Piano", description: "", frequency: "weekly", targetPerWeek: 3,
  trackingType: "quantity", dailyTarget: 45, unit: "minutes", streakEnabled: true,
  isActive: true, color: "violet", createdAt: "2024-01-02T12:00:00Z", checkIns: ["2024-02-29"],
  days: {
    "2024-02-29": { amount: 20, target: 20 },
    "2024-02-26": { amount: 0, target: 30 },
    "2024-02-25": { amount: 10, target: 30 },
    "2024-03-04": { amount: 15, target: 45 },
    "2023-12-31": { amount: 5, target: 10 },
    "2024-03-05": { amount: 90, target: 45 },
  },
};

function report(item: Habit, scale: "month" | "year" = "month", cursor = "2024-02-01") {
  return renderToStaticMarkup(createElement(HabitReport, {
    habit: item, today, scale, cursor, move: vi.fn(), openMonth: vi.fn(),
  }));
}

describe("habit activity", () => {
  it("opens the active habit first and keeps archived habits selectable", () => {
    store.state.mockReturnValue({ today, habitsStatus: "ready", habits: [
      { ...habit, name: "Swimming", id: "other", isActive: false }, habit,
    ] });
    const html = renderToStaticMarkup(createElement(StatisticsView));
    expect(html).toContain("Swimming (archived)");
    expect(html).toContain("Habit history");
    expect(html).toContain("Overview");
    expect(html).toContain("March 4, 2024. 15 minutes of 45 minutes");
    expect(html).toContain("March 5, 2024. Future date");
    expect(html).not.toContain("90 minutes");
    expect(store.load).not.toHaveBeenCalled();
  });
  it("keeps loading, unavailable and empty history distinct", () => {
    for (const [habitsStatus, message] of [["loading", "Loading habits"], ["error", "Retry habits"], ["ready", "Open Habits"]]) {
      store.state.mockReturnValue({ today, habitsStatus, habits: [] });
      const html = renderToStaticMarkup(createElement(StatisticsView));
      expect(html).toContain(message);
      expect(html).not.toContain("Active days");
    }
  });
  it("counts days with activity separately from recorded zeros, missing dates and saved goals", () => {
    const feb = habitActivity(habit, today, "2024-02");
    expect(feb).toMatchObject({
      logged: 3, active: 2, reached: 1, total: 30, mean: 10, lastActive: "2024-02-29",
      weekdays: [0, 0, 0, 1, 0, 0, 1],
    });
    expect(habitActivity(habit, today, "2024-01")).toMatchObject({ active: 0, mean: null });
  });
  it("limits this year to today, retaining earlier imported records for all time", () => {
    expect(habitActivity(habit, today, "2024")).toMatchObject({
      active: 3, total: 45, months: [0,2,1,0,0,0,0,0,0,0,0,0],
    });
    expect(habitActivity(habit, today)).toMatchObject({
      earliest: "2023-12-31", lastActive: today, logged: 5, active: 4, total: 50,
    });
  });
  it("labels every day in a leap month with the historical result and exact amount", () => {
    const html = report(habit);
    expect(html.match(/aria-pressed=/g)).toHaveLength(29);
    expect(html).toContain("February 29, 2024. 20 minutes of 20 minutes · Target reached");
    expect(html).toContain("February 25, 2024. 10 minutes of 30 minutes · Partial progress");
    expect(html).toContain("February 26, 2024. 0 minutes of 30 minutes · Zero recorded");
    expect(html).toContain("February 28, 2024. No log");
    expect(html).toContain("0 weeks");
  });
  it("shows the full year and monthly counts with an accessible drill-down", () => {
    const html = report(habit, "year");
    expect(html).toContain("February 2024, 2 active days");
    expect(html).toContain("March 2024, 1 active day");
    expect(html).toContain("December 2024, 0 active days");
    expect(html.match(/aria-label="[A-Za-z]+ 2024, /g)).toHaveLength(12);
    expect(html).not.toContain("90 minutes");
  });
  it("keeps archived trackers and saved amounts without goals or streaks", () => {
    const tracker = { ...habit, trackOnly: true, isActive: false };
    expect(habitActivity(tracker, today).reached).toBeNull();
    const html = report(tracker);
    expect(html).toContain("Piano (archived)");
    expect(html).toContain("10 minutes · Logged");
    expect(html).not.toMatch(/target|streak|partial/i);
  });
  it("distinguishes a check-in from an undo and a missing date", () => {
    const html = report({ ...habit, trackingType: "check", days: {
      "2024-02-25": { amount: 1, target: 1 }, "2024-02-26": { amount: 0, target: 1 },
    } });
    expect(html).toContain("February 25, 2024. Target reached");
    expect(html).toContain("February 26, 2024. Zero recorded");
    expect(html).toContain("February 27, 2024. No log");
    expect(html).not.toContain("minutes");
  });
});
