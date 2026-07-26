# CLAUDE.md — src/store

One Zustand store, `editor-store.ts`, holding the entire draft: `title`, `tempo`,
`style`, `structure`, `nextSectionId`, `currentFilePath`, `savedSnapshot`. There
is intentionally no second store — new global state goes in here, not a new
`create()` call, so `hooks/` has one place to read from.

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

## Persistence and rehydration

The whole state is persisted to `localStorage` under `chord-editor-draft` via
zustand's `persist` middleware, so an unsaved draft survives an app restart.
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
