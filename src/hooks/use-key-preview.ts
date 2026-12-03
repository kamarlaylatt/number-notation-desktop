import { useCallback, useEffect, useRef } from "react";

import { tonicTriadFrequencies } from "@/lib/key-preview";

/**
 * One-shot "hear the key" preview — a short synthesized piano chord (the
 * key's major tonic triad) played whenever the user picks a key. Called by
 * `EditorPage`, not the toolbar: the toolbar stays presentational and the
 * page wraps `setKey`/`transpose` with this hook.
 *
 * A single lazily-created AudioContext is shared and reused; it is constructed
 * inside the first key-change event (a user gesture), which is what satisfies
 * the plain-browser autoplay policy — same reasoning as `use-metronome.ts`.
 * There are no samples: a triangle fundamental plus two quiet sine partials
 * under a struck-note envelope approximate a piano. The deterministic pitch
 * math lives in `lib/key-preview.ts`; like `use-metronome.ts`, the Web Audio
 * half is untested by design.
 *
 * "Number" mode has no named tonic, so `play` silently no-ops for it.
 */

/** Peak level of the whole preview, below the metronome's click level. */
const MASTER_LEVEL = 0.8;

const ATTACK_S = 0.006;
/** Scheduling lead so the first sample is never in the past. */
const START_DELAY_S = 0.02;
const STOP_TAIL_S = 0.1;
/** Fade applied to the previous chord when a new key retriggers it (holding a
 *  transpose key or arrow-stepping the key select must not pile chords up). */
const RETRIGGER_RELEASE_S = 0.015;
const RETRIGGER_DISCONNECT_MS = 200;

interface Partial {
  ratio: number;
  level: number;
  /** Time from the note's start until its exponential decay reaches silence. */
  decay: number;
}

/** Triangle fundamental + two quiet sine partials: enough odd-harmonic bite to
 *  read as a struck note without a sample library. The decays are deliberately
 *  long (~3 s) so the chord rings out like a held piano chord rather than a
 *  short blip; a retrigger fades it immediately (RETRIGGER_RELEASE_S above), so
 *  length never piles chords up. */
const PARTIALS: readonly Partial[] = [
  { ratio: 1, level: 0.14, decay: 3.2 },
  { ratio: 2, level: 0.035, decay: 1.8 },
  { ratio: 3, level: 0.012, decay: 1.1 },
];

interface AudioEngine {
  ctx: AudioContext;
  master: GainNode;
}

function scheduleNote(
  ctx: AudioContext,
  destination: AudioNode,
  frequency: number,
  time: number
): void {
  for (const partial of PARTIALS) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = partial.ratio === 1 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(frequency * partial.ratio, time);

    // Struck-note envelope: near-instant attack, exponential decay to silence.
    // Exponential ramps can't touch zero, hence the 0.0001 floor.
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(partial.level, time + ATTACK_S);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + partial.decay);

    osc.connect(gain);
    gain.connect(destination);
    osc.start(time);
    osc.stop(time + partial.decay + STOP_TAIL_S);
  }
}

export function useKeyPreview(): (key: string) => void {
  const engineRef = useRef<AudioEngine | null>(null);
  /** One gain bus per triggered chord, so the next trigger can fade the whole
   *  previous chord out without touching the shared master. */
  const busesRef = useRef<GainNode[]>([]);

  const play = useCallback((key: string) => {
    const frequencies = tonicTriadFrequencies(key);
    if (frequencies === null) return;

    let engine = engineRef.current;
    if (!engine) {
      const AudioContextCtor = window.AudioContext;
      if (!AudioContextCtor) return;
      try {
        const ctx = new AudioContextCtor();
        const master = ctx.createGain();
        master.gain.value = MASTER_LEVEL;
        master.connect(ctx.destination);
        engine = { ctx, master };
        engineRef.current = engine;
      } catch (error) {
        console.error("Key preview could not start", error);
        return;
      }
    }

    const { ctx, master } = engine;
    // A context can come back suspended (e.g. the webview restored it after a
    // period in the background); resume before scheduling so the chord rings.
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {
        // Still blocked — the next in-gesture call will retry.
      });
    }

    const now = ctx.currentTime;
    for (const bus of busesRef.current) {
      bus.gain.cancelScheduledValues(now);
      bus.gain.setTargetAtTime(0.0001, now, RETRIGGER_RELEASE_S);
      window.setTimeout(() => {
        try {
          bus.disconnect();
        } catch {
          // Already disconnected by unmount's context close.
        }
      }, RETRIGGER_DISCONNECT_MS);
    }
    busesRef.current = [];

    const bus = ctx.createGain();
    bus.connect(master);
    busesRef.current.push(bus);

    const start = now + START_DELAY_S;
    for (const frequency of frequencies) {
      scheduleNote(ctx, bus, frequency, start);
    }
  }, []);

  // Closing the context releases every oscillator; a later EditorPage mount
  // lazily creates a fresh one on the next key change.
  useEffect(() => {
    return () => {
      const engine = engineRef.current;
      engineRef.current = null;
      busesRef.current = [];
      if (engine) {
        void engine.ctx.close().catch(() => {
          // Already closed.
        });
      }
    };
  }, []);

  return play;
}
