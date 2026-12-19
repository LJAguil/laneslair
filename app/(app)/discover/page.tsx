import type { Metadata } from "next";
import { Suspense } from "react";
import { EditionNav, EditionReader } from "@/components/discover/edition-reader";
import { DiscoverView } from "@/components/discover/discover-view";
import { publishedDiscoverCatalog } from "@/lib/discover/feeds/published";
import { candidateCurationNote } from "@/lib/discover/candidate";
import { createClient } from "@/lib/supabase/server";
import { readNewspaper } from "@/lib/discover/daily/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Discover" };

export default function DiscoverPage({ searchParams }: PageProps<"/discover">) {
  return <Suspense fallback={<section aria-label="Discover" aria-busy="true" className="space-y-3">
    <h1 className="text-2xl font-semibold">Discover</h1>
    <p className="text-sm text-muted">{candidateCurationNote}</p>
    <p role="status" className="text-sm text-muted">Loading Discover picks…</p>
  </section>}><PublishedDiscover searchParams={searchParams} /></Suspense>;
}

async function PublishedDiscover({ searchParams }: Pick<PageProps<"/discover">, "searchParams">) {
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) redirect("/login?next=%2Fdiscover");
  const { view, issue } = await searchParams;
  if (view === "saved") return <EditionReader key={data.user.id} userId={data.user.id} archive={false} saved />;
  if (view !== "browse") {
    const archive = view === "archive";
    const date = Array.isArray(issue) ? "" : issue;
    const paper = await readNewspaper(date, archive);
    return <EditionReader key={data.user.id} userId={data.user.id} archive={archive} issue={date} {...paper} />;
  }
  const catalog = await publishedDiscoverCatalog();
  return <><EditionNav mode="browse" /><DiscoverView key={data.user.id} userId={data.user.id} items={catalog.items} feed={catalog.feed} updates={catalog.updates} curationNote={candidateCurationNote} /></>;
}
