"use client";

import { useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Shuffle, Square } from "lucide-react";
import { Button } from "@/components/ui/button";

const names = ["D3", "F3", "G3", "A3", "C4", "D4", "F4", "G4", "A4", "C5"];
const midi = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72];
const initial = [2, 5, 4, 8, 6, 3, 5, 1];
const beat = 400;

function pluck(audio: AudioContext, index: number) {
  const voice = audio.createOscillator();
  const volume = audio.createGain();
  const t = audio.currentTime;
  voice.type = "triangle";
  voice.frequency.value = 440 * 2 ** ((midi[index] - 69) / 12);
  volume.gain.setValueAtTime(0, t);
  volume.gain.linearRampToValueAtTime(0.13, t + 0.012);
  volume.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
  voice.connect(volume).connect(audio.destination);
  voice.start();
  voice.stop(t + 1.4);
}

export function StarSketch() {
  const [notes, setNotes] = useState(initial);
  const [active, setActive] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const sound = useRef<AudioContext | null>(null);
  const sequence = useRef(notes);
  const timer = useRef<number | undefined>(undefined);
  const playing = active !== null;

  useEffect(() => { sequence.current = notes; }, [notes]);
  useEffect(() => {
    function onVisibility() {
      if (document.hidden) {
        window.clearInterval(timer.current);
        void sound.current?.close();
        sound.current = null;
        setActive(null);
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer.current);
      void sound.current?.close();
      sound.current = null;
    };
  }, []);

  async function toggle() {
    if (sound.current) {
      window.clearInterval(timer.current);
      void sound.current.close();
      sound.current = null;
      setActive(null);
      return;
    }
    try {
      const audio = new AudioContext();
      sound.current = audio;
      setFailed(false);
      setActive(0);
      await audio.resume();
      if (sound.current !== audio) return;
      let step = 0;
      const tick = () => {
        pluck(audio, sequence.current[step]);
        setActive(step);
        step = (step + 1) % initial.length;
      };
      tick();
      timer.current = window.setInterval(tick, beat);
    } catch {
      void sound.current?.close();
      sound.current = null;
      setFailed(true);
      setActive(null);
    }
  }

  return <>
    <p className="text-sm text-muted">Play the loop, then drag a star up or down. Try changing just the last note.</p>
    <div className="vesper-score my-5">
      <svg viewBox="0 0 8 9" preserveAspectRatio="none" className="absolute inset-x-0 top-3 h-36 w-full" aria-hidden>
        <polyline points={notes.map((note, i) => `${i + 0.5},${9 - note}`).join(" ")}
          fill="none" stroke="var(--light)" strokeWidth="1.5" opacity=".7" vectorEffect="non-scaling-stroke" />
      </svg>
      {notes.map((note, i) => <label key={i} className="relative flex min-w-0 flex-col items-center gap-2" data-active={active === i}>
        <input className="vesper-note" type="range" min="0" max="9" value={note}
          aria-label={`Star ${i + 1}`} aria-valuetext={names[note]}
          onChange={e => {
            const pitch = e.currentTarget.valueAsNumber;
            setNotes(old => old.map((n, j) => j === i ? pitch : n));
          }} />
        <span className="font-mono text-xs">{names[note]}</span>
      </label>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="primary" onClick={toggle}>{playing ? <Square className="size-4" /> : <Play className="size-4" />}{playing ? "Stop" : "Play"}</Button>
      <Button onClick={() => setNotes(initial.map(() => Math.floor(Math.random() * names.length)))}><Shuffle className="size-4" /> Remix</Button>
      <Button variant="ghost" onClick={() => setNotes(initial)}><RotateCcw className="size-4" /> Reset</Button>
    </div>
    {failed && <p role="alert" className="mt-3 text-sm text-danger">Audio couldn’t start. Try opening this in another browser.</p>}
    <p className="mt-4 text-xs text-muted">Closing the sketch clears your tune.</p>
  </>;
}
