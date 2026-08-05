import { useEffect, useRef } from "react";
import { useEditorStore } from "@/store/editor-store";

interface Options {
  /** False while a dialog or full-screen page covers the editor. The keydown
   *  listener is on `window`, so without this an undo would quietly rewrite the
   *  draft hidden behind the Recent Songs page or an unsaved-changes prompt. */
  enabled: boolean;
}

/** True for anything with its own text cursor and its own native undo. */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}

/**
 * Undo/redo for the draft, plus the app's keyboard shortcuts for it.
 *
 * The store owns the actual stacks (`past`/`future` in `editor-store.ts`); this
 * hook is the component layer's way in, since components never call store
 * setters directly. It holds two jobs rather than one — the state accessor and a
 * global key listener — because they can't be used apart: any consumer of one
 * wants the other, and splitting them would mean two hooks that must always be
 * called together.
 */
export function useEditorHistory({ enabled }: Options) {
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);

  // Same pattern as `use-menu-events.ts`: subscribe once and dispatch through a
  // ref, so the listener isn't torn down and re-registered every time
  // canUndo/canRedo flip — which is on nearly every edit.
  const stateRef = useRef({ undo, redo, enabled });
  stateRef.current = { undo, redo, enabled };

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const { undo, redo, enabled } = stateRef.current;
      if (!enabled) return;
      // Let the focused field's own undo handle itself. Safe because every
      // free-text field in the app keeps a local draft and only writes to the
      // store on blur (see `draft-input.tsx`), so native undo inside one can't
      // desync the store.
      if (isEditableTarget(event.target)) return;
      // Mid-IME-composition, the keystroke belongs to the composition.
      if (event.isComposing) return;

      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      const key = event.key.toLowerCase();

      if (key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      // Windows-style redo. `!metaKey` so it can't shadow a Cmd+Y binding.
      if (key === "y" && event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        redo();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return { undo, redo, canUndo, canRedo };
}
