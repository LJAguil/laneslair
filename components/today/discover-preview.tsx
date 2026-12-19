"use client";

import Link from "next/link";
import { editionDay, editionHref, type Edition } from "@/lib/discover/editions";
import { ExternalLink, Music2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { assessItem } from "@/lib/discover/catalog";
import { discoverClockSnapshot, discoverServerClockSnapshot, subscribeDiscoverClock } from "@/lib/discover/clock";
import { displayWindow, newsFormatLabels, publicationLabel, safeLink } from "@/lib/discover/presentation";
import type { TodayPick } from "@/lib/discover/today-pick";
import { Dialog } from "@/components/ui/dialog";
import { StarSketch } from "./star-sketch";

export function DiscoverPreview({ pick, unavailable = false, daily }: { pick: TodayPick | null; unavailable?: boolean; daily?: Edition }) {
  if (daily) return <DailyPreview paper={daily} />;
  if (!pick) return <Evergreen unavailable={unavailable} />;
  return <CurrentPick pick={pick} />;
}

function DailyPreview({ paper }: { paper: Edition }) {
  const now = useSyncExternalStore(subscribeDiscoverClock, discoverClockSnapshot, discoverServerClockSnapshot);
  if (now === null) return <p className="text-sm text-muted">Checking the edition.</p>;
  const lead = paper.stories.find(story => !story.startsAt || Date.parse(story.startsAt) > now);
  if (!lead || editionDay(now) !== paper.date) return <Evergreen />;
  return <Link className="block py-1 hover:underline [overflow-wrap:anywhere]" href={editionHref(paper.date)}>
    <span className="block text-xs text-muted">Today’s edition · {paper.stories.length} {paper.stories.length === 1 ? "story" : "stories"}</span>
    <span className="mt-1 block text-[15px] font-medium">{lead.title}</span>
  </Link>;
}

function CurrentPick({ pick: { item, source } }: { pick: TodayPick }) {
  // An open tab can outlive the original server selection.
  const now = useSyncExternalStore(subscribeDiscoverClock, discoverClockSnapshot, discoverServerClockSnapshot);
  if (now === null) return <p className="text-sm text-muted">Checking this pick…</p>;
  return <PickAtTime pick={{ item, source }} now={now} />;
}

export function PickAtTime({ pick: { item, source }, now }: { pick: TodayPick; now: number }) {
  const url = safeLink(item.evidence.url);
  if (!url || assessItem(item, [source], now).placement !== "main") return <Evergreen />;
  return <a href={url} target="_blank" rel="noopener noreferrer" className="group block py-1 [overflow-wrap:anywhere]">
    <span className="block text-xs leading-relaxed text-muted">
      {item.kind === "news" ? newsFormatLabels[item.format] : item.city} · {source.name} ·{" "}
      {item.kind === "news" ? publicationLabel(item) : displayWindow(item.window)}
    </span>
    <span className="mt-1 block text-[15px] font-medium group-hover:underline">
      {item.title} <ExternalLink className="inline size-3.5 text-muted" aria-label="Opens in a new tab" />
    </span>
  </a>;
}

function Evergreen({ unavailable = false }: { unavailable?: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="group block min-h-11 py-1 text-left" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <span className="block text-xs text-muted">{unavailable ? "Discover updates unavailable" : "No fresh picks"} · Evergreen</span>
      <span className="mt-1 flex items-center gap-2 text-[15px] font-medium group-hover:underline">
        <Music2 className="size-4 shrink-0 text-[var(--light)]" aria-hidden /> Turn eight stars into a melody
      </span>
    </button>
    <Dialog title="Play the night sky" open={open} onClose={() => setOpen(false)}><StarSketch /></Dialog>
  </>;
}
