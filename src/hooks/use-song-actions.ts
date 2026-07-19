import { useMemo } from "react";
import { toast } from "sonner";
import {
  type Chord,
  type MusicStructure,
  type Section,
  KEYS,
  cloneSection,
  emptyBar,
  emptySection,
} from "@/lib/music";
import { useEditorStore } from "@/store/editor-store";

/** Per-section actions passed to SectionCard as one object (id-first). */
export interface SectionActions {
  rename: (id: number, name: string) => void;
  remove: (id: number) => void;
  addBar: (id: number) => void;
  removeBar: (id: number, barIndex: number) => void;
  duplicateBar: (id: number, barIndex: number) => void;
  reorderBar: (id: number, fromIndex: number, toIndex: number) => void;
  updateBeat: (id: number, barIndex: number, beatIndex: number, chord: Chord) => void;
  updateTimeSig: (id: number, barIndex: number, ts: [number, number]) => void;
}

/**
 * All draft-structure reads and mutations (sections, bars, beats, key,
 * arrangement). Pure store glue — no Tauri APIs.
 */
export function useSongActions() {
  const structure = useEditorStore((s) => s.structure);
  const nextSectionId = useEditorStore((s) => s.nextSectionId);
  const setStructure = useEditorStore((s) => s.setStructure);
  const setNextSectionId = useEditorStore((s) => s.setNextSectionId);

  const { key, defaultTimeSig, arrangement, sections } = structure.data;

  const sectionById = useMemo(
    () => Object.fromEntries(sections.map((s) => [s.id, s])) as Record<number, Section>,
    [sections]
  );

  function updateData(patch: Partial<MusicStructure["data"]>) {
    setStructure({ ...structure, data: { ...structure.data, ...patch } });
  }

  function setKey(k: string) {
    updateData({ key: k });
  }

  function transpose(direction: 1 | -1) {
    const realKeys = KEYS as readonly string[];
    const currentIndex = realKeys.indexOf(key);
    if (currentIndex === -1) {
      // "Number" mode — jump to C on +, B on -
      setKey(direction === 1 ? "C" : "B");
      return;
    }
    const next = (currentIndex + direction + realKeys.length) % realKeys.length;
    setKey(realKeys[next]);
  }

  function setDefaultTimeSig(ts: [number, number]) {
    updateData({ defaultTimeSig: ts });
  }

  function addSection() {
    const id = nextSectionId;
    setNextSectionId(nextSectionId + 1);
    updateData({ sections: [...sections, emptySection(id)] });
  }

  function removeSection(id: number) {
    updateData({
      sections: sections.filter((s) => s.id !== id),
      arrangement: arrangement.filter((a) => a !== id),
    });
  }

  function duplicateSection(id: number) {
    const source = sections.find((s) => s.id === id);
    if (!source) return;
    const newId = nextSectionId;
    setNextSectionId(nextSectionId + 1);
    const copy = cloneSection(source, newId);
    const index = sections.findIndex((s) => s.id === id);
    const next = [...sections];
    next.splice(index + 1, 0, copy);
    updateData({ sections: next });
  }

  function renameSection(id: number, name: string) {
    updateData({ sections: sections.map((s) => (s.id === id ? { ...s, name } : s)) });
  }

  function addBar(sectionId: number) {
    updateData({
      sections: sections.map((s) => {
        if (s.id !== sectionId) return s;
        const beats = s.bars.at(-1)?.timeSignature[0] ?? 4;
        return { ...s, bars: [...s.bars, emptyBar(beats)] };
      }),
    });
  }

  function removeBar(sectionId: number, barIndex: number) {
    updateData({
      sections: sections.map((s) =>
        s.id === sectionId ? { ...s, bars: s.bars.filter((_, i) => i !== barIndex) } : s
      ),
    });
  }

  function duplicateBar(sectionId: number, barIndex: number) {
    updateData({
      sections: sections.map((s) => {
        if (s.id !== sectionId) return s;
        const source = s.bars[barIndex];
        if (!source) return s;
        const copy = {
          timeSignature: source.timeSignature,
          notes: source.notes.map((noteWrap) => ({ chord: { ...noteWrap.chord } })),
        };
        return { ...s, bars: [...s.bars, copy] };
      }),
    });
  }

  function reorderBar(sectionId: number, fromIndex: number, toIndex: number) {
    updateData({
      sections: sections.map((s) => {
        if (s.id !== sectionId) return s;
        const bars = [...s.bars];
        const [moved] = bars.splice(fromIndex, 1);
        bars.splice(toIndex, 0, moved);
        return { ...s, bars };
      }),
    });
  }

  function updateTimeSig(sectionId: number, barIndex: number, ts: [number, number]) {
    updateData({
      sections: sections.map((s) => {
        if (s.id !== sectionId) return s;
        return {
          ...s,
          bars: s.bars.map((bar, bi) => {
            if (bi !== barIndex) return bar;
            const beats = ts[0];
            const droppedChords = bar.notes
              .slice(beats)
              .filter((n) => n.chord.note !== "-").length;
            if (droppedChords > 0) {
              toast.warning(
                `Reducing bar ${barIndex + 1} to ${beats} beats removed ${droppedChords} chord${droppedChords === 1 ? "" : "s"}`
              );
            }
            const notes = bar.notes.slice(0, beats);
            while (notes.length < beats) notes.push({ chord: { note: "-" as const } });
            return { ...bar, timeSignature: ts, notes };
          }),
        };
      }),
    });
  }

  function updateBeat(sectionId: number, barIndex: number, beatIndex: number, chord: Chord) {
    updateData({
      sections: sections.map((s) => {
        if (s.id !== sectionId) return s;
        return {
          ...s,
          bars: s.bars.map((bar, bi) => {
            if (bi !== barIndex) return bar;
            return { ...bar, notes: bar.notes.map((n, ni) => (ni === beatIndex ? { chord } : n)) };
          }),
        };
      }),
    });
  }

  function addToArrangement(sectionId: number) {
    updateData({ arrangement: [...arrangement, sectionId] });
  }

  function removeFromArrangement(index: number) {
    updateData({ arrangement: arrangement.filter((_, i) => i !== index) });
  }

  function reorderArrangement(from: number, to: number) {
    const next = [...arrangement];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    updateData({ arrangement: next });
  }

  function reorderSections(fromId: number, toId: number) {
    const fromIndex = sections.findIndex((s) => s.id === fromId);
    const toIndex = sections.findIndex((s) => s.id === toId);
    if (fromIndex === -1 || toIndex === -1) return;
    const next = [...sections];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    updateData({ sections: next });
  }

  const sectionActions: SectionActions = {
    rename: renameSection,
    remove: removeSection,
    addBar,
    removeBar,
    duplicateBar,
    reorderBar,
    updateBeat,
    updateTimeSig,
  };

  return {
    key,
    defaultTimeSig,
    arrangement,
    sections,
    sectionById,
    setKey,
    transpose,
    setDefaultTimeSig,
    addSection,
    duplicateSection,
    addToArrangement,
    removeFromArrangement,
    reorderArrangement,
    reorderSections,
    sectionActions,
  };
}
