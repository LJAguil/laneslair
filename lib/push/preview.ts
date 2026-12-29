import { formatTime } from "@/lib/dates";
import { amountLabel } from "@/lib/habits";
import { uuid } from "./validation";

type Preview =
  | { kind: "task"; name: string; today: string; dueDay: string | null; dueTime: string | null }
  | { kind: "habit"; name: string; mode: "check" | "track" }
  | { kind: "habit"; name: string; mode: "quantity"; amount: number; target: number; unit: string };

export interface DeliveryContent {
  ruleId: string;
  preview: Preview | null;
}

function line(value: string, limit: number) {
  const chars = Array.from(value.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\s]+/gu, " ").trim());
  return chars.length > limit ? chars.slice(0, limit - 1).join("") + "…" : chars.join("");
}

function detail(p: Preview) {
  if (p.kind === "habit") {
    if (p.mode === "track") return "Log your progress";
    if (p.mode === "check") return "Time to check in";
    if (p.mode !== "quantity" || !Number.isFinite(p.amount) || !Number.isFinite(p.target) || p.target <= 0) return "";
    return `${p.amount} of ${amountLabel(p.target, line(p.unit, 32))} completed`;
  }
  if (!p.dueDay) return "";
  const today = p.dueDay === p.today;
  const day = today ? (p.dueTime && p.dueTime >= "18:00" ? "tonight" : "today")
    : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC",
      year: p.dueDay.slice(0, 4) === p.today.slice(0, 4) ? undefined : "numeric" }).format(new Date(p.dueDay));
  return `Due ${day}${p.dueTime ? " at " + formatTime("T" + p.dueTime) : ""}`;
}

/** Only the opaque reminder link and explicitly formatted text may leave the server. */
export function pushPayload(kind: "test" | "task" | "habit", tag: string, content?: DeliveryContent) {
  const base = { kind, tag };
  if (kind === "test" || !content) return base;
  try {
    uuid(content.ruleId);
    const linked = { ...base, ruleId: content.ruleId };
    const p = content.preview;
    if (!p || p.kind !== kind) return linked;
    const name = line(p.name, 96);
    if (!name) return linked;
    return { ...linked, preview: { name, detail: line(detail(p), 80) } };
  } catch {
    return base;
  }
}
