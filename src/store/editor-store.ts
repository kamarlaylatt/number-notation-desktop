import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_TEMPO } from "@/lib/constants";
import {
  applyRedo,
  applyUndo,
  recordEdit,
  type SongSnapshot,
} from "@/lib/history";
import { type MusicStructure, emptyStructure } from "@/lib/music";
import { normalizeStructure, serializeSongFile } from "@/lib/song-file";

const BLANK_SNAPSHOT = serializeSongFile("", DEFAULT_TEMPO, "", emptyStructure());

/** The undoable slice of the state, as `SongSnapshot` requires it. */
function snapshotOf(state: EditorState): SongSnapshot {
  const { title, tempo, style, structure } = state;
  return { title, tempo, style, structure };
}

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
  /** Undo/redo stacks. In-memory only — excluded from persistence, see the
   *  `partialize` note below. */
  past: SongSnapshot[];
  future: SongSnapshot[];
  setTitle: (title: string) => void;
  setTempo: (tempo: number) => void;
  setStyle: (style: string) => void;
  setStructure: (structure: MusicStructure) => void;
  setNextSectionId: (id: number) => void;
  setCurrentFilePath: (path: string | null) => void;
  setSavedSnapshot: (snapshot: string) => void;
  undo: () => void;
  redo: () => void;
  loadSong: (song: {
    title: string;
    tempo: number;
    style: string;
    structure: MusicStructure;
    nextSectionId: number;
    currentFilePath: string | null;
    savedSnapshot: string;
  }) => void;
  resetDraft: () => void;
}

export const useEditorStore = create<EditorState>()(
  persist(
    (set) => ({
      title: "",
      tempo: DEFAULT_TEMPO,
      style: "",
      structure: emptyStructure(),
      nextSectionId: 1,
      currentFilePath: null,
      savedSnapshot: BLANK_SNAPSHOT,
      past: [],
      future: [],

      // The four setters below are the app's history choke point: each records
      // the *pre-change* state as an undo step, so no mutation call site has to
      // remember to. This is why `use-song-actions.ts` needs no history code —
      // all of its mutations reach `setStructure`. Each also skips recording
      // when the value is unchanged, so a redundant write can't become an undo
      // step that appears to do nothing.
      setTitle: (title) =>
        set((s) => (s.title === title ? {} : { title, ...recordEdit(s.past, snapshotOf(s)) })),
      setTempo: (tempo) =>
        set((s) => (s.tempo === tempo ? {} : { tempo, ...recordEdit(s.past, snapshotOf(s)) })),
      setStyle: (style) =>
        set((s) => (s.style === style ? {} : { style, ...recordEdit(s.past, snapshotOf(s)) })),
      setStructure: (structure) =>
        set((s) => {
          // Compare by content, not reference: several commit paths (a section
          // rename blurred without editing, `commitText`, `commitCustomQuality`)
          // rebuild the structure unconditionally, which would otherwise leave a
          // phantom undo step behind. Only `structure` can differ here, so this
          // compares just that rather than a full `serializeSongFile` of both
          // sides. A missed match (two equal structures whose keys happen to be
          // ordered differently) only costs a redundant undo step, which is what
          // the code did before this guard existed.
          if (JSON.stringify(structure) === JSON.stringify(s.structure)) return {};
          return { structure, ...recordEdit(s.past, snapshotOf(s)) };
        }),

      // Plain setters — deliberately *not* recorded. `nextSectionId` must stay
      // monotonic across an undo (section ids are stable identities that lyric
      // links reference and are never reused), and it's bumped alongside
      // `setStructure` by addSection/duplicateSection, so recording it too would
      // make one user action cost two undo steps. The file-association fields
      // aren't edits at all.
      setNextSectionId: (nextSectionId) => set({ nextSectionId }),
      setCurrentFilePath: (currentFilePath) => set({ currentFilePath }),
      setSavedSnapshot: (savedSnapshot) => set({ savedSnapshot }),

      // Undo/redo can't route through the setters above — that would record a
      // new step instead of consuming one — so they're compound store actions,
      // a deliberate exemption from this directory's "no mutation methods in the
      // store" rule (see CLAUDE.md).
      undo: () =>
        set((s) => {
          const step = applyUndo(s.past, s.future, snapshotOf(s));
          return step ? { ...step.snapshot, past: step.past, future: step.future } : {};
        }),
      redo: () =>
        set((s) => {
          const step = applyRedo(s.past, s.future, snapshotOf(s));
          return step ? { ...step.snapshot, past: step.past, future: step.future } : {};
        }),

      /** Replaces the draft with a song read off disk, atomically. Doing this in
       *  one action rather than a run of setters matters for history: separate
       *  `setTitle`/`setStyle`/`setStructure` calls would each record a step, so
       *  the user could "undo" back into a half-loaded song. */
      loadSong: (song) => set({ ...song, past: [], future: [] }),

      resetDraft: () =>
        set({
          title: "",
          tempo: DEFAULT_TEMPO,
          style: "",
          structure: emptyStructure(),
          nextSectionId: 1,
          currentFilePath: null,
          savedSnapshot: BLANK_SNAPSHOT,
          past: [],
          future: [],
        }),
    }),
    {
      name: "chord-editor-draft",
      // Undo history is in-memory only. This is a correctness requirement, not
      // just a size one: `persist` re-serializes on every `set`, so persisting
      // the stacks would stringify up to HISTORY_LIMIT songs on every chord tap,
      // and — worse — `merge` below only normalizes `state.structure`, so a
      // rehydrated history entry would bypass `normalizeStructure` entirely and
      // undoing into it could hand the app the exact stale shape `merge` exists
      // to prevent. Written as an omit rather than an allow-list so a newly
      // added field is persisted by default; an allow-list would be a third
      // place that has to stay exhaustive alongside the initializer and
      // `resetDraft()`.
      partialize: ({ past: _past, future: _future, ...rest }) => rest,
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
