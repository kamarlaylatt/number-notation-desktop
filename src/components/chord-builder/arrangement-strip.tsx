import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  horizontalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Section } from '@/lib/music'
import { DRAG_ACTIVATION_DISTANCE } from '@/lib/constants'

interface Props {
  arrangement: number[]
  sections: Section[]
  sectionById: Record<number, Section>
  onAdd: (sectionId: number) => void
  onRemove: (index: number) => void
  onReorder: (from: number, to: number) => void
}

function ArrangementPill({
  index,
  sectionId,
  section,
  onRemove,
}: {
  index: number
  sectionId: number
  section: Section | undefined
  onRemove: (index: number) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: String(index),
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    touchAction: 'none' as const,
    opacity: isDragging ? 0.4 : 1,
  }

  return (
    <button
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onRemove(index)}
      title="Drag to reorder · Click to remove"
      className="rack-key inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium hover:bg-destructive hover:text-destructive-foreground cursor-grab active:cursor-grabbing"
    >
      {section?.name ?? `#${sectionId}`}
      {/* Opacity rather than a colour token: this glyph has to follow the
          pill's text colour as it flips to destructive on hover. */}
      <span className="text-xs opacity-60">×</span>
    </button>
  )
}

export default function ArrangementStrip({ arrangement, sections, sectionById, onAdd, onRemove, onReorder }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_ACTIVATION_DISTANCE } })
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    onReorder(Number(active.id), Number(over.id))
  }

  return (
    <div className="rack-panel overflow-visible">
      <div className="flex flex-col gap-1.5 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="rack-label text-xs text-muted-foreground">
            Arrangement
          </span>
          {sections.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                const sectionId = Number(e.target.value)
                if (sectionId) onAdd(sectionId)
                e.target.value = ''
              }}
              className="rack-inset text-sm px-2 py-1 max-w-[10rem]"
            >
              <option value="" disabled>
                + Add section
              </option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap min-h-[24px]">
          {arrangement.length === 0 ? (
            <span className="text-sm text-muted-foreground italic">
              {sections.length === 0
                ? 'Add a section below, then arrange it here'
                : 'Pick a section above to add it here'}
            </span>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext
                items={arrangement.map((_, index) => String(index))}
                strategy={horizontalListSortingStrategy}
              >
                {arrangement.map((sectionId, index) => (
                  <ArrangementPill
                    key={index}
                    index={index}
                    sectionId={sectionId}
                    section={sectionById[sectionId]}
                    onRemove={onRemove}
                  />
                ))}
              </SortableContext>
            </DndContext>
          )}
        </div>
      </div>
    </div>
  )
}
