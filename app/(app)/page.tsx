import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { TodayView } from "@/components/today/today-view";
import { DiscoverPreview } from "@/components/today/discover-preview";
import { publishedDiscoverCatalog } from "@/lib/discover/feeds/published";
import { readNewspaper } from "@/lib/discover/daily/server";
import { editionDay, editionHighlight } from "@/lib/discover/editions";
import { discoverSources } from "@/lib/discover/sources";
import { selectTodayPick } from "@/lib/discover/today-pick";

export const metadata: Metadata = { title: "Today" };
export default function TodayPage() {
  return <TodayView discover={
    <Suspense fallback={<p role="status" className="text-sm text-muted">Checking Discover…</p>}>
      <PublishedPick />
    </Suspense>
  } />;
}

async function PublishedPick() {
  // Keep the dynamic boundary outside the fallback for a failed catalog read.
  await io();
  const preview = await readTodayPick();
  return <DiscoverPreview {...preview} />;
}

async function readTodayPick() {
  try {
    const now = Date.now();
    if (editionHighlight(now)) return { pick: null };
    const { daily } = await readNewspaper();
    if (daily && daily.date === editionDay(now)) return { pick: null, daily };
    const { items, updates } = await publishedDiscoverCatalog();
    const pick = selectTodayPick(items, discoverSources, Date.now());
    return { pick, unavailable: updates.enabled && !updates.available };
  } catch {
    return { pick: null, unavailable: true };
  }
}
