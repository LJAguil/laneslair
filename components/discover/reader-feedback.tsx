"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Bookmark, BookmarkCheck, Check, EyeOff, SlidersHorizontal, ThumbsDown, ThumbsUp, Undo2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { OptionalJourney } from "@/components/journey/picks";
import { editionHref, type Brief } from "@/lib/discover/editions";
import { personalOrder, readingKey, toggleReading, type Reaction, type Reading } from "@/lib/discover/reactions";

const columns = "issue_date,story_id,title,section,saved,reaction";
const choices = [
  ["more","More like this",ThumbsUp], ["less","Less like this",ThumbsDown],
  ["known","Already knew this",Check], ["dismissed","Dismiss",EyeOff],
] as const;
const control = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm text-muted hover:bg-hover aria-pressed:bg-accent-soft aria-pressed:text-accent-strong disabled:opacity-60";
type Reader = { rows: Reading[]; busy: boolean; change: (row: Reading, action: Reaction | "save") => Promise<void> };
const ReadingContext = createContext<Reader | null>(null);

async function readAll(userId: string) {
  const client = createClient(), rows: Reading[] = [];
  for (;;) {
    const { data, error } = await client.from("discover_reactions").select(columns).eq("user_id",userId)
      .order("issue_date",{ascending:false}).order("story_id").range(rows.length, rows.length+499);
    if (error || !data) throw Error("reading-unavailable");
    rows.push(...data as Reading[]);
    if (data.length < 500) return rows;
  }
}

export function ReadingProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [rows, setRows] = useState<Reading[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    readAll(userId).then(result => {
      if (active) { setRows(result); setError(""); }
    }).catch(() => { if (active) setError("Couldn’t load your saved stories and feedback."); });
    return () => { active = false; };
  }, [userId,attempt]);

  async function change(row: Reading, action: Reaction | "save") {
    if (!rows || busy) return;
    const next = toggleReading(row,action);
    const clear = !next.saved && !next.reaction;
    setBusy(true);
    setError("");
    try {
      const table = createClient().from("discover_reactions");
      const result = clear
        ? await table.delete().eq("user_id",userId).eq("issue_date",row.issue_date).eq("story_id",row.story_id).select("story_id").single()
        : await table.upsert({ ...next, user_id:userId },{ onConflict:"user_id,issue_date,story_id" }).select("story_id").single();
      if (result.error || !result.data) throw Error("write-failed");
      const rest = rows.filter(item => readingKey(item) !== readingKey(next));
      setRows(clear ? rest : [next,...rest]);
    } catch {
      setError("Couldn’t confirm that change. Reload your feedback and try again.");
    } finally { setBusy(false); }
  }

  return <ReadingContext.Provider value={rows ? {rows, busy, change} : null}>
    {error && <p role="alert" className="mb-3 rounded-xl border border-line px-3 text-sm">
      {error} <button className="min-h-11 text-accent-strong underline" onClick={() => {
        setRows(null); setError(""); setAttempt(a => a+1);
      }}>Reload feedback</button>
    </p>}
    {children}
  </ReadingContext.Provider>;
}

export function PrivatePicks() {
  const reader = useContext(ReadingContext);
  return <OptionalJourney mode="paper" readings={reader?.rows} />;
}

export function ReadingList() {
  const reader = useContext(ReadingContext);
  const [feedback,setFeedback] = useState(false);
  const rows = reader?.rows.filter(item => feedback ? item.reaction : item.saved);
  return <section className="border-t border-line py-5">
    <p className="paper-kicker">Private to your account</p>
    <h1 className="mt-2 font-serif text-4xl">Reading list</h1>
    <div className="mt-4 flex gap-2">
      <button className={control} aria-pressed={!feedback} onClick={()=>setFeedback(false)}>Saved</button>
      <button className={control} aria-pressed={feedback} onClick={()=>setFeedback(true)}>Feedback</button>
    </div>
    <p className="my-4 text-sm text-muted">{feedback ? "More and Less votes shape your personal order by section. Clear a vote here to undo it." : "Save a story in any edition to find it here on your other devices."}</p>
    {reader && rows && (!rows.length ? <p className="py-4 text-muted">{feedback ? "No feedback yet." : "No saved stories yet."}</p> :
      rows.map(row => <div key={readingKey(row)} className="flex items-center gap-2 border-t border-line py-3">
        <Link className="min-w-0 flex-1 hover:underline [overflow-wrap:anywhere]" href={editionHref(row.issue_date)+"#"+row.story_id}>
          <span className="text-xs text-muted">{row.issue_date} · {row.section}</span>
          <p className="mt-1 font-serif text-xl">{row.title}</p>
          {feedback && <span className="text-sm text-accent-strong">{choices.find(([id])=>id===row.reaction)?.[1]}</span>}
        </Link>
        <button className={control} disabled={reader.busy} aria-label={(feedback ? "Clear feedback for " : "Unsave ")+row.title}
          onClick={()=>reader.change(row,feedback ? row.reaction! : "save")}>{feedback ? "Clear" : "Remove"}</button>
      </div>))}
  </section>;
}

export function ArticleList({ stories, date, render }: { stories: readonly Brief[]; date: string; render: (s: Brief, i: number) => ReactNode }) {
  const reader = useContext(ReadingContext);
  const [personal,setPersonal] = useState(false);
  const canSort = reader?.rows.some(r => r.reaction === "more" || r.reaction === "less");
  const ordered = reader && canSort && personal ? personalOrder(stories,reader.rows) : stories;
  return <>
    {canSort && <div className="flex flex-wrap items-center gap-1 border-b border-line py-2">
      <button className={control} aria-pressed={!personal} onClick={()=>setPersonal(false)}>Original order</button>
      <button className={control} aria-pressed={personal} onClick={()=>setPersonal(true)}>For you</button>
      {personal && <span className="text-xs text-muted">Ordered by your section votes.</span>}
    </div>}
    <div className="paper-grid">{ordered.map((story,i) => {
      const row = reader?.rows.find(r => r.issue_date === date && r.story_id === story.id) ??
        { issue_date: date, story_id: story.id, section:story.section, title:story.title, saved:false, reaction:null };
      return <Article key={readingKey(row)} row={row}>{render(story,i)}</Article>;
    })}</div>
  </>;
}

function Article({ row, children }: { row: Reading; children: ReactNode }) {
  const reader = useContext(ReadingContext);
  const [open,setOpen] = useState(false);
  const [show,setShow] = useState(false);
  const hidden = row.reaction === "dismissed" || row.reaction === "known";
  const active = choices.find(([key])=>key===row.reaction);
  const Save = row.saved ? BookmarkCheck : Bookmark;
  return <article id={row.story_id} className="min-w-0 scroll-mt-24 py-6 [overflow-wrap:anywhere]">
    {reader && hidden && !show ? <div className="space-y-1 text-sm text-muted">
      <p className="paper-kicker">{row.section} · {row.reaction === "known" ? "Already knew this" : "Dismissed"}</p>
      <button className={control} onClick={()=>setShow(true)}>Show story</button>
      <button className={control} disabled={reader.busy} onClick={()=>reader.change(row,row.reaction!)}><Undo2 className="size-4"/>Undo</button>
    </div> : <>
      {children}
      {reader && <div className="mt-2">
        <div className="flex flex-wrap items-center gap-1">
          <button className={control} aria-pressed={row.saved} aria-label={"Save "+row.title} disabled={reader.busy} onClick={()=>reader.change(row,"save")}>
            <Save className="size-4" />{row.saved ? "Saved" : "Save"}
          </button>
          <button className={control} aria-expanded={open} onClick={()=>setOpen(!open)}>
            <SlidersHorizontal className="size-4" />{active?.[1] ?? "Feedback"}
          </button>
        </div>
        {open && <div className="mt-1 rounded-2xl border border-line bg-raised p-2">
          <p className="px-2 py-2 text-xs leading-5 text-muted">More and Less adjust where {row.section} appears in your personal order. Tap again to undo.</p>
          <div className="grid grid-cols-2 gap-1">{choices.map(([key,label,Icon])=>
            <button key={key} className={control+" px-1"} disabled={reader.busy} aria-pressed={row.reaction===key}
              onClick={()=>{setShow(false); setOpen(false); void reader.change(row,key);}}>
              <Icon className="size-4 shrink-0"/>{label}
            </button>)}</div>
        </div>}
      </div>}
    </>}
  </article>;
}
