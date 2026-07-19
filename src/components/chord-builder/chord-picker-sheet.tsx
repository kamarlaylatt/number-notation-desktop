import {
  type Accidental,
  type Chord,
  type Degree,
  type Quality,
  DEGREES,
  QUALITIES,
  QUALITY_LABEL,
  TIME_SIGNATURES,
  degreeToNoteName,
} from '@/lib/music'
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
  onClose: () => void
  onPickDegree: (degree: Degree) => void
  onPickAccidental: (accidental: Accidental | undefined) => void
  onPickQuality: (quality: Quality) => void
  onPickTimeSig: (ts: [number, number]) => void
}

/** Bottom sheet for editing a beat's chord or a bar's time signature. */
export default function ChordPickerSheet({
  panel,
  closing,
  currentChord,
  currentTimeSig,
  musicKey,
  onClose,
  onPickDegree,
  onPickAccidental,
  onPickQuality,
  onPickTimeSig,
}: Props) {
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20" onClick={onClose} />
      <div
        className={cn(
          'fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg z-50 bg-popover border-t rounded-t-2xl shadow-xl',
          // duration must match PANEL_CLOSE_ANIMATION_MS
          closing
            ? 'animate-out slide-out-to-bottom duration-[180ms]'
            : 'animate-in slide-in-from-bottom duration-[180ms]',
        )}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-9 h-1 rounded-full bg-muted-foreground/25" />
        </div>

        <div className="px-5 pt-2 pb-8 space-y-4">
          {/* Title row */}
          <div className="flex items-center justify-between">
            <span className="text-base text-muted-foreground">
              {panel.type === 'timesig'
                ? `Bar ${panel.barIndex + 1} · Time Signature`
                : `Bar ${panel.barIndex + 1} · Beat ${panel.beatIndex + 1}`}
            </span>
            <button onClick={onClose} className="text-base font-medium text-primary px-1">
              Done
            </button>
          </div>

          {/* Time signature picker */}
          {panel.type === 'timesig' && currentTimeSig && (
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">
                Time Signature
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TIME_SIGNATURES.map(([n, d]) => (
                  <button
                    key={`${n}/${d}`}
                    onClick={() => onPickTimeSig([n, d])}
                    className={cn(
                      'px-3 py-1.5 rounded border text-sm font-mono transition-colors',
                      currentTimeSig[0] === n && currentTimeSig[1] === d
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background hover:bg-muted border-border',
                    )}
                  >
                    {n}/{d}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Chord picker */}
          {panel.type === 'chord' && currentChord && (
            <>
              {/* Degree */}
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">
                  Degree
                </p>
                <div className="flex gap-1.5 flex-wrap">
                  {DEGREES.map(d => (
                    <button
                      key={d}
                      onClick={() => onPickDegree(d)}
                      className={cn(
                        'flex flex-col items-center min-w-[3rem] px-2 py-2 rounded border text-sm font-mono transition-colors',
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
                          <span className="text-[10px] font-mono leading-none mt-0.5 opacity-50">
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
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">
                    Accidental
                  </p>
                  <div className="flex gap-1.5">
                    {([undefined, 'b', '#'] as const).map(acc => (
                      <button
                        key={acc ?? 'nat'}
                        onClick={() => onPickAccidental(acc)}
                        className={cn(
                          'px-3 py-1.5 rounded border text-sm font-mono transition-colors',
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
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">
                    Quality
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUALITIES.map(q => (
                      <button
                        key={q}
                        onClick={() => onPickQuality(q)}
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
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}
