import { useState } from "react";

import { PREVIEW_FONT_SIZE_STORAGE_KEY } from "@/lib/constants";

/** How large the Chords/C & L/Clean L/Lyrics preview text renders — a
 *  presentation-only concern, so (unlike `NotationStyle`) this type has no
 *  reason to live in `@/lib/music`; nothing outside the preview panel reads
 *  it. */
export type PreviewFontSize = "base" | "lg" | "xl";

const VALID_SIZES: PreviewFontSize[] = ["base", "lg", "xl"];

function readStoredSize(): PreviewFontSize {
  const stored = localStorage.getItem(PREVIEW_FONT_SIZE_STORAGE_KEY);
  return VALID_SIZES.includes(stored as PreviewFontSize) ? (stored as PreviewFontSize) : "base";
}

/** Global preview text-size preference, persisted to `localStorage`
 *  independently of `editor-store.ts` — same non-song-data reasoning as
 *  `useNotationStyle` (`src/hooks/CLAUDE.md`). A plain per-mount `useState`
 *  seeded synchronously is enough, since `SettingsPage` and `EditorPage` are
 *  separate routes that fully unmount/remount on navigation. */
export function usePreviewFontSize() {
  const [fontSize, setFontSizeState] = useState<PreviewFontSize>(readStoredSize);

  function setFontSize(size: PreviewFontSize) {
    localStorage.setItem(PREVIEW_FONT_SIZE_STORAGE_KEY, size);
    setFontSizeState(size);
  }

  return { fontSize, setFontSize };
}
