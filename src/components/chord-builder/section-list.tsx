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
import type { ChordTab } from "@/hooks/use-chord-tab-default";
import SectionCard from "@/components/chord-builder/section-card";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

interface Props {
  sections: Section[];
  musicKey: string;
  /** Section ids present in the arrangement — drives each card's status LED. */
  arrangedSectionIds: Set<number>;
  onAddSection: () => void;
  onDuplicateSection: (id: number) => void;
  onReorderSections: (fromId: number, toId: number) => void;
  /** Which tab each section's chord picker sheet opens on (a global
   *  preference, not per-section state) — forwarded to every `SectionCard`. */
  defaultChordTab: ChordTab;
  actions: SectionActions;
}

/** Sortable list of section cards with collapse state and add/duplicate. */
export default function SectionList({
  sections,
  musicKey,
  arrangedSectionIds,
  onAddSection,
  onDuplicateSection,
  onReorderSections,
  defaultChordTab,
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
          className="rack-key text-sm px-4 py-2"
        >
          + Add first section
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-end gap-2.5">
        <button
          onClick={() => setCollapsedSections(new Set())}
          className="rack-key text-xs px-2 py-1 text-muted-foreground"
        >
          Expand all
        </button>
        <button
          onClick={() => setCollapsedSections(new Set(sections.map((s) => s.id)))}
          className="rack-key text-xs px-2 py-1 text-muted-foreground"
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
                inArrangement={arrangedSectionIds.has(section.id)}
                defaultChordTab={defaultChordTab}
                actions={actions}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <div className="flex items-center gap-2">
        <button
          onClick={onAddSection}
          className="flex-1 text-sm px-4 py-2 rounded-md border border-dashed border-border hover:border-primary/60 hover:text-foreground transition-colors text-muted-foreground"
        >
          + Add section
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger className="text-sm px-2 py-2 rounded-md border border-dashed border-border hover:border-primary/60 hover:text-foreground transition-colors text-muted-foreground bg-transparent max-w-[9rem] truncate">
            Duplicate section
          </DropdownMenuTrigger>
          <DropdownMenuPortal align="end">
            {sections.map((s) => (
              <DropdownMenuItem key={s.id} onClick={() => onDuplicateSection(s.id)}>
                {s.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuPortal>
        </DropdownMenu>
      </div>
    </div>
  );
}
