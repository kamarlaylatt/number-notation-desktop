import { create } from "zustand";
import { persist } from "zustand/middleware";
import { type MusicStructure, emptyStructure } from "@/lib/music";
import { normalizeStructure, serializeSongFile } from "@/lib/song-file";

const BLANK_SNAPSHOT = serializeSongFile("", 120, "", emptyStructure());

interface EditorState {
  title: string;
  tempo: number;
  style: string;
  structure: MusicStructure;
  nextSectionId: number;
  currentFilePath: string | null;
  /** Serialized song content as last saved or opened; compared against the
   *  live draft to detect unsaved changes. */
  savedSnapshot: string;
  setTitle: (title: string) => void;
  setTempo: (tempo: number) => void;
  setStyle: (style: string) => void;
  setStructure: (structure: MusicStructure) => void;
  setNextSectionId: (id: number) => void;
  setCurrentFilePath: (path: string | null) => void;
  setSavedSnapshot: (snapshot: string) => void;
  resetDraft: () => void;
}

export const useEditorStore = create<EditorState>()(
  persist(
    (set) => ({
      title: "",
      tempo: 120,
      style: "",
      structure: emptyStructure(),
      nextSectionId: 1,
      currentFilePath: null,
      savedSnapshot: BLANK_SNAPSHOT,
      setTitle: (title) => set({ title }),
      setTempo: (tempo) => set({ tempo }),
      setStyle: (style) => set({ style }),
      setStructure: (structure) => set({ structure }),
      setNextSectionId: (nextSectionId) => set({ nextSectionId }),
      setCurrentFilePath: (currentFilePath) => set({ currentFilePath }),
      setSavedSnapshot: (savedSnapshot) => set({ savedSnapshot }),
      resetDraft: () =>
        set({
          title: "",
          tempo: 120,
          style: "",
          structure: emptyStructure(),
          nextSectionId: 1,
          currentFilePath: null,
          savedSnapshot: BLANK_SNAPSHOT,
        }),
    }),
    {
      name: "chord-editor-draft",
      // Drafts persisted before a data-model change (e.g. before lyrics
      // existed) lack newer fields on `structure` — normalize on every
      // rehydration so the app never trusts a stale on-disk shape.
      merge: (persisted, current) => {
        const state = { ...current, ...(persisted as Partial<EditorState>) };
        if (state.structure?.data) {
          state.structure = normalizeStructure(state.structure);
        }
        return state;
      },
    }
  )
);
