"use client";
import { createContext, useContext, useEffect, useState, useRef, useMemo, type ReactNode } from "react";
import { useCaptureDrafts } from "@/components/inbox/capture-draft-provider";
import { useAppState } from "@/lib/store/app-store";
import { Button } from "@/components/ui/button";
import { JourneyError, journeyRepository, type Change } from "@/lib/journey/repository";
import { progress, type Library } from "@/lib/journey/model";

export interface JourneyState {
  lib: Library;
  today: string;
  owner: string;
  busy: boolean;
  error: string;
  save: (change: Change) => Promise<boolean>;
  clear: () => void;
  refresh: () => void;
}
export const JourneyContext = createContext<JourneyState | null>(null);
export function useJourney() {
  const state = useContext(JourneyContext);
  if (!state) throw Error("Journey provider missing");
  return state;
}
export function JourneyProvider({ children, seed = false }: { children: ReactNode; seed?: boolean }) {
  const { snapshot } = useCaptureDrafts();
  if (!snapshot.ready) return <p role="status">Checking account…</p>;
  if (!snapshot.accountId || snapshot.needsReload)
    return <p role="alert">Account changed. Reload to open Journey.</p>;
  return (
    <Session key={snapshot.accountId + "/" + snapshot.epoch} owner={snapshot.accountId} seed={seed}>
      {children}
    </Session>
  );
}

function Session({ owner, children, seed }: { owner: string; children: ReactNode; seed: boolean }) {
  const { today } = useAppState();
  const repo = useMemo(() => journeyRepository(owner), [owner]);
  const [lib, setLib] = useState<Library>();
  const [attempt, retry] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const clear = () => {
    setMessage("");
    setError("");
  };
  const refresh = () => {
    if (!locked.current) {
      clear();
      setLib(undefined);
      retry((n) => n + 1);
    }
  };
  useEffect(() => {
    let active = true;
    repo
      .load(seed, today)
      .then((data) => {
        if (active) setLib(data);
      })
      .catch((e) => {
        if (active)
          setError(e instanceof JourneyError ? e.message : "Couldn’t load Journey. Check your connection.");
      });
    return () => {
      active = false;
    };
  }, [repo, attempt, seed, today]);

  async function save(change: Change) {
    if (!lib || locked.current) return false;
    locked.current = true;
    setBusy(true);
    clear();
    try {
      await repo.write(change);
      const { row, table, remove } = change;
      const rest = lib[table].filter((r) => r.id !== row.id);
      const next = { ...lib, [table]: remove ? rest : [{ ...row, revision: row.revision + 1 }, ...rest] };
      setLib(next);
      let text = remove ? "Removed." : "Saved.";
      if (change.table === "entries" && !remove && change.row.completed) {
        const year = Number(change.row.completed.slice(0, 4));
        const before = progress(lib, year, today);
        const marks = progress(next, year, today).filter(
          (g) => !g.archived && g.reached.length > (before.find((b) => g.id === b.id)?.reached.length ?? 0),
        );
        if (marks.length)
          text = "✦ A moment worth remembering! " + marks.map((g) => g.title + " · " + g.count).join(" / ");
      }
      setMessage(text);
      return true;
    } catch (e) {
      setError(e instanceof JourneyError ? e.message : "Change unconfirmed. Refresh to check what was saved.");
      return false;
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }
  if (!lib)
    return error ? (
      <div role="alert">
        {error} <Button onClick={refresh}>Retry Journey</Button>
      </div>
    ) : (
      <p role="status">Opening your Journey…</p>
    );
  return (
    <JourneyContext.Provider value={{ lib, today, owner, busy, save, error, clear, refresh }}>
      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm">
          {error}{" "}
          <Button size="sm" onClick={refresh}>
            Refresh
          </Button>
        </p>
      )}
      {message && (
        <button
          type="button"
          onClick={clear}
          className="sticky top-16 z-20 block w-full rounded-xl border border-line bg-raised p-3 text-left text-sm shadow-lg"
        >
          <span role="status">{message}</span> ×
        </button>
      )}
      {children}
    </JourneyContext.Provider>
  );
}
