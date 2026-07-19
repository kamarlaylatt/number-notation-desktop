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
  actions: SectionActions
}

export default function LyricsSectionCard({ section, actions }: Props) {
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

  return (
    <div className="border rounded-lg overflow-visible bg-card">
      <div className="flex items-center gap-2 px-4 py-2 bg-muted/30 border-b">
        <span className="text-base font-semibold truncate">{section.name}</span>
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
                onUpdateText={(text) => actions.updateLyricText(section.id, line.id, text)}
                onRemove={() => actions.removeLyricLine(section.id, line.id)}
                onLink={(link) => actions.linkLyricLine(section.id, line.id, link)}
                onUnlink={() => actions.unlinkLyricLine(section.id, line.id)}
                onUpdateAnchor={(wordIndex) => actions.updateLyricAnchor(section.id, line.id, wordIndex)}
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
