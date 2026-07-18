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

interface Props {
  arrangement: number[]
  sectionById: Record<number, Section>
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
      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-sm font-medium bg-secondary text-secondary-foreground hover:bg-destructive hover:text-destructive-foreground transition-colors cursor-grab active:cursor-grabbing"
    >
      {section?.name ?? `#${sectionId}`}
      <span className="opacity-50 text-xs">×</span>
    </button>
  )
}

export default function ArrangementStrip({ arrangement, sectionById, onRemove, onReorder }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    onReorder(Number(active.id), Number(over.id))
  }

  return (
    <div className="border rounded-lg overflow-visible">
      <div className="flex flex-col gap-1.5 px-4 py-3">
        <span className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
          Play order
        </span>
        <div className="flex items-center gap-2 flex-wrap min-h-[24px]">
          {arrangement.length === 0 ? (
            <span className="text-sm text-muted-foreground italic">
              Click &quot;+ Arrange&quot; on a section to add it here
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
