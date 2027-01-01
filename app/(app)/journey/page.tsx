import type { Metadata } from "next";
import { Suspense } from "react";
import { JourneyProvider } from "@/components/journey/provider";
import { Journey } from "@/components/journey/journey";

export const metadata: Metadata = { title: "Discovery Journey" };
export default function JourneyPage() {
  return (
    <Suspense fallback={<p role="status">Opening Discovery Journey…</p>}>
      <JourneyProvider seed>
        <Journey />
      </JourneyProvider>
    </Suspense>
  );
}
