"use client";

import Link from "next/link";
import { ArrowRight, ChevronRight, Compass, Music2, Sparkles, Target, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatLongDate } from "@/lib/dates";
import { editionHighlight } from "@/lib/discover/editions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useDailyPreferences } from "./daily-preferences-provider";
import { VesperOrb } from "./vesper-orb";
import { StarSketch } from "./star-sketch";
import "./vesper.css";

const periods = [
  { name: "morning", greeting: "Good morning.", aside: "Pick one thing before the rest of the day volunteers." },
  { name: "afternoon", greeting: "Good afternoon.", aside: "Five minutes still count. Even if you spend the first one finding the right tab." },
  { name: "evening", greeting: "Good evening.", aside: "There’s still time for something you actually want to do." },
  { name: "night", greeting: "Still up?", aside: "One last thought, then let tomorrow handle the rest." },
];

export function greetingAt(hour: number) {
  return periods[hour < 5 || hour >= 22 ? 3 : hour < 12 ? 0 : hour < 17 ? 1 : 2];
}

export function Vesper({ today, now, discover }: { today: string; now: number; discover?: ReactNode }) {
  const { value, ready, durable, update } = useDailyPreferences();
  const [panel, setPanel] = useState<"menu" | "music" | null>(null);
  const period = greetingAt(new Date(now).getHours());
  const date = <time dateTime={today}>{formatLongDate(today)}</time>;
  const close = () => setPanel(null);

  if (value.vesperHiddenToday) {
    return <header className="flex flex-wrap items-center justify-between gap-2">
      <div><p className="text-sm text-muted">{date}</p><h1 className="text-xl font-semibold">Today in the Lair</h1></div>
      <Button variant="ghost" disabled={!ready} onClick={() => update({ vesperHiddenToday: false })}>
        <Sparkles className="size-4" aria-hidden /> Show Vesper
      </Button>
    </header>;
  }

  const highlight = editionHighlight(now);
  return (
    <header className="vesper relative isolate overflow-hidden rounded-3xl border border-line bg-panel" data-period={period.name}>
      <div className="relative grid grid-cols-[1fr_28%] items-center px-4 py-3 sm:grid-cols-[1fr_33%] sm:px-7 sm:py-4">
        <div className="min-w-0">
          <button type="button" className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold tracking-[.18em] text-[var(--light)] uppercase hover:underline"
            aria-haspopup="dialog" onClick={() => setPanel("menu")}>
            <Sparkles className="size-4" aria-hidden /> Vesper <ChevronRight className="size-4" aria-hidden />
          </button>
          <h1 className="font-serif text-[clamp(1.9rem,4.5vw,3.6rem)] leading-[1.06] tracking-tight text-fg">
            <span className="sr-only">Today in the Lair. </span>{period.greeting}
          </h1>
          <p className="mt-2 mb-2 text-sm text-muted">{date}</p>
        </div>
        <button className="vesper-portrait justify-self-center rounded-full sm:row-span-2" aria-label="Open Vesper" aria-haspopup="dialog"
          type="button" onClick={() => setPanel("menu")}>
          <VesperOrb still={value.vesperStill} animate={value.vesperAnimate} />
        </button>
        {!value.vesperPlain && <p className="col-span-2 mt-1 mb-2 max-w-xl text-sm text-fg/85 sm:col-span-1 sm:self-start sm:text-[15px]">{period.aside}</p>}
        <button type="button" className="absolute top-0 right-0 grid size-11 place-items-center text-muted hover:text-fg"
          disabled={!ready} aria-label="Hide Vesper for today" title="Hide Vesper for today"
          onClick={() => update({ vesperHiddenToday: true })}><X className="size-4" aria-hidden /></button>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line bg-canvas/45 px-4 py-2 sm:gap-5 sm:px-7 sm:py-3">
        <div className="min-w-0 flex-1">
          {highlight ? <Link className="block py-1 hover:underline" href={highlight.href}>
            <span className="block text-xs text-muted">Today’s edition · {highlight.count} stories</span>
            <span className="mt-1 block text-[15px] font-medium">{highlight.title}</span>
          </Link> : discover}
        </div>
        <Link href="/discover" aria-label="Open Discover" className="inline-flex min-h-11 flex-col items-center justify-center gap-1 text-xs font-medium text-[var(--light)] hover:underline sm:flex-row sm:gap-2 sm:text-sm">
          <Compass className="size-5 sm:size-4" aria-hidden />
          <span><span className="hidden sm:inline">Open </span>Discover</span>
          <ArrowRight className="hidden size-4 sm:block" aria-hidden />
        </Link>
      </div>
      <Dialog open={panel !== null} title={panel === "music" ? "Play the night sky" : "Vesper"} onClose={close}>
        {panel === "music" ? <StarSketch /> : <>
          <div className="flex items-center gap-3">
            <div className="vesper-preview w-24 shrink-0" data-period={period.name}><VesperOrb still={value.vesperStill} animate={value.vesperAnimate} /></div>
            <p className="text-lg leading-snug">What do you have room for {period.name === "night" ? "tonight" : "today"}?</p>
          </div>
          <div className="mt-3 grid divide-y divide-line text-sm">
            <a href="#focus" onClick={close} className="flex min-h-12 items-center gap-3 hover:text-accent-strong"><Target className="size-4" aria-hidden /> Choose one task to focus on</a>
            <Link href="/discover" onClick={close} className="flex min-h-12 items-center gap-3 hover:text-accent-strong"><Compass className="size-4" aria-hidden /> Browse Discover</Link>
            <Link href="/journey?view=ideas" onClick={close} className="flex min-h-12 items-center gap-3 hover:text-accent-strong"><Sparkles className="size-4" aria-hidden /> I’m bored · suggest something</Link>
            <Link href="/journey?log=1" onClick={close} className="flex min-h-12 items-center gap-3 hover:text-accent-strong"><Compass className="size-4" aria-hidden /> Log a discovery</Link>
            <button type="button" onClick={() => setPanel("music")} className="flex min-h-12 items-center gap-3 text-left hover:text-accent-strong"><Music2 className="size-4" aria-hidden /> Make an eight-note melody</button>
          </div>
          <fieldset disabled={!ready} className="mt-5 border-t border-line">
            <legend className="pr-3 text-xs font-semibold tracking-wide text-muted">Preferences</legend>
            <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={!value.vesperPlain}
              onChange={e => update({ vesperPlain: !e.target.checked })} /> Add a little commentary</label>
            <label className="mt-2 flex min-h-11 flex-wrap items-center justify-between gap-2 text-sm">
              Orb motion
              <select className="min-h-11 rounded-xl border border-line bg-raised px-3 text-base text-fg"
                value={value.vesperStill ? "still" : value.vesperAnimate ? "on" : "auto"}
                onChange={e => update({ vesperStill: e.target.value === "still", vesperAnimate: e.target.value === "on" })}>
                <option value="auto">Follow device</option>
                <option value="on">Animate</option>
                <option value="still">Still</option>
              </select>
            </label>
            {!value.vesperStill && <p className="vesper-reduced-note mt-2 text-xs text-muted">{value.vesperAnimate
              ? "Only the orb animates while reduced motion is on."
              : "Your device requests reduced motion. Choose Animate to move just the orb."}</p>}
          </fieldset>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {ready ? durable ? "Saved for this account in this browser." : "Changes last for this session." : "Checking preferences."}
            {" "}Vesper uses the time here and public Discover picks. No AI service or private writing is involved.
          </p>
        </>}
      </Dialog>
    </header>
  );
}
