import { useRef, useState } from "react";
import type { PreviewMode } from "@/lib/music";

export type ExportAction = "pdf" | "copy" | "html" | "share-pdf" | "share-html";

/**
 * Prompts for which preview format (Chords / C & L / Clean L / Lyrics) to
 * use before exporting a PDF or copying preview text — export/copy have no
 * tab of their own, so the format can't be inferred from UI state. The
 * dialog is rendered by the caller; this hook owns the promise-based
 * open/resolve plumbing (same pattern as useUnsavedChangesGuard).
 */
export function useExportFormatPrompt() {
  const [state, setState] = useState<{ open: boolean; action: ExportAction }>({
    open: false,
    action: "pdf",
  });
  const resolveRef = useRef<((mode: PreviewMode | null) => void) | null>(null);

  /** Resolves to the chosen format, or null if the user cancelled. */
  function promptFormat(action: ExportAction): Promise<PreviewMode | null> {
    return new Promise((resolve) => {
      resolveRef.current = resolve;
      setState({ open: true, action });
    });
  }

  function resolveDialog(mode: PreviewMode | null) {
    setState((s) => ({ ...s, open: false }));
    resolveRef.current?.(mode);
    resolveRef.current = null;
  }

  return { dialogOpen: state.open, action: state.action, promptFormat, resolveDialog };
}
