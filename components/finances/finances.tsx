"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { financeRepository } from "@/lib/finances/repository";
import { FinanceWorkspace } from "./workspace";

export function Finances({ userId }: {
  userId: string
}) {
  const [repo] = useState(() => financeRepository(userId));
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const { data } = createClient().auth.onAuthStateChange((_event, session) => {
      if (session?.user.id !== userId) setExpired(true);
    });
    return () => data.subscription.unsubscribe();
  }, [userId]);
  if (expired) return <p role="alert">Your account changed. <a className="underline" href="/finances">Reopen Finances</a>.</p>;
  return <FinanceWorkspace repo={repo} />;
}
