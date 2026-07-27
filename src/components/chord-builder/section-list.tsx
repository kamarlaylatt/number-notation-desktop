import { useState } from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Section } from "@/lib/music";
import { DRAG_ACTIVATION_DISTANCE } from "@/lib/constants";
import type { SectionActions } from "@/hooks/use-song-actions";
import SectionCard from "@/components/chord-builder/section-card";

interface Props {
  sections: Section[];
  musicKey: string;
  onAddSection: () => void;
  onDuplicateSection: (id: number) => void;
  onReorderSections: (fromId: number, toId: number) => void;
  actions: SectionActions;
}

/** Sortable list of section cards with collapse state and add/duplicate. */
export default function SectionList({
  sections,
  musicKey,
  onAddSection,
  onDuplicateSection,
  onReorderSections,
  actions,
}: Props) {
  const [collapsedSections, setCollapsedSections] = useState<Set<number>>(new Set());
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_ACTIVATION_DISTANCE } })
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onReorderSections(Number(active.id), Number(over.id));
  }

  function toggleCollapsed(id: number) {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (sections.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
        <p className="text-muted-foreground">No sections yet.</p>
        <button
          onClick={onAddSection}
          className="text-sm px-4 py-2 rounded-md border border-border hover:bg-muted transition-colors"
        >
          + Add first section
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1.5">
        <button
          onClick={() => setCollapsedSections(new Set())}
          className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted transition-colors text-muted-foreground"
        >
          Expand all
        </button>
        <button
          onClick={() => setCollapsedSections(new Set(sections.map((s) => s.id)))}
          className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted transition-colors text-muted-foreground"
        >
          Collapse all
        </button>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext
          items={sections.map((s) => String(s.id))}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-3">
            {sections.map((section) => (
              <SectionCard
                key={section.id}
                section={section}
                musicKey={musicKey}
                collapsed={collapsedSections.has(section.id)}
                onToggleCollapsed={() => toggleCollapsed(section.id)}
                actions={actions}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <div className="flex items-center gap-2">
        <button
          onClick={onAddSection}
          className="flex-1 text-sm px-4 py-2 rounded-md border border-dashed border-border hover:bg-muted transition-colors text-muted-foreground"
        >
          + Add section
        </button>
        <select
          value=""
          onChange={(e) => {
            const value = e.target.value;
            if (value) onDuplicateSection(Number(value));
            e.target.value = "";
          }}
          className="text-sm px-2 py-2 rounded-md border border-dashed border-border hover:bg-muted transition-colors text-muted-foreground bg-transparent max-w-[9rem]"
        >
          <option value="" disabled>
            Duplicate section
          </option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
