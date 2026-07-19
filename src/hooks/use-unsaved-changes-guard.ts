import { useRef, useState } from "react";

export type DiscardChoice = "save" | "discard" | "cancel";

interface Options {
  isDirty: boolean;
  /** Attempt to save; resolves false when the user backs out of the dialog. */
  save: () => Promise<boolean>;
}

/**
 * Prompts before destructive actions (new/open) when the draft has unsaved
 * changes. The dialog is rendered by the caller; this hook owns the
 * promise-based open/resolve plumbing.
 */
export function useUnsavedChangesGuard({ isDirty, save }: Options) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const resolveRef = useRef<((choice: DiscardChoice) => void) | null>(null);

  function confirmDiscardIfDirty(): Promise<DiscardChoice> {
    if (!isDirty) return Promise.resolve("discard");
    return new Promise((resolve) => {
      resolveRef.current = resolve;
      setDialogOpen(true);
    });
  }

  function resolveDialog(choice: DiscardChoice) {
    setDialogOpen(false);
    resolveRef.current?.(choice);
    resolveRef.current = null;
  }

  /** Runs `action` only after confirming it's safe to discard unsaved changes
   *  (prompting to save first if there are any). */
  async function withGuard(action: () => void | Promise<void>) {
    const choice = await confirmDiscardIfDirty();
    if (choice === "cancel") return;
    if (choice === "save") {
      const saved = await save();
      if (!saved) return; // user backed out of the save dialog too
    }
    await action();
  }

  return { dialogOpen, resolveDialog, withGuard };
}
