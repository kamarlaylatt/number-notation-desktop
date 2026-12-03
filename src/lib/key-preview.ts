import { keyToSemitone } from '@/lib/music'

/**
 * Pure pitch math for the "hear the key" preview: a named key's major tonic
 * triad as MIDI pitches and frequencies. No Web Audio, React or `window` here
 * — the AudioContext and piano envelope live in `hooks/use-key-preview.ts`,
 * so `key-preview.test.ts` stays in the node-environment suite.
 *
 * The root sits at MIDI 60 (middle C) plus the key's own semitone offset, so
 * the chord sounds in the octave a musician would expect for that key
 * (C4–B4 roots) rather than being transposed into one home octave. The triad
 * is major — the tonic of a major key, the only key family this app models.
 */

/** MIDI pitch of C4, the tonic octave every key is voiced from. */
export const PREVIEW_ROOT_MIDI = 60

/** Semitones above the root for a major third and a perfect fifth. */
const MAJOR_THIRD = 4
const PERFECT_FIFTH = 7

/** 12-tone equal temperament, anchored at A4 = 440 Hz (MIDI 69). */
export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

/** MIDI pitches of a key's major tonic triad (root, third, fifth), or `null`
 *  for "Number" mode / an unrecognized key — there is no tonic to sound. */
export function tonicTriadMidi(key: string): number[] | null {
  const semitone = keyToSemitone(key)
  if (semitone === undefined) return null
  const root = PREVIEW_ROOT_MIDI + semitone
  return [root, root + MAJOR_THIRD, root + PERFECT_FIFTH]
}

/** Frequencies (Hz) of a key's major tonic triad, or `null` when the key has
 *  no named tonic to preview. */
export function tonicTriadFrequencies(key: string): number[] | null {
  const midi = tonicTriadMidi(key)
  return midi === null ? null : midi.map(midiToFrequency)
}
