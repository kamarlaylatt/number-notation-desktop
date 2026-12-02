import { useEffect, useRef, useState } from "react";

interface Props {
  /** The committed value (from the store). */
  value: string;
  /** Called on blur or Enter, only when the normalized draft differs. */
  onCommit: (value: string) => void;
  placeholder?: string;
  className?: string;
  /** Hint for mobile keyboards; the element stays `type="text"`. */
  inputMode?: "numeric" | "decimal" | "text";
  /** Normalize/validate before committing. Return `null` to reject the draft
   *  and snap the field back to `value` (e.g. a non-numeric BPM). Omit for
   *  free-text fields, where the raw draft is the value. */
  normalize?: (raw: string) => string | null;
  "aria-label"?: string;
}

/**
 * A text input that holds its own draft and only writes back on blur or Enter,
 * reverting on Escape — the same "commit on blur, re-seed on entry" pattern
 * `section-card.tsx`, `lyrics-section-card.tsx`, and `lyric-line-row.tsx` each
 * implement inline for a click-to-edit field, packaged for a field that's
 * always visible.
 *
 * This is not a style preference: a store-backed input that writes on every
 * keystroke breaks undo/redo. The browser's own undo inside such a field fires
 * an `input` event, so React's `onChange` runs and pushes a *new* history entry
 * — pressing Ctrl+Z in the field would grow the undo stack instead of shrinking
 * it. Keeping the draft local means native field undo edits the draft only, and
 * the store sees one write per editing session (which is also the undo
 * granularity the user wants). Any new free-text field that writes to the store
 * should use this rather than a raw controlled `<input>`.
 *
 * `normalize` is the optional numeric/format hook: it runs on blur, may coerce
 * the draft (e.g. clamp "999" to "400"), and returns `null` to reject it and
 * restore the committed value. Free-text fields omit it.
 */
export default function DraftInput({
  value,
  onCommit,
  placeholder,
  className,
  inputMode,
  normalize,
  "aria-label": ariaLabel,
}: Props) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Set by Escape so the blur it triggers discards instead of committing.
  // A ref, not state: `blur()` dispatches its handler synchronously, before any
  // re-render, so a state flag set alongside it wouldn't be visible yet.
  const revertingRef = useRef(false);

  // Re-seed from the live value when it changes underneath us (a file opened,
  // or an undo) — but never while the field is focused, which would yank the
  // text out from under the user mid-edit.
  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode={inputMode}
      value={draft}
      aria-label={ariaLabel}
      placeholder={placeholder}
      className={className}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        if (revertingRef.current) {
          revertingRef.current = false;
          setDraft(value);
          return;
        }
        // Normalize first: a null result rejects the draft and restores the
        // committed value (e.g. "abc" in the BPM field). A no-op when the
        // normalized draft still equals `value`, so merely focusing and
        // blurring the field can't write to the store and leave an empty undo
        // step. `setDraft` also snaps the visible text to the normalized form
        // (" 120 " -> "120").
        const next = normalize ? normalize(draft) : draft;
        if (next === null) {
          setDraft(value);
          return;
        }
        if (next !== value) onCommit(next);
        setDraft(next);
      }}
      onKeyDown={(e) => {
        // Both keys just blur; the blur handler above is the single commit
        // point, so Enter can't commit twice and Escape can't commit at all.
        if (e.key === "Enter") inputRef.current?.blur();
        if (e.key === "Escape") {
          revertingRef.current = true;
          inputRef.current?.blur();
        }
      }}
    />
  );
}
