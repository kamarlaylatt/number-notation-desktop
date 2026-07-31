import { useState } from 'react'
import { type Bar, linkedChords, renderChord } from '@/lib/music'
import { cn } from '@/lib/utils'

interface Props {
  bars: Bar[]
  musicKey: string
  link?: number[]
  chordWordIndices?: Record<number, number>
  lineWords: string[]
  onLink: (link: number[]) => void
  onUnlink: () => void
  onSetChordWord: (chordIndex: number, wordIndex: number) => void
  onClearChordWord: (chordIndex: number) => void
}

function barLabel(bar: Bar, musicKey: string): string {
  return bar.notes.map((n) => renderChord(n.chord, musicKey)).join(' ')
}

/** Inline chip picker for linking a lyric line to bars in its section, and
 *  (once linked) assigning each chord in that link to the specific word it
 *  sits above in "Clean L" mode — tap a chord, then tap its word. */
export default function BarLinkPicker({
  bars,
  musicKey,
  link,
  chordWordIndices,
  lineWords,
  onLink,
  onUnlink,
  onSetChordWord,
  onClearChordWord,
}: Props) {
  const [armedChordIndex, setArmedChordIndex] = useState<number | null>(null)
  const linked = new Set(link ?? [])
  const chords = linkedChords(bars, link, musicKey)

  function toggleBar(barId: number) {
    setArmedChordIndex(null)
    if (linked.has(barId)) {
      const next = (link ?? []).filter((id) => id !== barId)
      if (next.length) onLink(next)
      else onUnlink()
    } else {
      onLink([...(link ?? []), barId])
    }
  }

  function wordIndexForChord(chordIndex: number): number {
    return chordWordIndices?.[chordIndex] ?? chordIndex
  }

  function chordsAtWordIndex(wordIndex: number): string[] {
    return chords.filter((_, chordIndex) => wordIndexForChord(chordIndex) === wordIndex)
  }

  /** Tap while a chord is armed to place it on this word/slot. Tap an
   *  already-assigned word/slot with nothing armed to unlink it — reverts
   *  every chord pointing there back to its default position. */
  function handleWordTap(wordIndex: number) {
    if (armedChordIndex !== null) {
      onSetChordWord(armedChordIndex, wordIndex)
      setArmedChordIndex(null)
      return
    }
    chords.forEach((_, chordIndex) => {
      if (wordIndexForChord(chordIndex) === wordIndex) onClearChordWord(chordIndex)
    })
  }

  return (
    <div className="rack-inset mt-1 mb-2 p-2.5 border-primary/40">
      <p className="rack-label text-[0.6875rem] text-muted-foreground mb-2">Bars this line covers</p>
      <div className="flex flex-wrap items-center gap-1 mb-2">
        {bars.map((bar, i) => (
          <div key={bar.id} className="flex items-center gap-1">
            {i > 0 && <span className="text-muted-foreground text-xs">|</span>}
            <button
              onClick={() => toggleBar(bar.id)}
              className={cn(
                'text-xs font-mono px-2 py-1 rounded-md border transition-colors whitespace-nowrap',
                linked.has(bar.id)
                  ? 'bg-primary border-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:border-primary/60'
              )}
            >
              {barLabel(bar, musicKey)}
            </button>
          </div>
        ))}
      </div>

      {chords.length > 0 && lineWords.length > 0 && (
        <>
          <p className="rack-label text-[0.6875rem] text-muted-foreground mb-1.5">
            Tap a chord, then tap the word it sits above — a word can take more than one.
            Tap an assigned word again (with no chord armed) to unlink it.
          </p>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {chords.map((chord, i) => (
              <button
                key={i}
                onClick={() => setArmedChordIndex(armedChordIndex === i ? null : i)}
                className={cn(
                  'text-xs font-mono px-2 py-1 rounded-md border transition-colors',
                  armedChordIndex === i
                    ? 'bg-primary border-primary text-primary-foreground ring-2 ring-primary/40'
                    : 'border-border bg-background text-primary hover:border-primary/60'
                )}
              >
                {chord}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {lineWords.map((word, wordIndex) => {
              const assigned = chordsAtWordIndex(wordIndex)
              return (
                <button
                  key={wordIndex}
                  onClick={() => handleWordTap(wordIndex)}
                  title={assigned.length > 0 && armedChordIndex === null ? 'Tap to unlink' : undefined}
                  className={cn(
                    'text-xs px-2 py-1 rounded-md border transition-colors',
                    assigned.length > 0
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:border-primary/60'
                  )}
                >
                  {word}
                  {assigned.length > 0 ? ` · ${assigned.join(', ')}` : ''}
                </button>
              )
            })}
            {(() => {
              const endIndex = lineWords.length
              const assigned = chordsAtWordIndex(endIndex)
              return (
                <button
                  onClick={() => handleWordTap(endIndex)}
                  title={
                    assigned.length > 0 && armedChordIndex === null
                      ? 'Tap to unlink'
                      : 'Free space after the last word, for chords that fall past the end of the line'
                  }
                  className={cn(
                    'text-xs px-2 py-1 rounded-md border border-dashed transition-colors',
                    assigned.length > 0
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-border/60 bg-background text-muted-foreground hover:border-primary/60'
                  )}
                >
                  {assigned.length > 0 ? assigned.join(', ') : '--'}
                </button>
              )
            })()}
          </div>
        </>
      )}
    </div>
  )
}
