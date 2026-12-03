import { useState } from "react";

import { CHORD_TAB_STORAGE_KEY } from "@/lib/constants";

/** Which of the chord picker sheet's two views is showing / opens by default.
 *  Defined here rather than in the sheet because `SettingsPage` writes it too;
 *  `chord-picker-sheet.tsx` imports it as a type only. */
export type ChordTab = "common" | "advanced";

function readStoredTab(): ChordTab {
  return localStorage.getItem(CHORD_TAB_STORAGE_KEY) === "advanced" ? "advanced" : "common";
}

/** Global preference for which tab the chord picker opens on, persisted to
 *  `localStorage` independently of `editor-store.ts` — same non-song-data
 *  reasoning as `useNotationStyle` (`src/hooks/CLAUDE.md`). A plain per-mount
 *  `useState` seeded synchronously is enough: `SettingsPage` and `EditorPage`
 *  are separate routes that fully unmount/remount on navigation, so the value
 *  can't change while the sheet is showing. */
export function useChordTabDefault() {
  const [defaultChordTab, setDefaultChordTabState] = useState<ChordTab>(readStoredTab);

  function setDefaultChordTab(tab: ChordTab) {
    localStorage.setItem(CHORD_TAB_STORAGE_KEY, tab);
    setDefaultChordTabState(tab);
  }

  return { defaultChordTab, setDefaultChordTab };
}
