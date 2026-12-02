import { DEFAULT_TEMPO, TEMPO_MAX, TEMPO_MIN } from "@/lib/constants";

/**
 * Pure tempo + tap-tempo math for the editor's metronome transport.
 *
 * Deliberately free of React, Web Audio and `performance.now()` so the
 * deterministic parts can be unit-tested in the node-environment Vitest suite
 * (`metronome.test.ts`). The AudioContext and scheduler live in
 * `src/hooks/use-metronome.ts`; the component passes raw timestamps here.
 */

/** Round to a whole BPM and clamp to the same 20–400 range the `.sn` parser
 *  enforces. Non-finite input falls back to the song default rather than
 *  producing `NaN` in a readout or a zero-length beat interval. */
export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_TEMPO;
  return Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, Math.round(bpm)));
}

/** Parse a BPM text field. Returns `null` for empty/invalid text so a
 *  `DraftInput` can revert instead of committing a bogus tempo. */
export function parseBpmInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return null;
  return clampBpm(value);
}

/** Seconds between clicks. Clamps first, so a stray 0 cannot divide by zero. */
export function secondsPerBeat(bpm: number): number {
  return 60 / clampBpm(bpm);
}

/** Beats in a bar from a time-signature numerator. Always at least 1. */
export function normalizeBeatsCount(beats: number): number {
  return Number.isFinite(beats) && beats >= 1 ? Math.floor(beats) : 1;
}

/** Convenience wrapper for a `[numerator, denominator]` time signature. */
export function beatsPerBar(timeSignature: readonly [number, number]): number {
  return normalizeBeatsCount(timeSignature[0]);
}

/** A tap pause longer than this ends the tap session (and commits it). 2 s is
 *  deliberately generous so a slow 40 BPM tap sequence (1.5 s apart) is not
 *  split into one-tap sessions. */
export const TAP_RESET_MS = 2000;

/**
 * Estimate BPM from tap timestamps in milliseconds. Uses the **median**
 * interval, which tolerates one badly-timed tap far better than a mean.
 * Returns `null` until there are at least two usable intervals.
 */
export function bpmFromTapTimestamps(taps: readonly number[]): number | null {
  if (taps.length < 2) return null;

  const intervals: number[] = [];
  for (let i = 1; i < taps.length; i++) {
    const interval = taps[i] - taps[i - 1];
    if (Number.isFinite(interval) && interval > 0) intervals.push(interval);
  }
  if (intervals.length === 0) return null;

  intervals.sort((a, b) => a - b);
  const middle = Math.floor(intervals.length / 2);
  const median =
    intervals.length % 2 === 0
      ? (intervals[middle - 1] + intervals[middle]) / 2
      : intervals[middle];

  return clampBpm(60_000 / median);
}
