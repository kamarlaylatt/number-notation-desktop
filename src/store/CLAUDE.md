# CLAUDE.md — src/store

One Zustand store, `editor-store.ts`, holding the entire draft: `title`, `tempo`,
`style`, `structure`, `nextSectionId`, `currentFilePath`, `savedSnapshot`, plus
the undo/redo stacks `past`/`future`. There is intentionally no second store —
new global state goes in here, not a new `create()` call, so `hooks/` has one
place to read from.

`tempo` now has its first UI: the editor's TEMPO/metronome transport. It still
goes through `setTempo`, so BPM edits are undoable and dirty-tracked for free.
The transport's BPM field uses `DraftInput` (one write per editing session) and
tap tempo commits once after its 2 s quiet window — never one `setTempo` per
keystroke or per tap. Metronome volume/mute are **not** in this store; they are
localStorage preferences (`use-metronome-settings.ts`).

> **When adding fields to the store, also update this file and `src/lib/song-file.ts`'s
> `normalizeStructure()` and `serializeSongFile()`** — persistence and dirty detection
> depend on these being synchronized.

## This is raw state, not the mutation API

`editor-store.ts` exposes plain `setX` setters and holds no business logic —
structure mutations (add/remove/reorder sections, bars, beats, lyrics) live in
`src/hooks/use-song-actions.ts`, which reads/writes this store and always
replaces `structure` immutably (new object per change, so Zustand subscribers
re-render). Don't add a mutation method directly to the store; add it to
`useSongActions` instead and have it call `setStructure`.

`undo`/`redo`/`loadSong` are the deliberate exemptions, alongside the
long-standing `resetDraft`. They can't route through `setStructure`: it *records*
history, so an undo going through it would push a new step instead of consuming
one, and `loadSong` needs to land seven fields in a single `set` (see below).
Anything that isn't history or whole-document replacement still belongs in
`useSongActions`.

## The four recording setters are the app's history choke point

`setTitle`, `setTempo`, `setStyle`, and `setStructure` each capture the
*pre-change* state as an undo step (via `recordEdit` from `@/lib/history`) and
clear the redo stack. This is why `use-song-actions.ts` contains no history code
at all — every one of its 20+ mutations funnels through `updateData()` →
`setStructure`. **A new mutation path gets undo for free; one that bypasses these
setters silently won't be undoable.**

Two consequences worth knowing before you touch them:

- **`setNextSectionId`, `setCurrentFilePath`, and `setSavedSnapshot` deliberately
  do *not* record.** `addSection`/`duplicateSection` call `setNextSectionId`
  *and* `setStructure` for one user action, so recording both would make a single
  click cost two undo steps. `nextSectionId` is also excluded from the snapshot
  itself, so it stays monotonic across an undo — section ids are stable
  identities that lyric links reference and must never be reused (root
  `CLAUDE.md`). Undoing an `addSection` does not give the id back, by design.
- **Each setter skips recording when the value is unchanged.** `setStructure`
  compares `JSON.stringify` of old vs. new because several commit paths (a
  section rename blurred without editing, `commitText`, `commitCustomQuality`)
  rebuild the structure unconditionally. Without the guard those leave behind an
  undo step that appears to do nothing when used.

**Snapshots hold references, not deep clones**, so the unchanged parts of the
tree are shared between entries. That makes a 100-deep stack cheap, but it
promotes "always replace immutably" from a re-render convenience to a
**correctness requirement**: if any code ever mutated a `Section`/`Bar`/`Chord`
in place, it would silently corrupt every snapshot holding that object. Nothing
enforces this — `use-song-actions.ts` currently always copies before splicing
(`[...s.bars]`, `bar.notes.slice(0, beats)`), and it must stay that way.

`past`/`future` must never reach `serializeSongFile` or influence `isDirty` —
history is not part of the document.

## Persistence and rehydration

The state is persisted to `localStorage` under `chord-editor-draft` via zustand's
`persist` middleware, so an unsaved draft survives an app restart.

`partialize` omits `past`/`future`, which is a **correctness** requirement rather
than a size optimisation. Two reasons, either sufficient: `persist` re-serializes
on every `set`, so persisting the stacks would stringify up to `HISTORY_LIMIT`
songs on every chord tap; and the `merge` below only normalizes
`state.structure`, so a rehydrated history entry would bypass
`normalizeStructure` entirely and undoing into it could hand the app exactly the
stale shape `merge` exists to prevent. It's written as an omit rather than an
allow-list of persisted fields on purpose — an allow-list would be a third place
that has to stay exhaustive alongside the initializer and `resetDraft()`.

The custom `merge` function is the important part: it runs
`normalizeStructure()` (from `@/lib/song-file`) on every rehydration, because a
draft persisted before a schema change (e.g. before `Section.lyrics` or stable
`Bar.id`s existed) would otherwise load with a stale shape that the rest of the
app assumes is already normalized. **If you add a new field to
`MusicStructure`/`Section`/`Bar`/`LyricLine`, add its normalization to
`normalizeStructure` in `lib/song-file.ts`** — this store has no independent
migration path; it relies entirely on that function.

## `savedSnapshot` is the entire dirty-tracking mechanism

There's no `isDirty` boolean in this store. `savedSnapshot` is just "the
serialized song as last saved or opened" (set by `use-song-file-io.ts`), and
`isDirty` is computed elsewhere as `serializeSongFile(current) !==
savedSnapshot`. That means any field added to the store that should participate
in unsaved-changes detection must also be threaded into `serializeSongFile`'s
`SongFile` shape (`lib/song-file.ts`) — this store won't do it for you, and a
field that's tracked here but not serialized will never register as dirty when
edited.

## `resetDraft()` is the canonical "New Song" and must stay exhaustive

It hand-lists every field back to its default (mirroring the initial state
object) rather than deriving from a single `initialState` constant. If you add
a field to `EditorState`, add it to both the initializer and `resetDraft()` —
missing one means "New Song" leaves stale data behind.

## `loadSong()` replaces the draft atomically, because history says it must

Opening a file used to be a run of seven setters in `use-song-file-io.ts`'s
`applyLoadedSong`. Now that four of those setters record history, that sequence
would push junk undo steps and let the user "undo" back into a half-loaded song,
so it's one action that sets everything and clears `past`/`future` — undoing
across a file open isn't meaningful. Side benefit: one re-render instead of
seven. `resetDraft()` clears the stacks for the same reason.

Known limit: since `use-unsaved-changes-guard.ts` short-circuits when the draft
isn't dirty, New/Open on an already-saved song replaces it without a prompt and
clears history, so there's no undo across a document boundary. That was true
before undo existed; the alternative (banking the outgoing state as an undo step)
would be worse, since undo would restore the content while `currentFilePath` and
`savedSnapshot` stayed at their defaults, losing the file association.
