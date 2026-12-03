import { describe, expect, it } from 'vitest'
import { KEYS } from '@/lib/music'
import {
  PREVIEW_ROOT_MIDI,
  midiToFrequency,
  tonicTriadFrequencies,
  tonicTriadMidi,
} from '@/lib/key-preview'

describe('midiToFrequency', () => {
  it('anchors A4 at 440 Hz', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 6)
  })

  it('puts middle C at ~261.63 Hz', () => {
    expect(midiToFrequency(60)).toBeCloseTo(261.6255653, 5)
  })
})

describe('tonicTriadMidi', () => {
  it('builds the major tonic triad from middle C for C', () => {
    expect(tonicTriadMidi('C')).toEqual([PREVIEW_ROOT_MIDI, 64, 67])
  })

  it('voices other keys from their own tonic in the C4–B4 octave', () => {
    expect(tonicTriadMidi('A')).toEqual([69, 73, 76])
    expect(tonicTriadMidi('Bb')).toEqual([70, 74, 77])
    expect(tonicTriadMidi('B')).toEqual([71, 75, 78])
  })

  it('treats a legacy sharp spelling as the same pitch as its flat name', () => {
    expect(tonicTriadMidi('F#')).toEqual(tonicTriadMidi('Gb'))
  })

  it('has no tonic in Number mode or for an unknown key', () => {
    expect(tonicTriadMidi('Number')).toBeNull()
    expect(tonicTriadMidi('H')).toBeNull()
  })
})

describe('tonicTriadFrequencies', () => {
  it('maps every named key to three strictly ascending frequencies', () => {
    for (const key of KEYS) {
      const frequencies = tonicTriadFrequencies(key)
      expect(frequencies).not.toBeNull()
      expect(frequencies!).toHaveLength(3)
      expect(frequencies![0]).toBeLessThan(frequencies![1])
      expect(frequencies![1]).toBeLessThan(frequencies![2])
    }
  })

  it('matches the 12-TET frequencies of C major', () => {
    expect(tonicTriadFrequencies('C')).toEqual([
      261.6255653005986,
      329.6275569128699,
      391.99543598174927,
    ])
  })

  it('is null when there is no named tonic to sound', () => {
    expect(tonicTriadFrequencies('Number')).toBeNull()
  })
})
