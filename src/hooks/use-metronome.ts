import { useCallback, useEffect, useRef, useState } from "react";

import { normalizeBeatsCount, secondsPerBeat } from "@/lib/metronome";

interface Options {
  bpm: number;
  beatsPerBar: number;
  volume: number; // 0..1
  muted: boolean;
}

interface Result {
  playing: boolean;
  /** 0-based beat index, or -1 while stopped. */
  currentBeat: number;
  toggle: () => void;
  stop: () => void;
}

const SCHEDULER_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_S = 0.12;
const START_DELAY_S = 0.06;

const DOWNBEAT_FREQ_HZ = 1000;
const BEAT_FREQ_HZ = 700;
/** One peak level for every beat: the downbeat differs in pitch ("tik") but
 *  not in loudness. */
const CLICK_LEVEL = 0.5;
const CLICK_ATTACK_S = 0.002;
const CLICK_DECAY_S = 0.06;
const CLICK_STOP_S = 0.07;

interface AudioEngine {
  ctx: AudioContext;
  master: GainNode;
}

interface VisualBeat {
  time: number;
  beat: number;
}

/** Schedule one short oscillator click on the audio clock. The downbeat uses a
 *  higher pitch ("tik") than the other beats ("tok"), but every beat has the
 *  same peak level. */
function scheduleClick(engine: AudioEngine, time: number, accent: boolean): OscillatorNode {
  const osc = engine.ctx.createOscillator();
  const envelope = engine.ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(accent ? DOWNBEAT_FREQ_HZ : BEAT_FREQ_HZ, time);

  // Short attack and exponential decay: a clean click with no hard start
  // transient.
  envelope.gain.setValueAtTime(0.0001, time);
  envelope.gain.exponentialRampToValueAtTime(CLICK_LEVEL, time + CLICK_ATTACK_S);
  envelope.gain.exponentialRampToValueAtTime(0.0001, time + CLICK_DECAY_S);

  osc.connect(envelope);
  envelope.connect(engine.master);
  osc.start(time);
  osc.stop(time + CLICK_STOP_S);

  return osc;
}

/**
 * Web Audio metronome engine: a 25 ms lookahead scheduler against
 * `AudioContext.currentTime` (never per-beat `setTimeout`, which drifts and
 * stalls in a backgrounded webview), plus a rAF pump that turns the audio
 * clock into the current beat index for the LED display.
 *
 * This hook is called by `metronome-bar.tsx` — not by `EditorPage` — because
 * `currentBeat` changes up to ~7 times/s and lifting it to the page hub would
 * re-render every section/bar on every beat. It holds only ephemeral playback
 * state; the song tempo itself lives in `editor-store.ts` and volume/mute live
 * in `use-metronome-settings.ts`.
 */
export function useMetronome({ bpm, beatsPerBar, volume, muted }: Options): Result {
  const [playing, setPlaying] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(-1);

  const playingRef = useRef(false);
  const startingRef = useRef(false);
  /** Bumped by stop/unmount so an in-flight `ctx.resume()` cannot resurrect a
   *  stopped metronome (and so an old start cannot clobber a newer one). */
  const generationRef = useRef(0);
  const mountedRef = useRef(true);

  const bpmRef = useRef(bpm);
  const beatsRef = useRef(beatsPerBar);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);

  // Same "latest value" ref pattern as use-editor-history.ts: the scheduler
  // and its callbacks are stable, but must always see the current props.
  bpmRef.current = bpm;
  beatsRef.current = beatsPerBar;
  volumeRef.current = volume;
  mutedRef.current = muted;

  const audioRef = useRef<AudioEngine | null>(null);
  const intervalRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const nextBeatTimeRef = useRef(0);
  const nextBeatIndexRef = useRef(0);
  const visualQueueRef = useRef<VisualBeat[]>([]);
  const sourcesRef = useRef<Set<OscillatorNode>>(new Set());

  const scheduleDue = useCallback(() => {
    const engine = audioRef.current;
    if (!engine || !playingRef.current) return;

    const ctx = engine.ctx;
    const now = ctx.currentTime;
    const beats = normalizeBeatsCount(beatsRef.current);

    // If the interval was stalled long enough that the next beat is already in
    // the past (background throttle, a long main-thread block), Web Audio would
    // fire every overdue click at once. Re-anchor the clock, but keep the beat
    // index: forcing 0 here would turn an arbitrary beat into the accented
    // downbeat after any stall, which sounds like a random loud tick.
    if (nextBeatTimeRef.current < now) {
      nextBeatTimeRef.current = now + START_DELAY_S;
      visualQueueRef.current = [];
    }

    while (nextBeatTimeRef.current < now + SCHEDULE_AHEAD_S) {
      const beat = nextBeatIndexRef.current % beats;
      const time = nextBeatTimeRef.current;
      const osc = scheduleClick(engine, time, beat === 0);
      sourcesRef.current.add(osc);
      osc.onended = () => sourcesRef.current.delete(osc);

      visualQueueRef.current.push({ time, beat });

      nextBeatTimeRef.current += secondsPerBeat(bpmRef.current);
      nextBeatIndexRef.current = (nextBeatIndexRef.current + 1) % beats;
    }
  }, []);

  const pumpVisual = useCallback(() => {
    const step = () => {
      const engine = audioRef.current;
      if (!engine || !playingRef.current) return;

      const now = engine.ctx.currentTime;
      let latest: number | null = null;
      const queue = visualQueueRef.current;
      while (queue.length > 0 && queue[0].time <= now) {
        latest = queue.shift()!.beat;
      }
      if (latest !== null) setCurrentBeat(latest);

      rafRef.current = requestAnimationFrame(step);
    };

    step();
  }, []);

  const stop = useCallback(() => {
    generationRef.current += 1;
    playingRef.current = false;
    startingRef.current = false;

    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    visualQueueRef.current = [];
    for (const osc of sourcesRef.current) {
      try {
        osc.stop();
      } catch {
        // Already stopped (or never started) — nothing to do.
      }
    }
    sourcesRef.current.clear();

    if (mountedRef.current) {
      setPlaying(false);
      setCurrentBeat(-1);
    }
  }, []);

  const start = useCallback(async () => {
    if (playingRef.current || startingRef.current) return;

    const generation = generationRef.current + 1;
    generationRef.current = generation;
    startingRef.current = true;

    try {
      let engine = audioRef.current;
      if (!engine) {
        const AudioContextCtor = window.AudioContext;
        if (!AudioContextCtor) throw new Error("Web Audio is not available");

        // Constructing in the click handler (not in an effect) is what
        // satisfies the plain-browser autoplay policy.
        const ctx = new AudioContextCtor();
        const master = ctx.createGain();
        master.gain.value = mutedRef.current
          ? 0
          : volumeRef.current * volumeRef.current;
        master.connect(ctx.destination);
        engine = { ctx, master };
        audioRef.current = engine;
      }

      if (engine.ctx.state === "suspended") await engine.ctx.resume();

      // stop() may have run while resume() was pending; don't resurrect it.
      if (!mountedRef.current || generation !== generationRef.current) {
        if (generation === generationRef.current) startingRef.current = false;
        return;
      }

      playingRef.current = true;
      startingRef.current = false;
      nextBeatTimeRef.current = engine.ctx.currentTime + START_DELAY_S;
      nextBeatIndexRef.current = 0;
      visualQueueRef.current = [];

      setPlaying(true);
      setCurrentBeat(-1);

      scheduleDue();
      intervalRef.current = window.setInterval(scheduleDue, SCHEDULER_INTERVAL_MS);
      rafRef.current = requestAnimationFrame(pumpVisual);
    } catch (error) {
      console.error("Metronome could not start", error);
      if (generation === generationRef.current) {
        startingRef.current = false;
        stop();
      }
    }
  }, [pumpVisual, scheduleDue, stop]);

  const toggle = useCallback(() => {
    if (playingRef.current) stop();
    else void start();
  }, [start, stop]);

  // Volume/mute changes ramp the master gain so toggling doesn't click.
  useEffect(() => {
    const engine = audioRef.current;
    if (!engine) return;
    const target = muted ? 0 : volume * volume;
    engine.master.gain.setTargetAtTime(target, engine.ctx.currentTime, 0.01);
  }, [volume, muted]);

  // A hidden tab/webview throttles timers, so the lookahead would starve and
  // then burst on return. Stop rather than pretend to keep time.
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") stop();
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [stop]);

  // A Time change re-groups the clicks from the next bar's downbeat.
  useEffect(() => {
    nextBeatIndexRef.current = 0;
  }, [beatsPerBar]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stop();
      const engine = audioRef.current;
      audioRef.current = null;
      if (engine) {
        void engine.ctx.close().catch(() => {
          // Already closed.
        });
      }
    };
  }, [stop]);

  return { playing, currentBeat, toggle, stop };
}
