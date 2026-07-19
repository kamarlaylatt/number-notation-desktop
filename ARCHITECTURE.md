# Architecture — Number Notation Desktop

A cross-platform (desktop + Android) chord-chart editor built on Tauri 2. Songs
are written in number notation (scale degrees) or any major key, arranged from
reusable sections, and exported to JSON files, PDF, or plain text.

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19 + TypeScript, Tailwind CSS v4, Base UI primitives, lucide icons, sonner toasts |
| State | Zustand (persisted to localStorage) |
| Drag & drop | @dnd-kit |
| PDF | jsPDF |
| Shell | Tauri 2 (Rust) with plugins: `dialog`, `fs`, `clipboard-manager` |
| Build | Vite 7; Vitest for tests; ESLint (flat config) |

## Directory layout

```
src/
  lib/          Pure domain logic — no React, no Tauri. Fully unit-tested.
    music.ts        Data model, key/degree math, arrangement rendering
    song-file.ts    On-disk format: serialize + validating/normalizing parser
    pdf-export.ts   jsPDF layout on top of renderArrangement()
    constants.ts    Shared limits and UI timing constants
  hooks/        Glue between the store, Tauri APIs and components
    use-song-actions.ts         Structure CRUD (sections/bars/beats/key/arrangement)
    use-song-file-io.ts         Save/open/export — all Tauri plugin calls live here
    use-unsaved-changes-guard.ts  Promise-based "save first?" dialog flow
    use-menu-events.ts          Native File-menu event wiring (subscribe once)
  store/        editor-store.ts — the single Zustand store
  components/
    chord-builder/  Editor UI (toolbar, section list/cards, picker sheet, preview)
    ui/             Generic primitives (button, dialogs, dropdown)
  styles/       Vendored shadcn Tailwind variants (the CLI is not a dependency)
src-tauri/      Rust shell: recents state + native menu, config, capabilities
  gen/android/  Generated Android project (committed; contains manual tweaks)
```

**Dependency rule:** `lib` imports nothing from `hooks`/`components`; `hooks`
may import `lib` and the store; components take data + callbacks via props and
never call Tauri APIs directly (the hooks do).

## Data model

Defined in [src/lib/music.ts](src/lib/music.ts):

- `Chord` — `{ note: Degree, accidental?, quality? }` where `Degree` is
  `'-' | '1'…'7'` (`'-'` is a rest).
- `Bar` — `timeSignature: [number, number]` + one `NoteWrap` per beat.
- `Section` — named, numbered (`id`) list of bars. Ids are handed out by the
  store's `nextSectionId` counter and never reused.
- `MusicStructure.data` — `key` (`'Number'` or a major key), `defaultTimeSig`,
  `sections`, and `arrangement` (ordered list of section ids; a section may
  appear multiple times).

### On-disk format

[src/lib/song-file.ts](src/lib/song-file.ts) defines the wrapped format:

```json
{ "format": "number-notation-song", "version": 1,
  "title": "…", "tempo": 120, "structure": { …MusicStructure } }
```

`parseSongFile` also accepts a bare `MusicStructure` for backward
compatibility. Parsing is defensive: file-size limit, deep shape checks on
sections/bars, and normalization (never rejection) of scalar fields — tempo is
clamped to `TEMPO_MIN..TEMPO_MAX`, titles truncated, unknown keys fall back to
`"C"`, unknown chord qualities/accidentals are stripped, and arrangement ids
without a matching section are dropped. Structural failures throw with a
user-readable message that the open flow shows in a toast.

## State management

One Zustand store ([src/store/editor-store.ts](src/store/editor-store.ts))
holds the draft: `title`, `tempo`, `structure`, `nextSectionId`,
`currentFilePath`, `savedSnapshot`. It is persisted to localStorage
(`chord-editor-draft`), so an unsaved draft survives restarts.

**Dirty tracking:** `savedSnapshot` is the serialized song as last saved or
opened. `isDirty` (in `use-song-file-io`) is simply
`serializeSongFile(current) !== savedSnapshot` — no flags to keep in sync.

All structure mutations go through `useSongActions`, which produces a new
`MusicStructure` on every change (immutably, so Zustand subscribers re-render
correctly). Section-level actions are grouped into one `SectionActions` object
so `SectionCard` takes a single prop instead of eight callbacks.

## Rendering pipeline

`renderArrangement(structure)` in [src/lib/music.ts](src/lib/music.ts) is the
single source of truth for turning an arrangement into display strings
(chord labels per bar + a time-signature label only when it changes). Its
three consumers format the same data differently:

- `buildPreviewText` — plain text for the clipboard (`Name\n|| C G | Am ||`)
- `PreviewPanel` — same, but chords padded for column alignment
- `buildSongPdf` — Courier text wrapped at bar boundaries to the page width

Changing how bars render happens in exactly one place.

## File I/O and Tauri integration

All native calls live in [src/hooks/use-song-file-io.ts](src/hooks/use-song-file-io.ts):

- **Permission model:** the `fs:allow-*` permissions in
  [capabilities/default.json](src-tauri/capabilities/default.json) carry no
  scope entries, so they only work on paths the **dialog plugin grants at pick
  time**. The app can never touch a file the user didn't choose.
- **Smart save:** `saveJson` writes silently to `currentFilePath` when known;
  if that write fails (e.g. an expired Android `content://` grant), it clears
  the path and falls back to Save As. This is a known platform limitation —
  dialog grants don't always persist across sessions.
- **Recents flow:** after save/open the frontend `invoke`s `add_recent_file`
  → Rust validates the path, updates `RecentFiles` state, persists
  `recents.json` in the app-config dir, and rebuilds the native menu →
  clicking a recent emits `menu-open-recent` back to the frontend, which routes
  it through the unsaved-changes guard.
- **Menu wiring:** `useMenuEvents` subscribes to the six `menu-*` events once
  and dispatches through a ref, so handlers always see fresh state without
  re-subscribing per render.
- **Unsaved-changes guard:** `withGuard(action)` resolves a promise from the
  dialog (`save` / `discard` / `cancel`); `save` runs the smart save and only
  proceeds if it succeeded.

## Security

- **CSP** ([tauri.conf.json](src-tauri/tauri.conf.json)): `default-src 'self'`
  with `style-src 'unsafe-inline'` (required by dnd-kit/Base UI/sonner inline
  styles) and `connect-src ipc: http://ipc.localhost` for Tauri IPC. `devCsp`
  additionally allows the Vite dev server for HMR. Tauri auto-nonces its
  injected init scripts — don't set `dangerousDisableAssetCspModification`.
- **Capabilities** are minimal: dialog, dialog-scoped fs read/write, clipboard
  write. No shell, no opener, no HTTP.
- **Input validation** is layered: `parseSongFile` sanitizes anything read
  from disk before it reaches the store; the `add_recent_file` command
  re-validates its argument in Rust (it is callable by any frontend code).
- **Signing secrets** (`keystore.properties`, `*.jks`) are gitignored at the
  repo root and in `gen/android/`.

## Testing & tooling

- `npm test` — Vitest over `src/lib` (music rendering, file parsing). The
  `buildPreviewText` golden test locks the exact preview format; extend it
  when the format intentionally changes.
- `npm run lint` — ESLint flat config (ts-eslint + react-hooks).
- `npm run typecheck` / `npm run build` — strict TS.
- Rust: `cargo check` / `cargo clippy` in `src-tauri/`.

## Conventions & future work

- Add new chord qualities in `music.ts` (`Quality`, `QUALITY_SUFFIX`,
  `QUALITY_LABEL`, `QUALITIES`) — the picker and parser pick them up
  automatically.
- Keep `PANEL_CLOSE_ANIMATION_MS` in sync with the `duration-[180ms]` classes
  in `chord-picker-sheet.tsx`.
- `tempo` is stored and persisted but has no UI yet.
- Known limitation: recent-file entries can outlive their fs grant on
  Android; the save/open fallbacks handle this gracefully.
