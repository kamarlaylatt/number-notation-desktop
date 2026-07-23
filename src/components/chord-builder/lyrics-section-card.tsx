import { useState } from 'react'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Section } from '@/lib/music'
import { DRAG_ACTIVATION_DISTANCE } from '@/lib/constants'
import type { SectionActions } from '@/hooks/use-song-actions'
import LyricLineRow from '@/components/chord-builder/lyric-line-row'

interface Props {
  section: Section
  musicKey: string
  actions: SectionActions
}

export default function LyricsSectionCard({ section, musicKey, actions }: Props) {
  const [editing, setEditing] = useState(false)
  const [nameVal, setNameVal] = useState(section.name)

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
    <div className="border rounded-lg overflow-visible bg-card">
      <div className="flex items-center gap-2 px-4 py-2 bg-muted/30 border-b">
        {editing ? (
          <input
            autoFocus
            value={nameVal}
            onChange={(e) => setNameVal(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename()
              if (e.key === 'Escape') {
                setEditing(false)
                setNameVal(section.name)
              }
            }}
            className="text-base font-semibold bg-transparent border-b border-foreground outline-none w-40"
          />
        ) : (
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-base font-semibold truncate">{section.name}</span>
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

      <div className="px-4 py-3 space-y-1">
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
      </div>
    </div>
  )
}
