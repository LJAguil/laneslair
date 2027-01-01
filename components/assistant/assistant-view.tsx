import { Bot } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { OptionalJourney } from "@/components/journey/picks";

/** Retained for old bookmarks; no simulated conversations or replies. */
export function AssistantView() {
  return <>
    <PageHeader title="AI Assistant" description="An assistant hasn’t been connected yet." />
    <Card className="mx-auto max-w-xl space-y-4">
      <Bot className="h-8 w-8 text-accent" aria-hidden="true" />
      <h2 className="text-lg font-semibold">Your real plans are on Today</h2>
      <p className="text-sm leading-relaxed text-muted">Choose a focus, review your tasks, and track your progress there. This page has no chat history or generated replies.</p>
      <Link href="/" className={buttonClasses("primary")}>Go to Today</Link>
      <OptionalJourney mode="assistant" />
    </Card>
  </>;
}
