import { describe, expect, it } from 'vitest'
import { buildSongPdf } from '@/lib/pdf-export'
import type { MusicStructure } from '@/lib/music'

function numberModeStructureWithAccidentals(): MusicStructure {
  return {
    version: 0.2,
    data: {
      key: 'Number',
      defaultTimeSig: [4, 4],
      arrangement: [1],
      sections: [
        {
          id: 1,
          name: 'Verse 1',
          bars: [
            {
              id: 1,
              timeSignature: [4, 4],
              notes: [
                { chord: { note: '7', accidental: 'b' } }, // renders '♭7'
                { chord: { note: '1' } },
                { chord: { note: '4', accidental: '#' } }, // renders '♯4'
                { chord: { note: '5' } },
              ],
            },
          ],
          lyrics: [],
        },
      ],
    },
  }
}

// Bars/chords/rests are drawn as separate colored tokens plus filled-rectangle
// separators (see `pdf-export.ts`'s `drawItems`/`drawSeparator`), mirroring the
// on-screen preview's `ChordTokens`/`BarSeparator` — there is no longer a
// single string containing literal `|`/`||` characters to assert against.
describe('buildSongPdf', () => {
  it('does not corrupt individual tokens when a Number-mode chord has an accidental', () => {
    // jsPDF's standard-14 fonts use WinAnsiEncoding, which has no glyph for
    // '♯'/'♭'. Any character outside that encoding makes jsPDF fall back to
    // emitting the *entire* string as raw UTF-16BE code units — recognizable
    // as an 0x00 byte before every character. Before the fix this made a whole
    // bar line render as garbage in a PDF viewer, not just the accidental.
    const bytes = buildSongPdf('Song', 120, '', numberModeStructureWithAccidentals(), 'chords')
    const raw = Buffer.from(bytes).toString('latin1')

    const utf16beNullPrefix = /\(\x00/
    expect(raw).not.toMatch(utf16beNullPrefix)
    expect(raw).not.toContain('♯')
    expect(raw).not.toContain('♭')

    // The accidental itself is never handed to doc.text() at all — not even
    // as an ASCII transliteration — so the degree number is its own bare
    // `Tj` call, with no 'b'/'#' sharing the string.
    expect(raw).toContain('(7) Tj')
    expect(raw).toContain('(1) Tj')
    expect(raw).toContain('(4) Tj')
    expect(raw).toContain('(5) Tj')
    expect(raw).not.toContain('(b7)')
    expect(raw).not.toContain('(#4)')

    // ♭ is drawn as a stroked stem plus a stroked (not filled) two-segment
    // bezier bowl returning to the foot of the stem, so it keeps an open
    // hole in the middle (`drawFlatGlyph`'s `doc.lines(..., 'S', false)`).
    expect(raw).toMatch(/ c\n[\d.\s-]+ c\nS/)
    // ♯ is drawn as four stroked line segments (`drawSharpGlyph`), and the
    // flat's stem/bowl add two more strokes — six `S` operators in total.
    expect(raw.match(/\nS\n/g)?.length ?? 0).toBeGreaterThanOrEqual(6)
  })

  it('leaves named-key chords (no accidental glyphs involved) unaffected', () => {
    const structure: MusicStructure = {
      version: 0.2,
      data: {
        key: 'C',
        defaultTimeSig: [4, 4],
        arrangement: [1],
        sections: [
          {
            id: 1,
            name: 'Verse 1',
            bars: [
              {
                id: 1,
                timeSignature: [4, 4],
                notes: [
                  { chord: { note: '1' } },
                  { chord: { note: '4' } },
                  { chord: { note: '5' } },
                  { chord: { note: '1' } },
                ],
              },
            ],
            lyrics: [],
          },
        ],
      },
    }

    const bytes = buildSongPdf('Song', 120, '', structure, 'chords')
    const raw = Buffer.from(bytes).toString('latin1')
    expect(raw).toContain('(C) Tj')
    expect(raw).toContain('(F) Tj')
    expect(raw).toContain('(G) Tj')
  })

  it('draws bar separators as filled rectangles, never as literal | characters', () => {
    const structure: MusicStructure = {
      version: 0.2,
      data: {
        key: 'C',
        defaultTimeSig: [4, 4],
        arrangement: [1],
        sections: [
          {
            id: 1,
            name: 'Verse 1',
            bars: [
              { id: 1, timeSignature: [4, 4], notes: [{ chord: { note: '1' } }, { chord: { note: '-' } }] },
              { id: 2, timeSignature: [4, 4], notes: [{ chord: { note: '4' } }, { chord: { note: '5' } }] },
            ],
            lyrics: [],
          },
        ],
      },
    }

    const bytes = buildSongPdf('Song', 120, '', structure, 'chords')
    const raw = Buffer.from(bytes).toString('latin1')

    // No drawn text run contains a bar-separator character.
    expect(raw).not.toMatch(/\([^)]*\|[^)]*\)\s*Tj/)
    // At least one separator was drawn as a filled rectangle (`re` path + `f` fill).
    expect(raw).toMatch(/re\nf/)
  })

  it('scales the body font size with the fontSize parameter', () => {
    const structure: MusicStructure = {
      version: 0.2,
      data: {
        key: 'C',
        defaultTimeSig: [4, 4],
        arrangement: [1],
        sections: [
          {
            id: 1,
            name: 'Verse 1',
            bars: [{ id: 1, timeSignature: [4, 4], notes: [{ chord: { note: '1' } }] }],
            lyrics: [],
          },
        ],
      },
    }

    // Omitting fontSize defaults to 'base' — must match the PDF's original,
    // pre-preference 11pt body font exactly (byte-for-byte with older output).
    const base = Buffer.from(buildSongPdf('Song', 120, '', structure, 'chords')).toString('latin1')
    expect(base).toContain('/F5 11 Tf')

    const xxl = Buffer.from(buildSongPdf('Song', 120, '', structure, 'chords', 'dash', '2xl')).toString('latin1')
    expect(xxl).toContain('/F5 18 Tf')
    expect(xxl).not.toContain('/F5 11 Tf')
  })

  it('includes the tempo in the PDF header', () => {
    const bytes = buildSongPdf('Song', 92, '', numberModeStructureWithAccidentals(), 'chords')
    const raw = Buffer.from(bytes).toString('latin1')
    expect(raw).toContain('Tempo: 92 BPM')
  })
})
