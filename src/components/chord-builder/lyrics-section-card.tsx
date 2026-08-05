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
import type { Section } from '@/lib/music'
import { DRAG_ACTIVATION_DISTANCE } from '@/lib/constants'
import type { SectionActions } from '@/hooks/use-song-actions'
import LyricLineRow from '@/components/chord-builder/lyric-line-row'
import { cn } from '@/lib/utils'

interface Props {
  section: Section
  musicKey: string
  collapsed: boolean
  onToggleCollapsed: () => void
  /** Mirrors SectionCard's prop of the same name — see there for why. */
  inArrangement: boolean
  actions: SectionActions
}

export default function LyricsSectionCard({ section, musicKey, collapsed, onToggleCollapsed, inArrangement, actions }: Props) {
  const [editing, setEditing] = useState(false)
  const [nameVal, setNameVal] = useState(section.name)

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: String(section.id),
  })

  const dragStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_ACTIVATION_DISTANCE } })
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const fromIndex = section.lyrics.findIndex((l) => String(l.id) === active.id)
    const toIndex = section.lyrics.findIndex((l) => String(l.id) === over.id)
    if (fromIndex === -1 || toIndex === -1) return
    actions.reorderLyricLine(section.id, fromIndex, toIndex)
  }

  function startEditing() {
    setNameVal(section.name)
    setEditing(true)
  }

  function commitRename() {
    setEditing(false)
    const trimmed = nameVal.trim()
    if (trimmed) actions.rename(section.id, trimmed)
    else setNameVal(section.name)
  }

  return (
    <div ref={setNodeRef} style={dragStyle} className="rack-panel overflow-visible">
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
            onChange={(e) => setNameVal(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename()
              if (e.key === 'Escape') {
                setEditing(false)
                setNameVal(section.name)
              }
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

        <button
          onClick={() => actions.remove(section.id)}
          className="ml-auto p-1.5 rounded hover:bg-destructive/10 transition-colors text-destructive shrink-0"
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

      {!collapsed && <div className="px-4 py-3 space-y-1">
        {section.lyrics.length === 0 && (
          <p className="text-sm text-muted-foreground py-2">
            No lines yet — type the words below, link bars whenever you're ready.
          </p>
        )}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext
            items={section.lyrics.map((l) => String(l.id))}
            strategy={verticalListSortingStrategy}
          >
            {section.lyrics.map((line) => (
              <LyricLineRow
                key={line.id}
                line={line}
                bars={section.bars}
                musicKey={musicKey}
                onUpdateText={(text) => actions.updateLyricText(section.id, line.id, text)}
                onRemove={() => actions.removeLyricLine(section.id, line.id)}
                onLink={(link) => actions.linkLyricLine(section.id, line.id, link)}
                onUnlink={() => actions.unlinkLyricLine(section.id, line.id)}
                onSetChordWord={(chordIndex, wordIndex) =>
                  actions.setLyricChordWord(section.id, line.id, chordIndex, wordIndex)
                }
                onClearChordWord={(chordIndex) =>
                  actions.clearLyricChordWord(section.id, line.id, chordIndex)
                }
              />
            ))}
          </SortableContext>
        </DndContext>
        <button
          onClick={() => actions.addLyricLine(section.id)}
          className="w-full text-sm px-4 py-2 rounded-md border border-dashed border-border hover:bg-muted transition-colors text-muted-foreground"
        >
          + Add line
        </button>
      </div>}
    </div>
  )
}
