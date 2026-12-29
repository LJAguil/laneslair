import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { EveningWrap } from "@/components/today/evening-wrap";

const state = vi.hoisted(() => ({
  today: "2026-12-31", tasksStatus: "ready", habitsStatus: "ready", focusStatus: "ready",
  journalIndexStatus: "ready", journalDates: [{ date: "2026-12-31" }], habits: [],
  tasks: Array.from({ length: 4 }, (_, i) => ({
    title: "Deadline " + i, id: String(i), priority: "high", dueDate: "2027-01-01",
    status: "todo", dueTime: "09:30",
  })),
}));
vi.mock("@/lib/store/app-store", () => ({ useAppState: () => state }));
vi.mock("@/components/tasks/task-list", () => ({ TaskList: () => null }));

it("links to the saved journal and limits the deadline preview", () => {
  const html = renderToStaticMarkup(createElement(EveningWrap));
  expect(html).toContain("/journal?date=2026-12-31");
  expect(html).toContain("Entry saved");
  expect(html).toContain("Due tomorrow · 4");
  expect(html).toContain("9:30 AM");
  expect(html).toContain("Deadline 2");
  expect(html).not.toContain("Deadline 3");
  expect(html).toContain("No targets");
});

it("does not show stale deadlines or journal status while reloading", () => {
  state.tasksStatus = state.journalIndexStatus = state.habitsStatus = "loading";
  const html = renderToStaticMarkup(createElement(EveningWrap));
  expect(html).not.toContain("Entry saved");
  expect(html).not.toContain("Due tomorrow");
  expect(html).toContain("Loading habits");
});
