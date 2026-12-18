import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import type { AppState } from "./store/app-store";
import { createCaptureDrafts, type CaptureDraftStore } from "./store/capture-drafts";
import { defaultPreferences, parsePreferences, type DailyPreferences } from "./daily-preferences";

const fake = vi.hoisted(() => ({ state: {} as AppState, prefs: {} as DailyPreferences, email: null as string | null, capture: null as CaptureDraftStore | null, redirect: vi.fn() }));
vi.mock("@/lib/store/app-store", () => ({ useAppState: () => fake.state, useAppActions: () => ({ loadTasks: vi.fn(), loadProjects: vi.fn(), loadGoals: vi.fn(), loadHabits: vi.fn(), loadFocus: vi.fn() }) }));
vi.mock("@/components/auth/use-signed-in-email", () => ({ useSignedInEmail: () => fake.email }));
vi.mock("@/components/shell/shell-context", () => ({ useShell: () => ({ openNewTask: vi.fn(), openQuickAdd: vi.fn() }) }));
vi.mock("@/components/today/daily-preferences-provider", () => ({ useDailyPreferences: () => ({ value: fake.prefs, ready: true, durable: true, update: vi.fn() }) }));
vi.mock("@/components/inbox/capture-draft-provider", () => ({ useCaptureDrafts: () => ({ store: fake.capture!, snapshot: fake.capture!.getSnapshot() }) }));
vi.mock("@/components/reminders/reminder-button", () => ({ ReminderButton: () => null }));
vi.mock("@/components/reminders/reminder-provider", () => ({ useItemReminder: () => ({ rule: undefined }) }));
vi.mock("@/components/today/upcoming-reminders", () => ({ UpcomingReminders: () => createElement("section", { className: "rounded-2xl border border-line bg-panel p-5" }, createElement("h2", { className: "font-semibold" }, "Next reminders"), createElement("p", { className: "mt-3 text-sm text-muted" }, "No reminders scheduled.")) }));
vi.mock("next/navigation", () => ({ redirect: fake.redirect }));

import { TodayView } from "@/components/today/today-view";
import { DiscoverPreview } from "@/components/today/discover-preview";
import { OverviewStats } from "@/components/dashboard/overview-stats";
import { AccountSection } from "@/components/settings/settings-view";
import { AssistantView } from "@/components/assistant/assistant-view";
import OverviewPage from "@/app/(app)/overview/page";
import { navItems } from "@/components/shell/nav-items";

const today = "2026-11-29";
beforeEach(() => {
  vi.clearAllMocks(); fake.email = null; fake.prefs = defaultPreferences(today);
  fake.capture = createCaptureDrafts(async () => {}, () => ({ message: "Invented write failure", conflict: false })); fake.capture.setAccount("invented-home-account");
  fake.state = { today, now: Date.parse(`${today}T18:00Z`), tasks: [], tasksStatus: "ready", tasksError: null, projects: [], projectsStatus: "ready", projectsError: null,
    habits: [], habitsStatus: "ready", habitsError: null, goals: [], goalsStatus: "ready", goalsError: null, inboxNotes: [], inboxStatus: "ready", journalSources: [], journalIndexStatus: "ready",
    focus: null, focusStatus: "ready", focusError: null, savingFocus: false, pendingTaskIds: [], pendingProjectIds: [], pendingHabitIds: [], pendingGoalIds: [], failedHabitRequests: {} } as unknown as AppState;
});

function preview(name: string, html: string) {
  if (process.env.LANES_LAIR_HOME_PREVIEW !== "1") return;
  mkdirSync("build/home-preview", { recursive: true });
  writeFileSync(`build/home-preview/${name}.html`, `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Home layout · synthetic ${name}</title><link rel="stylesheet" href="/preview.css"></head><body class="font-sans"><p class="border-b border-line p-3 text-center text-sm text-subtle">Synthetic layout check · invented records only</p><main class="p-4 sm:p-6 lg:p-8">${html}</main></body></html>`);
}

it("combines the daily tools and real progress without a second dashboard or invented schedule", () => {
  const html = renderToStaticMarkup(createElement(TodayView));
  for (const title of ["Today in the Lair", "Daily overview", "Quick capture", "Your next move", "Project progress", "Goals", "Weekly activity", "Customize Today"]) expect(html).toContain(title);
  expect(html).toContain('id="progress"'); expect(html).toContain("No active projects"); expect(html).toContain("Choose your next milestone");
  expect(html).toContain("No completed tasks or habit targets reached");
  for (const removed of ["Upcoming schedule", "Upcoming local events", "CS 171", "lane@example.com", 'href="/overview"']) expect(html).not.toContain(removed);
  expect(navItems.filter(item => item.href === "/")).toHaveLength(1);
  expect(navItems.some(item => item.href === "/overview" || item.href === "/assistant")).toBe(false);
  OverviewPage(); expect(fake.redirect).toHaveBeenCalledWith("/#progress");
  preview("empty", html);
});

it("lets Vesper and its Discover pick leave Today without hiding the daily tools", () => {
  const render = () => renderToStaticMarkup(createElement(TodayView, { discover: "Public pick" }));
  const shown = render();
  expect(shown).toContain('href="/discover"');
  expect(shown).toContain("Public pick");
  expect(shown).toContain('data-still="false"');
  fake.prefs.vesperStill = true;
  fake.prefs.vesperPlain = true;
  expect(render()).toContain('data-still="true"');
  fake.prefs.vesperHiddenToday = true;
  const hidden = render();
  expect(hidden).not.toContain("Public pick");
  expect(hidden).not.toContain("vesper-orb");
  for (const label of ["Show Vesper", "Your next move", "Quick capture", "Customize Today"]) {
    expect(hidden).toContain(label);
  }
});

it("renders only supplied account records and derives the week from confirmed completions", () => {
  fake.state.projects = [{ id: "invented-project", name: "Practice piano", description: "", color: "blue", status: "active" }];
  fake.state.tasks = [
    { id: "invented-open", title: "Practice scales", projectId: "invented-project", priority: "medium", status: "todo", dueDate: today, createdAt: `${today}T09:00:00` },
    { id: "invented-done", title: "Choose a piece", projectId: "invented-project", priority: "low", status: "done", completedAt: `${today}T10:00:00`, createdAt: `${today}T08:00:00` },
  ];
  fake.state.goals = [{ id: "invented-goal", title: "Learn six pieces", unit: "pieces", current: 2, target: 6, color: "violet", status: "active" }];
  const html = renderToStaticMarkup(createElement(TodayView, { discover: createElement(DiscoverPreview, { pick: null }) }));
  expect(html).toContain("Evergreen");
  expect(html.slice(0, html.indexOf("</header>"))).not.toContain("Practice scales");
  expect(html).toContain("Practice piano"); expect(html).toContain("Learn six pieces"); expect(html).toContain("33%");
  expect(html).toContain("1 tasks completed, 0 habit check-ins"); expect(html).not.toContain("No completed tasks or habit targets reached");
  expect(html).toContain("Practice scales"); preview("populated", html);
});

it("does not turn failed account loads into zero totals or success empty states", () => {
  fake.state.tasksStatus = "error"; fake.state.tasksError = "Invented task load failure";
  fake.state.habitsStatus = "error"; fake.state.habitsError = "Invented habit load failure";
  fake.state.projectsStatus = "error"; fake.state.projectsError = "Invented project load failure";
  fake.state.goalsStatus = "error"; fake.state.goalsError = "Invented goal load failure";
  const stats = renderToStaticMarkup(createElement(OverviewStats));
  expect((stats.match(/Unavailable/g) ?? [])).toHaveLength(4);
  const html = renderToStaticMarkup(createElement(TodayView));
  expect(html).toContain("Invented goal load failure"); expect(html).toContain("Retry goals"); expect(html).toContain("Invented project load failure");
  expect(html).not.toContain("No active projects"); expect(html).not.toContain("Choose your next milestone");
  expect(html).not.toContain("No completed tasks or habit targets reached"); preview("unavailable", html);
});

it("keeps old layout choices and makes the merged progress optional without hiding focus", () => {
  fake.prefs = parsePreferences({ ...defaultPreferences(today), hidden: ["habits", "play", "progress"] }, today);
  const html = renderToStaticMarkup(createElement(TodayView));
  expect(fake.prefs.hidden).toEqual(["habits", "play", "progress"]);
  expect(html).toContain("Progress cards are hidden"); expect(html).not.toContain("Project progress"); expect(html).not.toContain("saved task completions");
  expect(html).toContain("Your next move"); expect(html).toContain("Projects, goals &amp; weekly activity");
});

it("displays the actual account email without fake profile saving or canned chat history", () => {
  fake.email = "invented-account@example.invalid";
  const account = renderToStaticMarkup(createElement(AccountSection));
  expect(account).toContain(fake.email); expect(account).not.toContain("lane@example.com"); expect(account).not.toContain("Save profile");
  fake.email = null; expect(renderToStaticMarkup(createElement(AccountSection))).toContain("Account email unavailable");
  const assistant = renderToStaticMarkup(createElement(AssistantView));
  expect(assistant).toContain("hasn’t been connected"); expect(assistant).not.toContain("Send message"); expect(assistant).not.toContain("Plan my Thursday");
});

it("keeps demo record factories out of application source", () => {
  function files(dir: string): string[] { return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) && !/\.(test|fixtures)\./.test(entry.name) ? [join(dir, entry.name)] : []); }
  const source = [...files("app"), ...files("components"), ...files("lib")];
  for (const file of source) expect(readFileSync(file, "utf8"), file).not.toMatch(/(?:sample-data\/|sampleProfile|sampleSchedule|sampleEvents|sampleConversations|mockAssistantReply)/);
});
