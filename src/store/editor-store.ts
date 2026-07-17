import { create } from "zustand";
import { persist } from "zustand/middleware";
import { type MusicStructure, emptyStructure } from "@/lib/music";
import { serializeSongFile } from "@/lib/song-file";

const BLANK_SNAPSHOT = serializeSongFile("", 120, emptyStructure());

interface EditorState {
  title: string;
  tempo: number;
  structure: MusicStructure;
  nextSectionId: number;
  currentFilePath: string | null;
  /** Serialized song content as last saved or opened; compared against the
   *  live draft to detect unsaved changes. */
  savedSnapshot: string;
  setTitle: (title: string) => void;
  setTempo: (tempo: number) => void;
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
      structure: emptyStructure(),
      nextSectionId: 1,
      currentFilePath: null,
      savedSnapshot: BLANK_SNAPSHOT,
      setTitle: (title) => set({ title }),
      setTempo: (tempo) => set({ tempo }),
      setStructure: (structure) => set({ structure }),
      setNextSectionId: (nextSectionId) => set({ nextSectionId }),
      setCurrentFilePath: (currentFilePath) => set({ currentFilePath }),
      setSavedSnapshot: (savedSnapshot) => set({ savedSnapshot }),
      resetDraft: () =>
        set({
          title: "",
          tempo: 120,
          structure: emptyStructure(),
          nextSectionId: 1,
          currentFilePath: null,
          savedSnapshot: BLANK_SNAPSHOT,
        }),
    }),
    { name: "chord-editor-draft" }
  )
);
