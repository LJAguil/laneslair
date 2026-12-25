import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Finances } from "@/components/finances/finances";
import { createClient } from "@/lib/supabase/server";

export default function FinancePage() {
  return <Suspense fallback={<p role="status">Opening Finances…</p>}><OwnedFinances /></Suspense>;
}
async function OwnedFinances() {
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) redirect("/login");
  return <Finances key={data.user.id} userId={data.user.id} />;
}
