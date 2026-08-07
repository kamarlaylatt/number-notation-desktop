import { useState } from "react";

import { NOTATION_STYLE_STORAGE_KEY } from "@/lib/constants";
import { type NotationStyle } from "@/lib/music";

function readStoredStyle(): NotationStyle {
  return localStorage.getItem(NOTATION_STYLE_STORAGE_KEY) === "slash" ? "slash" : "dash";
}

/** Global "dash vs slash" rest-notation preference, persisted to
 *  `localStorage` independently of `editor-store.ts` — see that store's
 *  CLAUDE.md for why this doesn't belong in the song draft. Seeded
 *  synchronously (same pattern as `useMediaQuery`) so there's no flash on
 *  first paint; a plain per-mount `useState` is sufficient because
 *  `SettingsPage` and `EditorPage` are separate routes that fully
 *  unmount/remount on navigation (see `src/pages/CLAUDE.md`), so there's no
 *  scenario where this value changes while a reader stays mounted. */
export function useNotationStyle() {
  const [notationStyle, setNotationStyleState] = useState<NotationStyle>(readStoredStyle);

  function setNotationStyle(style: NotationStyle) {
    localStorage.setItem(NOTATION_STYLE_STORAGE_KEY, style);
    setNotationStyleState(style);
  }

  return { notationStyle, setNotationStyle };
}
