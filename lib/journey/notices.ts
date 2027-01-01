import { addDays } from "@/lib/dates";
import { weekStart } from "@/lib/habits";
import { finished, progress, type Library } from "./model";
import { recommendations } from "./picks";

export const noticeLabels = { milestone: "Milestones", weekly: "Weekly wildcard", monthly: "Monthly recap" };
export type Kind = keyof typeof noticeLabels;
export function notices(lib: Library, today: string) {
  const items: { kind: Kind; period: string; message: string; url: string }[] = [];
  const prior = addDays(today.slice(0, 8) + "01", -1).slice(0, 7);
  const n = finished(lib.entries, prior).length;
  const hit = progress(lib, Number(today.slice(0, 4)), today).find(
    (g) => !g.archived && g.reached.some((m) => m.day === today),
  );
  if (hit)
    items.push({
      kind: "milestone",
      period: today,
      message: "A discovery milestone · " + hit.count + " of " + hit.target + " reached today.",
      url: "/journey",
    });
  if (n)
    items.push({
      kind: "monthly",
      period: prior,
      message: "Your month in review · " + n + " discoveries to revisit.",
      url: "/journey?view=recap&previous=1",
    });
  const monday = weekStart(today);
  if (!lib.notes.some((n) => n.id === "week-" + monday) && recommendations(lib, today, { wild: true }).length)
    items.push({
      kind: "weekly",
      period: monday,
      message: "Curious about something different? Your weekly wildcard is ready.",
      url: "/journey?view=ideas",
    });
  return items;
}
