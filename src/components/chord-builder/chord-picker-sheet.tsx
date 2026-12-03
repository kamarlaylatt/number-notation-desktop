import { useEffect, useRef, useState } from 'react'
import {
  type Accidental,
  type Chord,
  type Degree,
  DEGREES,
  ESSENTIAL_CHORDS,
  QUALITIES,
  QUALITY_LABEL,
  TIME_SIGNATURES,
  degreeToNoteName,
  isPresetQuality,
  parseChordInput,
  renderChord,
} from '@/lib/music'
import { MAX_QUALITY_LENGTH } from '@/lib/constants'
import type { ChordTab } from '@/hooks/use-chord-tab-default'
import { cn } from '@/lib/utils'

export type Panel =
  | { type: 'chord'; barIndex: number; beatIndex: number }
  | { type: 'timesig'; barIndex: number }

interface Props {
  panel: Panel
  closing: boolean
  currentChord: Chord | null
  currentTimeSig: [number, number] | null
  musicKey: string
  /** Which tab to open on — the user's setting (`useChordTabDefault()`), read
   *  by `EditorPage` and threaded down through `SectionList`/`SectionCard`. */
  defaultChordTab: ChordTab
  onClose: () => void
  onPickDegree: (degree: Degree) => void
  onPickAccidental: (accidental: Accidental | undefined) => void
  onPickQuality: (quality: string | undefined) => void
  onPickBaseDegree: (degree: Degree) => void
  onPickBaseAccidental: (accidental: Accidental | undefined) => void
  onPickChord: (chord: Chord) => void
  onPickTimeSig: (ts: [number, number]) => void
}

/** Bottom sheet for editing a beat's chord or a bar's time signature. */
export default function ChordPickerSheet({
  panel,
  closing,
  currentChord,
  currentTimeSig,
  musicKey,
  defaultChordTab,
  onClose,
  onPickDegree,
  onPickAccidental,
  onPickQuality,
  onPickBaseDegree,
  onPickBaseAccidental,
  onPickChord,
  onPickTimeSig,
}: Props) {
  const [chordDraft, setChordDraft] = useState(() =>
    panel.type === 'chord' && currentChord ? renderChord(currentChord, musicKey) : '',
  )
  const [chordDraftFocused, setChordDraftFocused] = useState(false)
  const chordDraftRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!chordDraftFocused && panel.type === 'chord' && currentChord) {
      setChordDraft(renderChord(currentChord, musicKey))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentChord, musicKey, chordDraftFocused])

  const chordDraftParsed = panel.type === 'chord' ? parseChordInput(chordDraft, musicKey) : null
  const chordDraftInvalid = panel.type === 'chord' && chordDraft.trim() !== '' && chordDraftParsed === null

  const currentChordLabel = currentChord ? renderChord(currentChord, musicKey) : ''

  const [chordTab, setChordTab] = useState<ChordTab>(defaultChordTab)

  /** The Type Chord field only exists in the Advanced pane and commits on blur,
   *  but unmounting a focused input fires no blur — and WebKit (the desktop
   *  macOS webview) doesn't move focus when a button is clicked, so the field
   *  would still hold focus and a half-typed chord would be silently dropped.
   *  Commit here only when the field is *still* focused: in Chromium the click
   *  blurs it first and the blur handler has already committed, so committing
   *  again would push a second, identical undo step through a stale prop. */
  function switchChordTab(next: ChordTab) {
    if (next === chordTab) return
    if (chordDraftRef.current === document.activeElement) commitChordDraft()
    setChordTab(next)
  }

  /** Applying on the Common tab is one tap: set the chord, then close. Tapping
   *  the chord the beat already holds skips the write (so it can't spend an
   *  undo step on an unchanged value) but still closes. */
  function pickEssentialChord(chord: Chord) {
    if (panel.type !== 'chord' || !currentChord) return
    if (renderChord(chord, musicKey) !== currentChordLabel) onPickChord(chord)
    onClose()
  }

  // Put the cursor straight in the Type Chord field whenever the Advanced pane
  // is showing — on open when that's the user's default tab, and on every
  // switch to it — so typing can start without a tap. The field only exists in
  // the Advanced pane, so this has to run after the tab renders, not on mount:
  // `select()` both focuses and selects, and the onFocus handler re-selects.
  useEffect(() => {
    if (panel.type === 'chord' && chordTab === 'advanced') chordDraftRef.current?.select()
  }, [chordTab, panel.type])

  /** Returns whether the draft is (now) a valid representation of the chord —
   *  true if committed or already unchanged, false if reverted for being
   *  invalid. Callers use this to decide whether Enter should close the sheet. */
  function commitChordDraft(): boolean {
    if (panel.type !== 'chord' || !currentChord) return false
    // No-op when the draft still matches the current chord's own rendering (e.g.
    // the field was merely focused and blurred without editing) — some enharmonic
    // spellings are ambiguous to re-resolve (see parseChordInput), so re-parsing
    // unchanged text could otherwise silently swap an equivalent-looking chord.
    if (chordDraft === renderChord(currentChord, musicKey)) return true
    const parsed = parseChordInput(chordDraft, musicKey)
    if (!parsed) {
      setChordDraft(renderChord(currentChord, musicKey))
      return false
    }
    onPickChord(parsed)
    setChordDraft(renderChord(parsed, musicKey))
    return true
  }

  const [baseOpen, setBaseOpen] = useState(
    () => panel.type === 'chord' && !!currentChord?.baseDegree && currentChord.baseDegree !== '-',
  )

  function toggleBase() {
    if (baseOpen) onPickBaseDegree('-')
    setBaseOpen(!baseOpen)
  }

  const currentQuality = panel.type === 'chord' ? currentChord?.quality : undefined
  const [customOpen, setCustomOpen] = useState(
    () => !!currentQuality && !isPresetQuality(currentQuality),
  )
  const [customDraft, setCustomDraft] = useState(
    () => (currentQuality && !isPresetQuality(currentQuality) ? currentQuality : ''),
  )

  function pickPresetQuality(q: string) {
    onPickQuality(q)
    setCustomOpen(false)
    setCustomDraft('')
  }

  function toggleCustomQuality() {
    if (customOpen && currentQuality && !isPresetQuality(currentQuality)) {
      onPickQuality(undefined)
    }
    setCustomOpen(!customOpen)
  }

  function commitCustomQuality() {
    const trimmed = customDraft.trim()
    if (trimmed) onPickQuality(trimmed)
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-scrim" onClick={onClose} />
      <div
        className={cn(
          'fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg z-50 bg-popover border-t border-border rounded-t-2xl shadow-[inset_0_1px_0_0_var(--panel-bevel),0_-8px_24px_-4px_var(--panel-shadow)]',
          // duration must match PANEL_CLOSE_ANIMATION_MS
          closing
            ? 'animate-out slide-out-to-bottom duration-[180ms]'
            : 'animate-in slide-in-from-bottom duration-[180ms]',
        )}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-9 h-1 rounded-full bg-border" />
        </div>

        <div className="px-5 pt-2 pb-8 space-y-4">
          {/* Title row */}
          <div className="flex items-center justify-between">
            <span className="rack-label text-xs text-muted-foreground">
              {panel.type === 'timesig'
                ? `Bar ${panel.barIndex + 1} · Time Signature`
                : `Bar ${panel.barIndex + 1} · Beat ${panel.beatIndex + 1}`}
            </span>
          </div>

          {/* Time signature picker */}
          {panel.type === 'timesig' && currentTimeSig && (
            <div>
              <p className="rack-label text-[0.6875rem] text-muted-foreground mb-2">
                Time Signature
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TIME_SIGNATURES.map(([n, d]) => (
                  <button
                    key={`${n}/${d}`}
                    onClick={() => onPickTimeSig([n, d])}
                    className={cn(
                      'rack-key px-3 py-1.5 text-sm font-chart',
                      currentTimeSig[0] === n && currentTimeSig[1] === d
                        ? 'bg-primary text-primary-foreground border-primary hover:bg-primary'
                        : '',
                    )}
                  >
                    {n}/{d}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Common / Advanced switch. Common is the default: a compact grid
              of the chords modern songs actually use, one tap to apply. The
              full step-by-step picker is one tap away under Advanced. */}
          {panel.type === 'chord' && currentChord && (
            <div className="rack-segment text-sm">
              <button
                onClick={() => switchChordTab('common')}
                aria-pressed={chordTab === 'common'}
                className="py-1.5"
              >
                Common
              </button>
              <button
                onClick={() => switchChordTab('advanced')}
                aria-pressed={chordTab === 'advanced'}
                className="py-1.5"
              >
                Advanced
              </button>
            </div>
          )}

          {/* Common tab: one-tap chords for the shapes modern songs lean on */}
          {panel.type === 'chord' && currentChord && chordTab === 'common' && (
            <div className="space-y-3">
              {ESSENTIAL_CHORDS.map(group => (
                <div key={group.label}>
                  <p className="rack-label text-[0.6875rem] text-muted-foreground mb-2">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {group.chords.map(chord => {
                      const label = renderChord(chord, musicKey)
                      return (
                        <button
                          key={label}
                          onClick={() => pickEssentialChord(chord)}
                          className={cn(
                            'rack-key px-2 py-2.5 text-base font-chart',
                            label === currentChordLabel
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-background hover:bg-muted border-border',
                          )}
                        >
                          {label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Rests, custom qualities and slash chords live in Advanced.
              </p>
            </div>
          )}

          {/* Advanced tab: the full step-by-step picker */}
          {panel.type === 'chord' && currentChord && chordTab === 'advanced' && (
            <>
              {/* Quick entry: type a whole chord */}
              <div>
                <p className="rack-label text-[0.6875rem] text-muted-foreground mb-2">
                  Type Chord
                </p>
                <input
                  ref={chordDraftRef}
                  type="text"
                  value={chordDraft}
                  onChange={e => setChordDraft(e.target.value)}
                  onFocus={e => {
                    setChordDraftFocused(true)
                    // Select-all so typing replaces the whole chord, the way
                    // the section-rename inputs behave. A mount-time select()
                    // can't do it any more: this field now lives in the
                    // Advanced pane and only mounts on a tab switch.
                    e.target.select()
                  }}
                  onBlur={() => {
                    setChordDraftFocused(false)
                    commitChordDraft()
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      // A valid chord fully specifies the beat — no need to
                      // also visit the buttons below, so close the sheet.
                      if (commitChordDraft()) onClose()
                      else e.currentTarget.blur()
                    }
                  }}
                  placeholder={musicKey === 'Number' ? 'e.g. 1m7/5' : 'e.g. Am7/C'}
                  className={cn(
                    'rack-inset w-full px-3 py-1.5 text-sm font-chart focus:outline-none focus:ring-2',
                    chordDraftInvalid
                      ? 'border-destructive focus:ring-destructive'
                      : 'border-border focus:ring-primary',
                  )}
                />
                {chordDraftInvalid && (
                  <p className="text-xs text-destructive mt-1">Not a valid chord</p>
                )}
              </div>

              {/* Degree */}
              <div>
                <p className="rack-label text-[0.6875rem] text-muted-foreground mb-2">
                  Degree
                </p>
                <div className="flex gap-1.5 flex-wrap">
                  {DEGREES.map(d => (
                    <button
                      key={d}
                      onClick={() => onPickDegree(d)}
                      className={cn(
                        'rack-key flex flex-col items-center min-w-[3rem] px-2 py-2 text-sm font-chart',
                        currentChord.note === d
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background hover:bg-muted border-border',
                      )}
                    >
                      {d !== '-' && musicKey !== 'Number' ? (
                        <>
                          <span className="text-sm font-sans font-medium leading-none">
                            {degreeToNoteName(d, musicKey)}
                          </span>
                          <span className="text-[10px] font-chart leading-none mt-0.5 opacity-60">
                            {d}
                          </span>
                        </>
                      ) : (
                        <span>{d}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Accidental */}
              {currentChord.note !== '-' && (
                <div>
                  <p className="rack-label text-[0.6875rem] text-muted-foreground mb-2">
                    Accidental
                  </p>
                  <div className="flex gap-1.5">
                    {([undefined, 'b', '#'] as const).map(acc => (
                      <button
                        key={acc ?? 'nat'}
                        onClick={() => onPickAccidental(acc)}
                        className={cn(
                          'rack-key px-3 py-1.5 text-sm font-chart',
                          currentChord.accidental === acc
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background hover:bg-muted border-border',
                        )}
                      >
                        {acc === undefined ? '♮' : acc === 'b' ? '♭' : '♯'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quality */}
              {currentChord.note !== '-' && (
                <div>
                  <p className="rack-label text-[0.6875rem] text-muted-foreground mb-2">
                    Quality
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUALITIES.map(q => (
                      <button
                        key={q}
                        onClick={() => pickPresetQuality(q)}
                        className={cn(
                          'px-2 py-1.5 rounded border text-sm transition-colors',
                          currentChord.quality === q
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background hover:bg-muted border-border',
                        )}
                      >
                        {QUALITY_LABEL[q]}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between mt-3 mb-2">
                    <p className="rack-label text-[0.6875rem] text-muted-foreground">
                      Custom Quality
                    </p>
                    <button
                      role="switch"
                      aria-checked={customOpen}
                      onClick={toggleCustomQuality}
                      className={cn(
                        'relative w-9 h-5 rounded-full transition-colors shrink-0',
                        customOpen ? 'bg-primary' : 'bg-muted',
                      )}
                    >
                      <span
                        className={cn(
                          'absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-background shadow transition-transform',
                          customOpen && 'translate-x-4',
                        )}
                      />
                    </button>
                  </div>

                  {customOpen && (
                    <input
                      type="text"
                      value={customDraft}
                      onChange={e => setCustomDraft(e.target.value)}
                      onBlur={commitCustomQuality}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          commitCustomQuality()
                          e.currentTarget.blur()
                        }
                      }}
                      placeholder="e.g. add9#11"
                      maxLength={MAX_QUALITY_LENGTH}
                      className="rack-inset w-full px-3 py-1.5 text-sm font-chart focus:outline-none focus:ring-2 focus:ring-ring/50"
                    />
                  )}
                </div>
              )}

              {/* Base (slash chord bass note) */}
              {currentChord.note !== '-' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="rack-label text-[0.6875rem] text-muted-foreground">
                      Base
                    </p>
                    <button
                      role="switch"
                      aria-checked={baseOpen}
                      onClick={toggleBase}
                      className={cn(
                        'relative w-9 h-5 rounded-full transition-colors shrink-0',
                        baseOpen ? 'bg-primary' : 'bg-muted',
                      )}
                    >
                      <span
                        className={cn(
                          'absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-background shadow transition-transform',
                          baseOpen && 'translate-x-4',
                        )}
                      />
                    </button>
                  </div>

                  {baseOpen && (
                    <div className="space-y-4">
                      <div className="flex gap-1.5 flex-wrap">
                        {DEGREES.map(d => (
                          <button
                            key={d}
                            onClick={() => onPickBaseDegree(d)}
                            className={cn(
                              'rack-key flex flex-col items-center min-w-[3rem] px-2 py-2 text-sm font-chart',
                              (currentChord.baseDegree ?? '-') === d
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'bg-background hover:bg-muted border-border',
                            )}
                          >
                            {d !== '-' && musicKey !== 'Number' ? (
                              <>
                                <span className="text-sm font-sans font-medium leading-none">
                                  {degreeToNoteName(d, musicKey)}
                                </span>
                                <span className="text-[10px] font-chart leading-none mt-0.5 opacity-60">
                                  {d}
                                </span>
                              </>
                            ) : (
                              <span>{d}</span>
                            )}
                          </button>
                        ))}
                      </div>

                      {currentChord.baseDegree && currentChord.baseDegree !== '-' && (
                        <div className="flex gap-1.5">
                          {([undefined, 'b', '#'] as const).map(acc => (
                            <button
                              key={acc ?? 'nat'}
                              onClick={() => onPickBaseAccidental(acc)}
                              className={cn(
                                'rack-key px-3 py-1.5 text-sm font-chart',
                                currentChord.baseAccidental === acc
                                  ? 'bg-primary text-primary-foreground border-primary'
                                  : 'bg-background hover:bg-muted border-border',
                              )}
                            >
                              {acc === undefined ? '♮' : acc === 'b' ? '♭' : '♯'}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Done — placed at the bottom of the sheet, within easy thumb reach */}
          <button
            onClick={onClose}
            className="rack-key w-full py-3 bg-primary text-primary-foreground hover:bg-primary/90 text-base font-medium"
          >
            Done
          </button>
        </div>
      </div>
    </>
  )
}
