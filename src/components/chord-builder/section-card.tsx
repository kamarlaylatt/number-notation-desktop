import { useState } from 'react'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  Section, Bar, Degree, Accidental, Chord,
  renderChord,
} from '@/lib/music'
import { DRAG_ACTIVATION_DISTANCE, PANEL_CLOSE_ANIMATION_MS } from '@/lib/constants'
import type { SectionActions } from '@/hooks/use-song-actions'
import ChordPickerSheet, { type Panel } from '@/components/chord-builder/chord-picker-sheet'
import type { ChordTab } from '@/hooks/use-chord-tab-default'
import { cn } from '@/lib/utils'

interface Props {
  section: Section
  musicKey: string
  collapsed: boolean
  onToggleCollapsed: () => void
  /** Whether this section appears in the arrangement. Drives the status LED in
   *  the header — a section you wrote but never placed is easy to miss
   *  otherwise. Derived in `src/pages/editor-page.tsx`, not read from the store here. */
  inArrangement: boolean
  /** Which tab the picker sheet opens on, from the user's setting. Passed
   *  straight through to `ChordPickerSheet`; this card never reads it. */
  defaultChordTab: ChordTab
  actions: SectionActions
}

export default function SectionCard({
  section,
  musicKey,
  collapsed,
  onToggleCollapsed,
  inArrangement,
  defaultChordTab,
  actions,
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

  const barSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_ACTIVATION_DISTANCE } })
  )

  function handleBarDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    actions.reorderBar(section.id, Number(active.id), Number(over.id))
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
    }, PANEL_CLOSE_ANIMATION_MS)
  }

  function startEditing() {
    // Re-seed from the live section name so an external change (e.g. a file
    // opened since mount) isn't overwritten with a stale value.
    setNameVal(section.name)
    setEditing(true)
  }

  function commitRename() {
    setEditing(false)
    const trimmed = nameVal.trim()
    if (trimmed) actions.rename(section.id, trimmed)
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

  const currentChord =
    panel?.type === 'chord'
      ? section.bars[panel.barIndex]?.notes[panel.beatIndex]?.chord ?? null
      : null

  const currentTimeSig =
    panel?.type === 'timesig'
      ? section.bars[panel.barIndex]?.timeSignature ?? null
      : null

  /** Whether the bar/beat the open panel points at still exists. An undo (or a
   *  file opened while the sheet is up) can delete it, and the sheet is keyed
   *  per beat so it does *not* remount — it would re-render against a missing
   *  target, showing a stale chord it can no longer commit. */
  const panelTargetExists =
    panel?.type === 'chord' ? currentChord !== null : currentTimeSig !== null

  function pickDegree(degree: Degree) {
    if (panel?.type !== 'chord' || !currentChord) return
    const { barIndex, beatIndex } = panel
    if (degree === '-') {
      actions.updateBeat(section.id, barIndex, beatIndex, { note: '-' })
      closePanel()
    } else {
      actions.updateBeat(section.id, barIndex, beatIndex, {
        note: degree,
        accidental: currentChord.note !== '-' ? currentChord.accidental : undefined,
        quality: currentChord.note !== '-' ? currentChord.quality ?? 'maj' : 'maj',
        baseDegree: currentChord.note !== '-' ? currentChord.baseDegree : undefined,
        baseAccidental: currentChord.note !== '-' ? currentChord.baseAccidental : undefined,
      })
    }
  }

  function pickAccidental(acc: Accidental | undefined) {
    if (panel?.type !== 'chord' || !currentChord) return
    const { barIndex, beatIndex } = panel
    if (currentChord.note !== '-') {
      actions.updateBeat(section.id, barIndex, beatIndex, {
        note: currentChord.note,
        accidental: acc,
        quality: currentChord.quality,
        baseDegree: currentChord.baseDegree,
        baseAccidental: currentChord.baseAccidental,
      })
    }
  }

  function pickQuality(quality: string | undefined) {
    if (panel?.type !== 'chord' || !currentChord) return
    const { barIndex, beatIndex } = panel
    if (currentChord.note !== '-') {
      actions.updateBeat(section.id, barIndex, beatIndex, {
        note: currentChord.note,
        accidental: currentChord.accidental,
        quality,
        baseDegree: currentChord.baseDegree,
        baseAccidental: currentChord.baseAccidental,
      })
    }
  }

  function pickBaseDegree(degree: Degree) {
    if (panel?.type !== 'chord' || !currentChord || currentChord.note === '-') return
    const { barIndex, beatIndex } = panel
    actions.updateBeat(section.id, barIndex, beatIndex, {
      ...currentChord,
      baseDegree: degree === '-' ? undefined : degree,
      baseAccidental: degree === '-' ? undefined : currentChord.baseAccidental,
    })
  }

  function pickBaseAccidental(acc: Accidental | undefined) {
    if (panel?.type !== 'chord' || !currentChord || currentChord.note === '-') return
    const { barIndex, beatIndex } = panel
    if (currentChord.baseDegree && currentChord.baseDegree !== '-') {
      actions.updateBeat(section.id, barIndex, beatIndex, {
        ...currentChord,
        baseAccidental: acc,
      })
    }
  }

  function pickChord(chord: Chord) {
    if (panel?.type !== 'chord' || !currentChord) return
    const { barIndex, beatIndex } = panel
    actions.updateBeat(section.id, barIndex, beatIndex, chord)
  }

  function pickTimeSig(ts: [number, number]) {
    if (panel?.type !== 'timesig') return
    actions.updateTimeSig(section.id, panel.barIndex, ts)
    closePanel()
  }

  return (
    <div ref={setNodeRef} style={dragStyle} className="rack-panel overflow-visible">
      {/* Header — the rack unit's label strip. */}
      <div className={cn("flex items-center gap-2 px-4 py-2 bg-muted/40", !collapsed && "border-b")}>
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
            onFocus={e => e.target.select()}
            onBlur={commitRename}
            onKeyDown={e => {
              if (e.key === 'Enter') commitRename()
              if (e.key === 'Escape') { setEditing(false); setNameVal(section.name) }
            }}
            className="rack-label text-base bg-transparent border-b border-primary outline-none w-40"
          />
        ) : (
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={cn('led', inArrangement && 'led-on')}
              role="img"
              aria-label={inArrangement ? 'In the arrangement' : 'Not in the arrangement'}
              title={
                inArrangement
                  ? 'In the arrangement'
                  : 'Not in the arrangement — add it above to play this section'
              }
            />
            <span className="rack-label text-base truncate">{section.name}</span>
            <button
              onClick={startEditing}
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
            onClick={() => actions.addBar(section.id)}
            className="text-sm px-2 py-1 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
          >
            + Bar
          </button>
          <button
            onClick={() => actions.remove(section.id)}
            className="p-1.5 rounded hover:bg-destructive/10 transition-colors text-destructive"
            title="Remove section"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6" /><path d="M14 11v6" />
              <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bars */}
      {!collapsed && <div className="px-4 py-3 space-y-2">
        <DndContext sensors={barSensors} collisionDetection={closestCenter} onDragEnd={handleBarDragEnd}>
          <SortableContext
            items={section.bars.map((_, barIndex) => String(barIndex))}
            strategy={verticalListSortingStrategy}
          >
            {section.bars.map((bar, barIndex) => (
              <BarRow
                key={barIndex}
                bar={bar}
                barIndex={barIndex}
                musicKey={musicKey}
                canRemove={section.bars.length > 1}
                panel={panel}
                onToggleTimeSig={toggleTimeSig}
                onToggleBeat={toggleBeat}
                onDuplicate={() => actions.duplicateBar(section.id, barIndex)}
                onRemove={() => actions.removeBar(section.id, barIndex)}
              />
            ))}
          </SortableContext>
        </DndContext>
        <button
          onClick={() => actions.addBar(section.id)}
          className="w-full text-sm px-4 py-2 rounded-md border border-dashed border-border hover:bg-muted transition-colors text-muted-foreground"
        >
          + Add bar
        </button>
      </div>}

      {/* Bottom sheet */}
      {!collapsed && panel && panelTargetExists && (
        <ChordPickerSheet
          key={`${panel.type}-${panel.barIndex}-${panel.type === 'chord' ? panel.beatIndex : ''}`}
          panel={panel}
          closing={closing}
          currentChord={currentChord}
          currentTimeSig={currentTimeSig}
          musicKey={musicKey}
          defaultChordTab={defaultChordTab}
          onClose={closePanel}
          onPickDegree={pickDegree}
          onPickAccidental={pickAccidental}
          onPickQuality={pickQuality}
          onPickBaseDegree={pickBaseDegree}
          onPickBaseAccidental={pickBaseAccidental}
          onPickChord={pickChord}
          onPickTimeSig={pickTimeSig}
        />
      )}
    </div>
  )
}

interface BarRowProps {
  bar: Bar
  barIndex: number
  musicKey: string
  canRemove: boolean
  panel: Panel | null
  onToggleTimeSig: (barIndex: number) => void
  onToggleBeat: (barIndex: number, beatIndex: number) => void
  onDuplicate: () => void
  onRemove: () => void
}

function BarRow({
  bar,
  barIndex,
  musicKey,
  canRemove,
  panel,
  onToggleTimeSig,
  onToggleBeat,
  onDuplicate,
  onRemove,
}: BarRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: String(barIndex),
  })

  const dragStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div ref={setNodeRef} style={dragStyle} className="flex items-center gap-2 overflow-x-auto pb-0.5">
      <button
        {...attributes}
        {...listeners}
        title="Drag to reorder"
        className="-m-1.5 p-1.5 text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-grab active:cursor-grabbing"
        style={{ touchAction: 'none' }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" />
          <circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" />
          <circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" />
        </svg>
      </button>

      <button
        onClick={() => onToggleTimeSig(barIndex)}
        className={cn(
          'text-sm font-chart w-10 shrink-0 text-left transition-colors',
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
              onClick={() => onToggleBeat(barIndex, beatIndex)}
              className={cn(
                // A tactile pad per beat — .rack-key carries the bevel and the
                // press travel; the utilities below win over it where they
                // overlap, since Tailwind's utilities layer sorts last.
                'rack-key min-w-[3rem] px-2 py-1.5 text-sm font-chart font-medium text-center',
                isOpen
                  ? 'border-primary bg-primary text-primary-foreground hover:bg-primary'
                  : isRest
                  ? 'bg-inset text-muted-foreground'
                  : 'text-foreground'
              )}
            >
              {label}
            </button>
          </div>
        )
      })}

      <button
        onClick={onDuplicate}
        className="text-muted-foreground hover:text-foreground transition-colors ml-1 shrink-0"
        title="Duplicate bar"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      </button>

      {canRemove && (
        <button
          onClick={onRemove}
          className="text-sm text-muted-foreground hover:text-destructive transition-colors shrink-0"
          title="Remove bar"
        >
          ✕
        </button>
      )}
    </div>
  )
}
