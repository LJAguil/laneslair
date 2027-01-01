"use client";

import Link from "next/link";
import { ArrowRight, ArrowUp, ArrowUpRight, BookOpen, BookmarkPlus, Newspaper, Sparkles } from "lucide-react";
import { formatLongDate } from "@/lib/dates";
import { editionDay, editionHref, publishedEditions, type Brief, type Edition } from "@/lib/discover/editions";
import type { IssueSummary } from "@/lib/discover/daily/paper";
import { safeLink } from "@/lib/discover/presentation";
import type { DiscoverTitle } from "@/lib/discover/types";
import { useAppState } from "@/lib/store/app-store";
import { DiscoverEntertainmentBridge } from "./entertainment-bridge";
import { ArticleList, PrivatePicks, ReadingList, ReadingProvider } from "./reader-feedback";
import "./edition.css";

type Mode = "paper" | "archive" | "browse" | "saved";
type AddTitle = (pick: DiscoverTitle, url: string) => void;
const destinations = [
  ["paper", "Edition", "/discover"],
  ["archive", "Archive", "/discover?view=archive"],
  ["saved", "Saved", "/discover?view=saved"],
  ["browse", "Browse", "/discover?view=browse"],
] as const;

export function EditionNav({ mode }: { mode: Mode }) {
  return <nav aria-label="Discover views" className="mb-5 flex flex-wrap justify-center gap-0.5 text-sm">
    {destinations.map(([id, label, href]) =>
      <Link key={id} href={href} aria-current={mode === id ? "page" : undefined}
        className="inline-flex min-h-11 items-center rounded-full px-2 sm:px-4 font-medium text-muted hover:text-fg aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent-strong">{label}</Link>)}
  </nav>;
}

type PaperProps = { saved?: boolean; archive: boolean; issue?: string; daily?: Edition; index?: IssueSummary[]; offline?: boolean };
export function EditionReader({ userId, ...props }: PaperProps & { userId: string }) {
  const { now } = useAppState();
  return <ReadingProvider key={userId} userId={userId}><DiscoverEntertainmentBridge userId={userId}>
    {add => <EditionPage now={now} {...props} onAdd={add} />}
  </DiscoverEntertainmentBridge></ReadingProvider>;
}

export function EditionPage({ now, archive, issue, onAdd, daily, index = [], offline, saved }: PaperProps & { now: number; onAdd?: AddTitle }) {
  const today = editionDay(now);
  const manual = publishedEditions(now);
  const allowed = (entry: { date: string }) => entry.date <= today && !manual.some(e => e.date === entry.date);
  const issues = daily && allowed(daily) ? [...manual, daily].sort((a,b) => b.date.localeCompare(a.date)) : manual;
  const paper = issue === undefined ? issues[0] : issues.find(i => i.date === issue);
  const rows = archive ? [
    ...manual.map(e => ({ date: e.date, label: e.label, title: e.stories[0].title, count: e.stories.length })),
    ...index.filter(allowed),
  ].sort((a,b) => b.date.localeCompare(a.date)) : [];
  if (saved) return <div className="gazette mx-auto max-w-4xl"><EditionNav mode="saved" /><ReadingList /></div>;
  return <div id="paper-top" className="gazette mx-auto max-w-4xl scroll-mt-24">
    <EditionNav mode={archive ? "archive" : "paper"} />
    {!archive && !issue && <PrivatePicks />}
    {offline && <p role="status" className="mb-4 text-sm text-muted">Daily issues are unavailable right now. The hand-edited editions are still here.</p>}
    {archive ? <>
      <header className="border-y border-line py-6">
        <p className="paper-kicker">Discover</p>
        <h1 className="mt-2 font-serif text-4xl tracking-tight">The archive</h1>
        <p className="mt-3 text-sm text-muted">Each issue keeps its original stories and order. Dates and times are Central.</p>
      </header>
      {rows.map(entry => <Link key={entry.date} href={editionHref(entry.date)} className="group flex items-center gap-4 border-b border-line py-6">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted"><time dateTime={entry.date}>{formatLongDate(entry.date)}</time> · {entry.count} {entry.count === 1 ? "story" : "stories"}</p>
          <h2 className="mt-2 font-serif text-2xl leading-tight group-hover:underline">{entry.title}</h2>
          <p className="mt-2 text-xs text-accent-strong">{entry.label}</p>
        </div>
        <ArrowRight className="size-5 shrink-0" aria-hidden />
      </Link>)}
      {!rows.length && <p className="my-6">No issues have been published yet.</p>}
    </> : paper ? <Paper paper={paper} automatic={daily === paper} today={today} now={now} onAdd={onAdd} /> :
      <section className="my-8 space-y-4">
        <h1 className="font-serif text-3xl">This issue isn’t available.</h1>
        <Link className="text-accent-strong underline" href="/discover?view=archive">See published issues</Link>
      </section>}
  </div>;
}

function Paper({ paper, today, now, onAdd, automatic }: { paper: Edition; automatic: boolean; today: string; now: number; onAdd?: AddTitle }) {
  const minutes = Math.max(1, Math.ceil(paper.stories.reduce((count, story) =>
    count + [story.title, story.body, story.note].join(" ").trim().split(/\s+/).length, 0) / 180));
  const isToday = today === paper.date;
  return <>
    <header className="border-t border-line">
      <div className="flex flex-wrap items-center justify-between gap-1 border-b border-line py-2 text-xs text-muted">
        <time dateTime={paper.date}>{formatLongDate(paper.date)}</time>
        <span>{paper.stories.length} {paper.stories.length === 1 ? "story" : "stories"} · {minutes} min read</span>
      </div>
      <div className="paper-mast">
        <div className="relative z-10">
          <p className="paper-kicker">{paper.label}</p>
          <h1 className="mt-1 font-serif text-[clamp(2.9rem,9vw,5.75rem)] leading-none tracking-[-.06em]">Discover</h1>
        </div>
        <PineSky />
      </div>
      {!isToday && <p className="flex items-start gap-2 border-b border-line py-3 text-sm text-muted">
        <BookOpen className="mt-0.5 size-4 shrink-0" aria-hidden /> Archived issue. Listings reflect the date above.
      </p>}
      <p className="flex items-start gap-3 border-b border-line py-4 text-[15px] leading-relaxed">
        <Sparkles className="mt-1 size-4 shrink-0 text-accent-strong" aria-hidden />
        <span><strong className="mr-2 text-accent-strong">Vesper</strong>{paper.intro}</span>
      </p>
    </header>
    <ArticleList key={paper.date} stories={paper.stories} date={paper.date}
      render={(story,i) => <Story story={story} index={i} now={now} onAdd={onAdd} />} />
    <footer className="space-y-3 border-t border-line py-6">
      <p className="paper-kicker">End of the issue</p>
      <p className="text-sm text-muted">{automatic ? "Assembled automatically from public feeds. Follow the source links for full reporting. Times are Central." : "Hand-edited in Ruston time. Browse lists separately checked events, news and deals."}</p>
      <div className="flex flex-wrap gap-x-6 text-sm text-accent-strong">
        <Link href="/discover?view=archive" className="inline-flex min-h-11 items-center gap-2 hover:underline"><Newspaper className="size-4" aria-hidden /> All issues</Link>
        <a href="https://business.rustonlincoln.org/events/calendar" className="inline-flex min-h-11 items-center gap-1 hover:underline" target="_blank" rel="noopener noreferrer">Ruston community calendar <ArrowUpRight className="size-4" aria-hidden /></a>
        <a href="#paper-top" className="inline-flex min-h-11 items-center gap-2 hover:underline">Back to top <ArrowUp className="size-4" aria-hidden /></a>
      </div>
    </footer>
  </>;
}

function Story({ story, index, now, onAdd }: { story: Brief; index: number; now: number; onAdd?: AddTitle }) {
  const url = story.url ? safeLink(story.url) : null;
  const pick = story.entertainment;
  const started = story.startsAt && now >= Date.parse(story.startsAt);
  return <>
    <p className="paper-kicker">{String(index + 1).padStart(2,"0")} &nbsp; / &nbsp; {story.section}</p>
    <h2 className="mt-2 font-serif text-[1.65rem] leading-[1.12] tracking-tight">{story.title}</h2>
    <p className="mt-3 text-[15px] leading-7 text-fg/90">{story.body}</p>
    {started && <p className="mt-2 text-xs font-medium text-warning">The listed start time has passed.</p>}
    {story.note && <p className="mt-3 border-l-2 border-accent/40 pl-3 text-sm leading-relaxed text-muted">{story.note}</p>}
    {story.correction && <p className="mt-3 text-sm text-warning"><strong>Correction · {story.correction.date}</strong> {story.correction.text}</p>}
    <div className="mt-2 flex flex-wrap items-center gap-x-4 text-sm font-medium">
      {url && <a target="_blank" rel="noopener noreferrer" href={url} className="inline-flex min-h-11 items-center gap-1 text-accent-strong hover:underline">
        {story.source} <ArrowUpRight className="size-4" aria-hidden /><span className="sr-only">opens in a new tab</span>
      </a>}
      {pick && url && onAdd && <button type="button" className="inline-flex min-h-11 items-center gap-1 hover:underline"
        onClick={() => onAdd(pick, url)}><BookmarkPlus className="size-4" aria-hidden /> Add to Entertainment</button>}
    </div>
  </>;
}

// A small woodcut skyline. The unpainted bands let the current theme show through.
function PineSky() {
  return <svg className="paper-sky" viewBox="0 0 480 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <circle cx="318" cy="85" r="63" fill="currentColor" />
    <g stroke="var(--color-canvas)">
      {Array.from({ length: 16 }, (_,i) => <path key={i} d={`M247 ${64+i*5}h142`} strokeWidth={.4+i*.22} />)}
    </g>
    <path d="M0 149Q85 110 163 124T320 109Q400 67 480 82V160H0Z" fill="var(--color-canvas)" />
    <path d="M0 149Q85 110 163 124T320 109Q400 67 480 82" stroke="currentColor" opacity=".5" fill="none" />
    {Array.from({length:42},(_,i) => {
      const x = 12*i;
      const h = 18 + (i*17%27) + Math.max(0,i-29)*5;
      return <path key={i} transform={`translate(${x} 160) scale(${h/100})`}
        d="M0 -100L-12 -62L-5 -65L-19 -34L-9 -37L-24 -6L-3 -11V0H3V-11L24 -6L9 -37L19 -34L5 -65L12 -62Z"
        fill="var(--color-canvas)" stroke="currentColor" strokeOpacity=".65" strokeWidth="1.6" />;
    })}
    <path fill="currentColor" d="M202 25l3 13 12 3-12 3-3 13-3-13-12-3 12-3zM421 17l2 8 8 2-8 2-2 8-2-8-8-2 8-2z" />
  </svg>;
}
