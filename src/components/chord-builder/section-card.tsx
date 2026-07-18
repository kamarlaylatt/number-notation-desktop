import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  Section, Chord, Degree, Quality, Accidental,
  DEGREES, QUALITIES, QUALITY_LABEL, TIME_SIGNATURES,
  renderChord, degreeToNoteName,
} from '@/lib/music'
import { cn } from '@/lib/utils'

type Panel =
  | { type: 'chord'; barIndex: number; beatIndex: number }
  | { type: 'timesig'; barIndex: number }


interface Props {
  section: Section
  musicKey: string
  collapsed: boolean
  onToggleCollapsed: () => void
  onRename: (name: string) => void
  onRemove: () => void
  onAddBar: () => void
  onRemoveBar: (index: number) => void
  onDuplicateBar: (index: number) => void
  onUpdateBeat: (barIndex: number, beatIndex: number, chord: Chord) => void
  onUpdateTimeSig: (barIndex: number, ts: [number, number]) => void
  onAddToArrangement: () => void
}

export default function SectionCard({
  section,
  musicKey,
  collapsed,
  onToggleCollapsed,
  onRename,
  onRemove,
  onAddBar,
  onRemoveBar,
  onDuplicateBar,
  onUpdateBeat,
  onUpdateTimeSig,
  onAddToArrangement,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [nameVal, setNameVal] = useState(section.name)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [closing, setClosing] = useState(false)

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: String(section.id),
  })

  const dragStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  function openPanel(p: Panel) {
    setClosing(false)
    setPanel(p)
  }

  function closePanel() {
    setClosing(true)
    setTimeout(() => {
      setPanel(null)
      setClosing(false)
    }, 180)
  }

  function commitRename() {
    setEditing(false)
    const trimmed = nameVal.trim()
    if (trimmed) onRename(trimmed)
    else setNameVal(section.name)
  }

  function toggleBeat(barIndex: number, beatIndex: number) {
    if (panel?.type === 'chord' && panel.barIndex === barIndex && panel.beatIndex === beatIndex) {
      closePanel()
      return
    }
    openPanel({ type: 'chord', barIndex, beatIndex })
  }

  function toggleTimeSig(barIndex: number) {
    if (panel?.type === 'timesig' && panel.barIndex === barIndex) {
      closePanel()
      return
    }
    openPanel({ type: 'timesig', barIndex })
  }

  function pickDegree(degree: Degree) {
    if (panel?.type !== 'chord') return
    const { barIndex, beatIndex } = panel
    const current = section.bars[barIndex].notes[beatIndex].chord
    if (degree === '-') {
      onUpdateBeat(barIndex, beatIndex, { note: '-' })
      closePanel()
    } else {
      onUpdateBeat(barIndex, beatIndex, {
        note: degree,
        accidental: current.note !== '-' ? current.accidental : undefined,
        quality: current.note !== '-' ? current.quality ?? 'maj' : 'maj',
      })
    }
  }

  function pickAccidental(acc: Accidental | undefined) {
    if (panel?.type !== 'chord') return
    const { barIndex, beatIndex } = panel
    const current = section.bars[barIndex].notes[beatIndex].chord
    if (current.note !== '-') {
      onUpdateBeat(barIndex, beatIndex, {
        note: current.note,
        accidental: acc,
        quality: current.quality,
      })
    }
  }

  function pickQuality(quality: Quality) {
    if (panel?.type !== 'chord') return
    const { barIndex, beatIndex } = panel
    const current = section.bars[barIndex].notes[beatIndex].chord
    if (current.note !== '-') {
      onUpdateBeat(barIndex, beatIndex, {
        note: current.note,
        accidental: current.accidental,
        quality,
      })
    }
    closePanel()
  }

  function pickTimeSig(ts: [number, number]) {
    if (panel?.type !== 'timesig') return
    onUpdateTimeSig(panel.barIndex, ts)
    closePanel()
  }

  const currentChord =
    panel?.type === 'chord'
      ? section.bars[panel.barIndex]?.notes[panel.beatIndex]?.chord ?? null
      : null

  const currentTimeSig =
    panel?.type === 'timesig'
      ? section.bars[panel.barIndex]?.timeSignature ?? null
      : null

  return (
    <div ref={setNodeRef} style={dragStyle} className="border rounded-lg overflow-visible bg-card">
      {/* Header */}
      <div className={cn("flex items-center gap-2 px-4 py-2 bg-muted/30", !collapsed && "border-b")}>
        <button
          {...attributes}
          {...listeners}
          title="Drag to reorder"
          className="-m-1.5 p-1.5 text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-grab active:cursor-grabbing"
          style={{ touchAction: 'none' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" />
            <circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" />
            <circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" />
          </svg>
        </button>
        <button
          onClick={onToggleCollapsed}
          className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
          title={collapsed ? 'Expand' : 'Collapse'}
        >
          <svg
            width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
            className={cn('transition-transform duration-200', collapsed ? '-rotate-90' : '')}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
        {editing ? (
          <input
            autoFocus
            value={nameVal}
            onChange={e => setNameVal(e.target.value)}
            onBlur={commitRename}
            onKeyDown={e => {
              if (e.key === 'Enter') commitRename()
              if (e.key === 'Escape') { setEditing(false); setNameVal(section.name) }
            }}
            className="text-base font-semibold bg-transparent border-b border-foreground outline-none w-40"
          />
        ) : (
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-base font-semibold truncate">{section.name}</span>
            <button
              onClick={() => setEditing(true)}
              className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
              title="Rename"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
          </div>
        )}

        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={onAddToArrangement}
            className="text-sm px-2 py-1 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
          >
            + Arrange
          </button>
          <button
            onClick={onAddBar}
            className="text-sm px-2 py-1 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
          >
            + Bar
          </button>
          <button
            onClick={onRemove}
            className="text-sm px-2 py-1 rounded hover:bg-destructive/10 transition-colors text-muted-foreground hover:text-destructive"
          >
            Remove
          </button>
        </div>
      </div>

      {/* Bars */}
      {!collapsed && <div className="px-4 py-3 space-y-2">
        {section.bars.map((bar, barIndex) => (
          <div key={barIndex} className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              onClick={() => toggleTimeSig(barIndex)}
              className={cn(
                'text-sm font-mono w-10 shrink-0 text-left transition-colors',
                panel?.type === 'timesig' && panel.barIndex === barIndex
                  ? 'text-primary font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {bar.timeSignature[0]}/{bar.timeSignature[1]}
            </button>

            {bar.notes.map((noteWrap, beatIndex) => {
              const isOpen =
                panel?.type === 'chord' &&
                panel.barIndex === barIndex &&
                panel.beatIndex === beatIndex
              const chord = noteWrap.chord
              const label = renderChord(chord, musicKey)
              const isRest = chord.note === '-'

              return (
                <div key={beatIndex} className="relative">
                  <button
                    onClick={() => toggleBeat(barIndex, beatIndex)}
                    className={cn(
                      'min-w-[3rem] px-2 py-1.5 rounded border text-sm font-mono font-medium text-center transition-colors',
                      isOpen
                        ? 'border-primary bg-primary text-primary-foreground'
                        : isRest
                        ? 'border-border bg-background text-muted-foreground hover:border-muted-foreground'
                        : 'border-border bg-card text-foreground hover:border-primary/60'
                    )}
                  >
                    {label}
                  </button>
                </div>
              )
            })}

            <button
              onClick={() => onDuplicateBar(barIndex)}
              className="text-muted-foreground hover:text-foreground transition-colors ml-1 shrink-0"
              title="Duplicate bar"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>

            {section.bars.length > 1 && (
              <button
                onClick={() => onRemoveBar(barIndex)}
                className="text-sm text-muted-foreground hover:text-destructive transition-colors shrink-0"
                title="Remove bar"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>}

      {/* Bottom sheet */}
      {!collapsed && panel && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/20"
            onClick={closePanel}
          />
          <div className={cn(
            'fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg z-50 bg-popover border-t rounded-t-2xl shadow-xl',
            closing
              ? 'animate-out slide-out-to-bottom duration-[180ms]'
              : 'animate-in slide-in-from-bottom duration-[180ms]',
          )}>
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
                <button
                  onClick={closePanel}
                  className="text-base font-medium text-primary px-1"
                >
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
                        onClick={() => pickTimeSig([n, d])}
                        className={cn(
                          'px-3 py-1.5 rounded border text-sm font-mono transition-colors',
                          currentTimeSig[0] === n && currentTimeSig[1] === d
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background hover:bg-muted border-border'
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
                          onClick={() => pickDegree(d)}
                          className={cn(
                            'flex flex-col items-center min-w-[3rem] px-2 py-2 rounded border text-sm font-mono transition-colors',
                            currentChord.note === d
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-background hover:bg-muted border-border'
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
                            onClick={() => pickAccidental(acc)}
                            className={cn(
                              'px-3 py-1.5 rounded border text-sm font-mono transition-colors',
                              currentChord.accidental === acc
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'bg-background hover:bg-muted border-border'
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
                            onClick={() => pickQuality(q)}
                            className={cn(
                              'px-2 py-1.5 rounded border text-sm transition-colors',
                              currentChord.quality === q
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'bg-background hover:bg-muted border-border'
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
      )}
    </div>
  )
}
