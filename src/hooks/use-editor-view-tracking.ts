import {
  trackTabView,
  trackPreviewModeView,
  type EditorStructureTabView,
} from "@/lib/analytics";
import type { PreviewMode } from "@/lib/music";

/**
 * GA4 view tracking for `EditorPage`'s two local (non-routed) toggles — the
 * Chord/Lyrics structure tab and the Preview panel's chord-notation mode.
 * Neither is a route change, so GA4's Enhanced Measurement (which already
 * covers page-to-page navigation for free — see `src/lib/analytics.ts`'s doc
 * comment) never sees either one; `trackTabView`/`trackPreviewModeView` are
 * the manual equivalent. `editor-page.tsx` calls these at the exact point
 * `structureTab`/`previewMode` changes, not from an effect keyed on the
 * state value — a page remount (navigating away and back) would otherwise
 * inflate counts with a "switch" the user never actually made.
 */
export function useEditorViewTracking() {
  return {
    trackTabView: (tab: EditorStructureTabView) => trackTabView(tab),
    trackPreviewModeView: (mode: PreviewMode) => trackPreviewModeView(mode),
  };
}
