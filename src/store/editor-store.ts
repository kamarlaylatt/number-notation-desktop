import { create } from "zustand";
import { persist } from "zustand/middleware";
import { type MusicStructure, emptyStructure } from "@/lib/music";

interface EditorState {
  title: string;
  tempo: number;
  structure: MusicStructure;
  nextSectionId: number;
  setTitle: (title: string) => void;
  setTempo: (tempo: number) => void;
  setStructure: (structure: MusicStructure) => void;
  setNextSectionId: (id: number) => void;
  resetDraft: () => void;
}

export const useEditorStore = create<EditorState>()(
  persist(
    (set) => ({
      title: "",
      tempo: 120,
      structure: emptyStructure(),
      nextSectionId: 1,
      setTitle: (title) => set({ title }),
      setTempo: (tempo) => set({ tempo }),
      setStructure: (structure) => set({ structure }),
      setNextSectionId: (nextSectionId) => set({ nextSectionId }),
      resetDraft: () =>
        set({
          title: "",
          tempo: 120,
          structure: emptyStructure(),
          nextSectionId: 1,
        }),
    }),
    { name: "chord-editor-draft" }
  )
);
