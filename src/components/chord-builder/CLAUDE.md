# CLAUDE.md — src/components/chord-builder

The editor UI. See `../CLAUDE.md` for the component-layer rules and the repo root
`CLAUDE.md` for architecture.

> **When adding new UI patterns or editing existing flows (chord pickers, drag-and-drop,
> dialogs), update this file** — it documents the architectural constraints and
> invariants that keep the editor reliable.

## Ownership

`chord-builder-editor.tsx` is the only stateful hub: it reads the Zustand store,
calls all five hooks (`useSongActions`, `useSongFileIo`, `useUnsavedChangesGuard`,
`useExportFormatPrompt`, `useMenuEvents`), and passes everything down. It owns
exactly two pieces of local state — the active `tab` and the `previewMode`.
Everything else in this directory is either presentational or owns only ephemeral
UI state (open picker, in-progress rename, collapse set).

Section mutations arrive as a single `SectionActions` bag (`song.sectionActions`),
so `SectionCard`/`LyricsSectionCard` take one `actions` prop rather than a dozen
callbacks. Add new per-section operations to `SectionActions` in
`use-song-actions.ts` rather than threading another prop.

## All three panes stay mounted

The Chord / Lyrics / Preview panes are all rendered and merely hidden with the
`hidden` class (see the comment at `chord-builder-editor.tsx:91`). This is
deliberate: local state — open pickers, collapsed sections, half-typed renames —
survives tab switches instead of resetting on remount. **Don't "optimise" this
into conditional rendering.** A consequence to be aware of: the Chord tab and the
Lyrics tab each keep their *own* `collapsedSections` set, so collapsing in one
does not affect the other.

## Drag-and-drop: sortable ids are not uniform

Every list uses the same setup — `DndContext` + `PointerSensor` with
`activationConstraint: { distance: DRAG_ACTIVATION_DISTANCE }`, and a drag handle
carrying `style={{ touchAction: 'none' }}` (required for touch drags on Android).
But **what the sortable id means differs per list**, and the matching action
expects a matching kind of argument. Getting this wrong silently reorders the
wrong thing:

| List | `useSortable` id | Action called with |
|---|---|---|
| Sections (`section-list`, `lyrics-list`) | `String(section.id)` | section **ids** → `onReorderSections(fromId, toId)` |
| Bars (`section-card`) | `String(barIndex)` | **indices** → `actions.reorderBar(sectionId, from, to)` |
| Arrangement pills (`arrangement-strip`) | `String(index)` | **indices** → `onReorder(from, to)` |
| Lyric lines (`lyrics-section-card`) | `String(line.id)` | **indices** — the handler maps id → index via `findIndex` first |

Arrangement pills must key/sort by index, not section id, because the same
section can appear several times in an arrangement. Bars sort by array index even
though `Bar.id` exists and is stable — if you change that, update `reorderBar`'s
signature to match.

## The picker sheet is remounted per beat

`SectionCard` renders `ChordPickerSheet` with
`key={`${panel.type}-${panel.barIndex}-${panel.beatIndex}`}`. That key is
load-bearing: `ChordPickerSheet` seeds `baseOpen`, `customOpen`, and
`customDraft` from the current chord in lazy `useState(() => …)` initialisers,
which only run on mount. Remounting per beat is what makes those toggles reflect
the beat you just opened. Remove the key and the sheet keeps the previous beat's
toggle state.

Closing is animated by hand, not by a library: `closePanel()` sets `closing`,
waits `PANEL_CLOSE_ANIMATION_MS`, then clears the panel. That constant must stay
equal to the `duration-[180ms]` classes in `chord-picker-sheet.tsx` (two
occurrences, in and out).

## Editing patterns to follow

- **Rename/text fields re-seed on entry.** `startEditing()` copies from the live
  prop before setting `editing`, so an external change (a file opened since
  mount) isn't clobbered by a stale draft. Commit on blur and on Enter, revert on
  Escape. Empty input reverts rather than saving a blank name.
- **Chord edits are whole-chord writes.** `updateBeat` replaces the chord, so
  `pickAccidental`/`pickQuality`/`pickBaseDegree` all re-pass the other fields
  explicitly. If you add a field to `Chord`, you must thread it through *every*
  `pick*` handler in `section-card.tsx` or that field will be silently dropped
  when the user touches an unrelated control. Rests (`note === '-'`) drop all
  other fields by design.
- Toggling the Base switch off calls `onPickBaseDegree('-')`, which clears both
  `baseDegree` and `baseAccidental` — the switch is not just a visual affordance.

## Preview modes

`PREVIEW_MODES` from `@/lib/music` drives both the `PreviewPanel` toggle and the
`ExportFormatDialog` grid, so adding a mode there lights up both. Each of the
four views in `preview-panel.tsx` formats the output of `renderArrangement()` (or
`renderLyricsOnly()`); the chord/lyric alignment maths belongs in `lib/music.ts`,
not here. `PreviewPanel` returns `null` on an empty arrangement, and
`ChordBuilderEditor` separately renders an empty state — both guards exist.

## Toolbar / menu parity

Android has no native menu bar, so every File action must be reachable from
`editor-toolbar.tsx` too. `onSave` is currently wired to both the standalone save
button and a dropdown item; `New`, `Open`, `Export PDF`, and `Copy text` live in
the dropdown. Anything new added to the Rust menu needs a toolbar counterpart
here.

Both `onSave` entry points (`editor-toolbar.tsx`) are wrapped in `isTauri()`
(`lib/platform.ts`) and hidden entirely in a plain browser — `.sn` save is
Rust-only (see root `CLAUDE.md`), so there's nothing for the button to do there.
`Export PDF` has a browser-safe fallback instead (see `hooks/CLAUDE.md`), so it
stays visible everywhere. `Open song` is still shown in both places even though
it also requires Tauri — untouched pending a browser-side open flow.

Guarded vs unguarded matters: `New`, `Open`, and open-recent go through
`guard.withGuard(...)`; plain `Save`/`Save As` do not. Wire new destructive
actions through the guard.
