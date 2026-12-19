// Domain types for Lane's Lair.
// UI models for the persisted account records used throughout the app.

/** ISO date string, e.g. "2026-10-14". */
export type ISODate = string;
/** ISO date-time string, e.g. "2026-10-14T09:30:00". */
export type ISODateTime = string;

export type Priority = "urgent" | "high" | "medium" | "low";
export type TaskStatus = "todo" | "in_progress" | "done" | "cancelled";

/**
 * A task as the UI sees it. Stored in Supabase `public.tasks`; see
 * lib/data/tasks.ts for the column mapping (e.g. `notes` ↔ `description`,
 * `dueDate` ↔ `due_at`).
 */
export interface Task {
  id: string;
  title: string;
  notes?: string;
  priority: Priority;
  status: TaskStatus;
  /** Local calendar day the task is due. */
  dueDate?: ISODate;
  /** Optional local clock time; backed by dueAt, an absolute deadline. */
  dueTime?: string;
  /** UTC instant, present only when a due time was explicitly chosen. */
  dueAt?: ISODateTime;
  projectId?: string;
  /** Local date-time strings ("YYYY-MM-DDTHH:mm:ss"). */
  createdAt: ISODateTime;
  completedAt?: ISODateTime;
}

export type ProjectStatus = "active" | "paused" | "completed" | "archived";

export interface Project {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  dueDate?: ISODate;
  /** Tailwind-safe color key used for the project's accent dot. */
  color: AccentColor;
}

export type AccentColor = "violet" | "blue" | "emerald" | "amber" | "rose" | "cyan";

export type HabitFrequency = "daily" | "weekly" | "custom";
export type HabitTracking = "check" | "quantity";
export interface HabitDay { amount: number; target: number }

export interface Habit {
  id: string;
  name: string;
  description: string;
  frequency: HabitFrequency;
  targetPerWeek: number;
  trackingType: HabitTracking;
  dailyTarget: number;
  unit: string;
  streakEnabled: boolean;
  trackOnly?: boolean;
  isActive: boolean;
  createdAt: ISODateTime;
  days: Record<ISODate, HabitDay>;
  /** Dates (ISO) on which the habit was checked in. */
  checkIns: ISODate[];
  color: AccentColor;
}

export interface Goal {
  id: string;
  title: string;
  description?: string;
  status?: "active" | "paused" | "completed" | "archived";
  /** Unit label such as "books", "miles", "%". */
  unit: string;
  current: number;
  target: number;
  targetDate?: ISODate;
  color: AccentColor;
}

/** Input used when creating a task from a form. */
export type NewTaskInput = Pick<Task, "title" | "priority"> &
  Partial<Pick<Task, "dueDate" | "dueTime" | "projectId" | "notes">>;

/** Captures retain their original text independently of any resulting task. */
export interface InboxNote {
  id: string;
  body: string;
  archivedAt?: ISODateTime;
  convertedTaskId?: string;
  convertedAt?: ISODateTime;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface DailyFocus {
  taskId: string | null;
  date: ISODate;
}

export interface JournalEntry {
  usesAdditions?:boolean;
  id:string;
  date:ISODate;
  body:string;
  revision:number;
  createdAt:ISODateTime;
  updatedAt:ISODateTime;
}
export type JournalEntrySummary=Omit<JournalEntry,"body">;
export interface JournalSource {
  id:string;
  noteId:string;
  entryId:string;
  date:ISODate;
  addedAt:ISODateTime;
}
