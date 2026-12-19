import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppState } from "@/lib/store/app-store";
const mock=vi.hoisted(()=>({state:{} as AppState,load:vi.fn(),record:vi.fn(),create:vi.fn()}));
vi.mock("@/lib/store/app-store",()=>({useAppState:()=>mock.state,useAppActions:()=>({loadHabits:mock.load,recordHabit:mock.record,addHabit:mock.create})}));
vi.mock("@/components/reminders/reminder-provider",()=>({useItemReminder:()=>({rule:undefined})}));
import { HabitCalendar } from "@/components/habits/habit-calendar";
import { HabitsView } from "@/components/habits/habits-view";
import { HabitRow } from "@/components/habits/habit-row";
beforeEach(()=>{
  vi.clearAllMocks();mock.state={today:"2026-11-08",habitsStatus:"ready",habitsError:null,habits:[{id:"water",name:"Water",description:"",frequency:"daily",targetPerWeek:7,trackingType:"quantity",dailyTarget:10,unit:"glasses",streakEnabled:false,isActive:true,color:"blue",createdAt:"2026-11-01T12:00:00Z",days:{"2026-11-08":{amount:8,target:8}},checkIns:["2026-11-08"]}],goals:[],pendingHabitIds:[],failedHabitRequests:{}} as unknown as AppState;
});
describe("habit calendar markup (simulated, not physical keyboard/touch)",()=>{
  it("shows a neutral entry with no goal or streak for trackers",()=>{
    const tracker={...mock.state.habits[0],trackOnly:true,streakEnabled:true};
    mock.state.habits=[tracker];
    const html=renderToStaticMarkup(createElement(HabitRow,{habit:tracker,showWeek:true}));
    expect(html).toContain("Just tracking");
    expect(html).toContain("8 glasses");
    expect(html).not.toMatch(/progressbar|streak|Target reached|Every day/);
    mock.state={...mock.state,habits:[tracker]};
    const calendar=renderToStaticMarkup(createElement(HabitCalendar));
    expect(calendar).toContain("Logged");
    expect(calendar).not.toMatch(/progressbar|Target reached|Partial progress|saved target/);
  });
  it("offers a bounded full date picker rather than a last-seven-days dropdown",()=>{
    const html=renderToStaticMarkup(createElement(HabitRow,{habit:mock.state.habits[0],showWeek:true}));
    expect(html).toContain('type="date"');expect(html).toContain('min="2026-11-01"');expect(html).toContain('max="2026-11-08"');
    expect(html).toContain('aria-label="Log date for Water"');expect(html).not.toContain("<select");
  });
  it("renders date-specific quantity controls and warns when backfilling a date with no saved target",()=>{
    const habit={...mock.state.habits[0],createdAt:"2026-10-01T12:00:00Z",days:{"2026-10-15":{amount:3,target:8}}};
    let html=renderToStaticMarkup(createElement(HabitRow,{habit,trackingDate:"2026-10-15"}));
    expect(html).toContain('dateTime="2026-10-15"');expect(html).toContain("3 glasses");expect(html).toContain("8 glasses");expect(html).not.toContain("10 glasses");
    html=renderToStaticMarkup(createElement(HabitRow,{habit,trackingDate:"2026-10-16"}));expect(html).toContain("current target");expect(html).toContain("10 glasses");
    expect(mock.record).not.toHaveBeenCalled();
  });
  it("supports old check-ins and undo while disabling invalid dates",()=>{
    const habit={...mock.state.habits[0],trackingType:"check" as const,dailyTarget:1,unit:"check-in",checkIns:["2026-11-02"],days:{"2026-11-02":{amount:1,target:1}}};
    const done=renderToStaticMarkup(createElement(HabitRow,{habit,trackingDate:"2026-11-02"}));expect(done).toContain("Checked in · Undo");expect(done).toContain('aria-pressed="true"');
    const future=renderToStaticMarkup(createElement(HabitRow,{habit,trackingDate:"2026-11-09"}));expect(future).toContain("Choose today or an earlier date");expect(future).toMatch(/aria-pressed="false" disabled=""/);
  });
  it("exposes calendar logging controls without writing just by viewing history",()=>{
    const html=renderToStaticMarkup(createElement(HabitCalendar));expect(html).toContain('aria-label="Record Water for 2026-11-08"');expect(html).toContain("Amount (glasses)");expect(html).not.toContain("Read-only");expect(mock.record).not.toHaveBeenCalled();
  });
  it("renders an accessible six-week grid, labelled filters, date input and keyboard instructions",()=>{
    const html=renderToStaticMarkup(createElement(HabitCalendar));expect(html).toContain('role="grid"');expect((html.match(/role="gridcell"/g)??[])).toHaveLength(42);
    expect((html.match(/tabindex="0"/g)??[])).toHaveLength(1);expect(html).toContain("Include archived habits");expect(html).toContain("Jump to date");expect(html).toContain("Page Up/Down");expect(html).toContain('aria-selected="true"');
  });
  it("shows saved quantities and target snapshots rather than current targets",()=>{
    const html=renderToStaticMarkup(createElement(HabitCalendar));expect(html).toContain("8 glasses");expect(html).toContain("saved target");expect(html).not.toContain("10 glasses");expect(html).toContain('role="progressbar"');
  });
  it("names every state beyond color and explains the limits of missing history",()=>{
    const html=renderToStaticMarkup(createElement(HabitCalendar));for(const label of ["Target reached","Partial progress","Zero recorded","No log","Future date","Before creation"])expect(html).toContain(label);
    expect(html).toContain("blank dates aren’t failures");expect(html).toContain("does not tell us exactly when a habit was paused");
  });
  it("does not render an empty calendar on loading or failed reads",()=>{
    mock.state.habitsStatus="loading";let html=renderToStaticMarkup(createElement(HabitCalendar));expect(html).toContain('role="status"');expect(html).not.toContain('role="grid"');
    mock.state.habitsStatus="error";mock.state.habitsError="History unavailable";html=renderToStaticMarkup(createElement(HabitCalendar));expect(html).toContain("History unavailable");expect(html).toContain("Retry habit history");expect(html).not.toContain("No habits yet");
  });
  it("shows distinct empty and archived-only explanations",()=>{
    mock.state.habits=[];expect(renderToStaticMarkup(createElement(HabitCalendar))).toContain("No habits yet");
    mock.state.habits=[{id:"old",isActive:false}] as AppState["habits"];expect(renderToStaticMarkup(createElement(HabitCalendar))).toContain("Include archived habits to view their records");
  });
  it("preserves the existing default list, quantity controls, reminder actions and single New habit entry point",()=>{
    const html=renderToStaticMarkup(createElement(HabitsView));expect((html.match(/New habit/g)??[])).toHaveLength(1);expect(html).toContain("Calendar");expect(html).toContain("Your habits");expect(html).toContain("Amount (glasses)");expect(html).toContain("Set reminder for");
    expect(mock.record).not.toHaveBeenCalled();expect(mock.create).not.toHaveBeenCalled();expect(mock.load).not.toHaveBeenCalled();
  });
});
