# Architecture — Number Notation Desktop

A cross-platform (desktop + Android) chord-chart editor built on Tauri 2. Songs
are written in number notation (scale degrees) or any major key, arranged from
reusable sections, and saved to a proprietary `.sn` file or exported to PDF or
plain text.

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19 + TypeScript, Tailwind CSS v4, Base UI primitives, lucide icons, sonner toasts |
| State | Zustand (persisted to localStorage) |
| Drag & drop | @dnd-kit |
| PDF | jsPDF |
| Shell | Tauri 2 (Rust) with plugins: `dialog`, `fs`, `clipboard-manager`, `sharekit`; native window menu on desktop, `tauri android` for Android |
| Song file compression | `flate2` (Rust) — raw deflate, no npm equivalent needed since it never runs in the frontend |
| Backend | `simple-notation-api` (separate repo, Laravel) over plain `fetch` — no HTTP plugin; base URL from `VITE_API_BASE_URL` |
| Build | Vite 7; Vitest for tests (frontend) + `cargo test` (Rust); ESLint (flat config) |

## Directory layout

```
src/
  lib/          Pure domain logic — no React, no Tauri. Fully unit-tested.
    music.ts        Data model, key/degree math, arrangement rendering
    song-file.ts    On-disk JSON shape: serialize + validating/normalizing
                     parser, plus thin async wrappers that invoke the Rust
                     .sn encode/decode commands (see below)
    pdf-export.ts   jsPDF layout on top of renderArrangement()
    html-export.ts  Self-contained HTML/CSS/JS sheet on top of
                     renderArrangement(), with inline key change and
                     preview-style scroll controls
    api.ts          Pure HTTP helpers: URL building, the ApiError type,
                     error-to-toast-text mapping. Unit-tested.
    api-client.ts   apiRequest() — the `fetch` transport for
                     simple-notation-api (see Backend API below)
    constants.ts    Shared limits, UI timing constants and preference keys
    metronome.ts    Pure BPM/tap-tempo math for the transport
  hooks/        Glue between the store, Tauri APIs and components
    use-song-actions.ts         Structure CRUD (sections/bars/beats/key/arrangement)
    use-song-file-io.ts         Save/open/export — most Tauri plugin calls live here
    use-open-external.ts        Opens a URL via the OS handler, not the app's webview
    use-unsaved-changes-guard.ts  Promise-based "save first?" dialog flow
    use-menu-events.ts          Native File-menu event wiring (subscribe once)
    use-metronome.ts            Web Audio metronome engine (transport)
    use-metronome-settings.ts   Persisted metronome volume/mute preferences
  store/        editor-store.ts — the single Zustand store
  components/
    chord-builder/  Editor UI (toolbar, section list/cards, picker sheet, preview)
    ui/             Generic primitives (button, dialogs, dropdown)
  styles/       Vendored shadcn Tailwind variants (the CLI is not a dependency)
src-tauri/      Rust shell: recents state, native menu (desktop-only), raw
                song-file read/write commands, config, capabilities
  build.rs      Also loads src-tauri/.env (gitignored) and bakes APP_MODE
                into the binary via `cargo:rustc-env`
  gen/android/  Generated Android project (committed; contains manual tweaks —
                see Android platform support)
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

The logical shape, defined in [src/lib/song-file.ts](src/lib/song-file.ts), is
a wrapped JSON document:

```json
{ "format": "number-notation-song", "version": 1,
  "title": "…", "tempo": 120, "style": "…", "structure": { …MusicStructure } }
```

`parseSongFile` also accepts a bare `MusicStructure` for backward
compatibility. Parsing is defensive: file-size limit, deep shape checks on
sections/bars, and normalization (never rejection) of scalar fields — tempo is
clamped to `TEMPO_MIN..TEMPO_MAX`, titles truncated, unknown keys fall back to
`"C"`, unknown chord qualities/accidentals are stripped, and arrangement ids
without a matching section are dropped. Structural failures throw with a
user-readable message that the open flow shows in a toast.

**What actually gets written to disk is not that JSON.** The `.sn` file is a
proprietary binary container so it isn't readable in a text editor and won't
auto-extract in a generic archive tool (gzip/zip have well-known magic bytes
that tools auto-detect; this format deliberately doesn't):

```
["SN1\0" magic] + [raw-deflate-compressed JSON]
```

This is **obfuscation, not encryption** — casual/generic-tool inspection is
the threat model, not a motivated reverse-engineer; there is no key. The whole
transform lives in plain TypeScript —
[`encodeSongFile`/`decodeSongFile`](src/lib/song-file.ts), built on the Web
Streams `CompressionStream`/`DecompressionStream` APIs (`"deflate-raw"`
format) — with no Tauri or Rust dependency, so it works identically on
desktop, Android, and a plain website. `serializeSongFile`/`parseSongFile`
(the JSON shape/validation layer) sit beside them in the same file, plain sync
functions.

An earlier version of this format XORed the deflated bytes with a key
(`SN_XOR_KEY`) baked into the compiled Rust binary at build time via
`src-tauri/.env`/`build.rs`. That step was removed: the key shipped in every
compiled binary (extractable with `strings`), so it added no real protection
over the magic-header + DEFLATE obfuscation alone, while costing a Rust
dependency that a future web build couldn't share. `.sn` files saved by that
earlier XOR'd format no longer decode — a deliberate breaking change made
when nothing depended on reading old files; see `src/lib/CLAUDE.md` if that
constraint ever needs revisiting.

`decodeSongFile` falls back through three formats, detected by magic bytes
rather than file extension, so any file opens regardless of its name:
1. Current format (`SN1\0` magic, raw DEFLATE).
2. An earlier plain-gzip `.sn` (shipped briefly before the custom format).
3. Legacy plain-text `.json` (pre-`.sn`).

Round-trip, magic-byte, and fallback coverage is in `song-file.test.ts`
(Vitest) — there's no Rust half of this format left to test.

## State management

One Zustand store ([src/store/editor-store.ts](src/store/editor-store.ts))
holds the draft: `title`, `tempo`, `style`, `structure`, `nextSectionId`,
`currentFilePath`, `savedSnapshot`, plus the undo/redo stacks `past`/`future`.
It is persisted to localStorage (`chord-editor-draft`), so an unsaved draft
survives restarts — the history stacks excepted, see below.

**Dirty tracking:** `savedSnapshot` is the serialized song as last saved or
opened. `isDirty` (in `use-song-file-io`) is simply
`serializeSongFile(current) !== savedSnapshot` — no flags to keep in sync. This
pays off for undo: rewinding to the saved state makes the draft read as clean
again with no extra bookkeeping.

All structure mutations go through `useSongActions`, which produces a new
`MusicStructure` on every change (immutably, so Zustand subscribers re-render
correctly). Section-level actions are grouped into one `SectionActions` object
so `SectionCard` takes a single prop instead of eight callbacks.

**Undo/redo** is layered on top of that immutability rather than beside it. The
four recording setters (`setTitle`, `setTempo`, `setStyle`, `setStructure`) push
the pre-change state onto `past` and clear `future`, using the pure transitions in
[src/lib/history.ts](src/lib/history.ts); `useEditorHistory` exposes
`undo`/`redo`/`canUndo`/`canRedo` to the component layer and owns the app's only
global keyboard shortcut. Because every mutation already funnels through
`setStructure`, `useSongActions` needed no changes at all.

Four decisions worth knowing, each with a rationale in
[src/store/CLAUDE.md](src/store/CLAUDE.md):

- Snapshots hold **references**, not clones — cheap thanks to structural sharing,
  but it makes "never mutate in place" a correctness requirement rather than a
  re-render nicety.
- `nextSectionId` is **excluded** from snapshots, so section ids stay monotonic and
  are never reused after an undo (lyric links reference bar and section ids).
- The stacks are **not persisted**. Besides re-serializing the whole history on
  every keystroke, a rehydrated snapshot would bypass the `merge` hook's
  `normalizeStructure` call — the one thing that keeps a stale on-disk shape out
  of the app.
- Free-text inputs must **not** write to the store per keystroke, or the browser's
  native undo inside them would push history entries instead of consuming them.
  `chord-builder/draft-input.tsx` is the shared commit-on-blur input.

## Metronome transport

`tempo` is the song's existing top-level BPM number (20–400, default 70); the
editor's tempo transport bar is its first UI, so saving/opening a song already
preserves it
— no schema change. The bar sits inside the sticky `EditorToolbar` and is visible
on both the Edit and Preview tabs; in the narrow layout it stays visible while the
click is playing even when the toolbar collapses.

- `src/lib/metronome.ts` — pure BPM parsing/clamping, seconds-per-beat,
  beats-per-bar and tap-tempo estimation (median interval). Tested.
- `src/hooks/use-metronome.ts` — Web Audio oscillator clicks scheduled against
  `AudioContext.currentTime` with a 25 ms lookahead; a rAF queue lights the
  current beat LED. The AudioContext is created/resumed inside the play click
  (plain-browser autoplay policy) and playback stops on `visibilitychange`.
  Playback state stays local to the transport, so the editor tree does not
  re-render on every beat.
- `src/hooks/use-metronome-settings.ts` — volume/mute in localStorage, not song
  data (no undo, dirty tracking or `resetDraft` participation).
- The downbeat uses a higher pitch ("tik", 1000 Hz) than the other beats
  ("tok", 700 Hz), but every beat has the same peak level — the accent is
  pitch-only, not loudness. The amber LED also marks the downbeat visually.
  Beats per bar follow `defaultTimeSig[0]`; per-bar signatures are not walked —
  this is a practice metronome, not arrangement playback.
- Tap tempo ends on a 2 s quiet gap and commits once, so a tap gesture is one
  undo step rather than one per tap. BPM text entry uses `DraftInput` for the same
  reason.

No dependency, CSP entry, Tauri capability or Rust change is needed: the clicks
are generated in-process by `OscillatorNode`s. A future sampled click would need
`media-src 'self' data: blob:` in both `csp` and `devCsp`.
`buildSongHtml` embeds a standalone copy of this scheduler (fixing the BPM and
`defaultTimeSig[0]` beats at export time, with an icon-only Play/Stop button
beside the header's Tempo readout + beat dots and no tap/volume controls) so an
exported HTML chart can click out the song's tempo offline without the editor.
PDF export has no audio.

## Rendering pipeline

`renderArrangement(structure)` in [src/lib/music.ts](src/lib/music.ts) is the
single source of truth for turning an arrangement into display strings
(chord labels per bar + a time-signature label only when it changes). Its
three consumers format the same data differently:

- `buildPreviewText` — plain text for the clipboard (`Name\n|| C G | Am ||`)
- `PreviewPanel` — same, but chords padded for column alignment
- `buildSongPdf` — Courier text wrapped at bar boundaries to the page width
- `buildSongHtml` — a standalone HTML page (inline CSS/JS) with the same
  modes, an interactive view-only key selector (with an icon-only Play button
  beside it that sounds that key's major tonic triad), preview-style scroll
  keys, and a self-contained Web Audio metronome at the song's BPM/time
  signature

Changing how bars render happens in exactly one place.

## File I/O and Tauri integration

All native calls live in [src/hooks/use-song-file-io.ts](src/hooks/use-song-file-io.ts):

- **Permission model:** the `fs:allow-*` permissions in
  [capabilities/default.json](src-tauri/capabilities/default.json) carry no
  scope entries, so `@tauri-apps/plugin-fs`'s `readFile`/`writeFile` only work
  on paths the **dialog plugin grants at pick time** — a path remembered
  across sessions (e.g. from Recents) has no such grant. This model is now
  Android-only in practice: desktop reads/writes bypass it entirely via the
  `read_song_file`/`write_song_file` Rust commands (`src-tauri/src/lib.rs`),
  which use plain `std::fs` and aren't subject to fs-plugin scope at all.
  Android still goes through the scoped fs plugin because its paths are
  `content://` URIs, which only the fs plugin's JNI bridge can resolve —
  `isAndroid()` (`src/lib/platform.ts`) is what `loadSongFromPath`/
  `writeSongTo` branch on.
- **Smart save:** `saveSong` writes silently to `currentFilePath` when known;
  if that write fails (e.g. a deleted file, or an expired Android `content://`
  grant), it clears the path and falls back to Save As.
- **Recents flow:** after save/open the frontend `invoke`s `add_recent_file`
  → Rust validates the path, updates `RecentFiles` state, persists
  `recents.json` in the app-config dir, and rebuilds the native menu →
  clicking a recent emits `menu-open-recent` back to the frontend, which routes
  it through the unsaved-changes guard into the same `loadSongFromPath` the
  Open… dialog uses.
- **Menu wiring:** `useMenuEvents` subscribes to the six `menu-*` events once
  and dispatches through a ref, so handlers always see fresh state without
  re-subscribing per render.
- **Unsaved-changes guard:** `withGuard(action)` resolves a promise from the
  dialog (`save` / `discard` / `cancel`); `save` runs the smart save and only
  proceeds if it succeeded.
- **`.sn` encode/decode:** `writeSongTo`/`loadSongFromPath` call
  `encodeSongFile`/`decodeSongFile` (async — they `invoke` the Rust
  compress/XOR commands) to get/from raw bytes, then move those bytes to/from
  disk via `read_song_file`/`write_song_file` (desktop) or
  `readFile`/`writeFile` (Android). See On-disk format above.

## Android platform support

Added via `tauri android init` (`src-tauri/gen/android/`, committed). A few
things only matter on mobile:

- **No native menu bar.** `tauri::menu`/`app.set_menu`/`on_menu_event` are
  gated behind `#[cfg(desktop)]` in `lib.rs` — Android/iOS have no equivalent
  UI surface, so the whole block (menu construction + event dispatch) is
  compiled out there. `RecentFiles` state and `recents.json` persistence stay
  cross-platform since they're plain file I/O with no menu dependency.
- **Toolbar parity:** because the File menu doesn't exist on mobile, every
  menu action (New, Open, Save, Export PDF, Export HTML)
  also has a toolbar button wired to the same handler, so nothing is menu-only.
- **Manual tweaks in `gen/android/`** (survive regeneration only if reapplied
  by hand):
  - `MainActivity.kt` — does **not** call `enableEdgeToEdge()`. The default
    Tauri template does, which draws the WebView under the status bar with
    nothing to compensate, pushing the toolbar flush against it.
  - `app/build.gradle.kts` — adds a `release` `signingConfig` that reads
    `gen/android/keystore.properties` (gitignored; created locally, never
    committed) for Play Store-ready signed builds.
- **Storage Access Framework quirks:** Android's file picker returns
  `content://` URIs, not paths. `@tauri-apps/plugin-fs` resolves these
  transparently for read/write, but a write grant on a previously-opened URI
  can still fail to persist across app restarts for some providers — this is
  exactly what the smart-save fallback above handles.
- **Vendored `tauri-plugin-dialog` fork** (`src-tauri/vendor/tauri-plugin-dialog/`,
  wired via `[patch.crates-io]` in `Cargo.toml`): upstream's Android
  `showFilePicker` used `Intent.ACTION_GET_CONTENT`, which only ever grants
  **read** access to the picked `content://` URI — every subsequent Save to a
  file opened this way failed immediately and silently fell back to Save As
  (not a session-expiry issue, the write grant never existed). The fork's
  `DialogPlugin.kt` switches to `ACTION_OPEN_DOCUMENT` with
  `FLAG_GRANT_WRITE_URI_PERMISSION`/`FLAG_GRANT_PERSISTABLE_URI_PERMISSION`,
  and calls `takePersistableUriPermission` on the result, so Save-after-Open
  works silently on Android like it already does on desktop. `gen/android/tauri.settings.gradle`
  is autogenerated from Cargo's dependency graph on every `tauri android
  dev`/`build`, so it picks up the vendored path automatically — no manual
  `gen/android/` edit needed for this one, unlike the two above.

## Backend API

The app talks to `simple-notation-api` (a separate repo: Laravel, run locally
via Laravel Sail, with a Filament admin dashboard over the data these
endpoints write). `docs/backend-api-endpoints.md` has the request/response
shape for all five endpoints — feedback, donation methods, donation
confirmation, version check, contact us — and all five are now wired up, each
behind its own hook in `src/hooks/` (see that directory's CLAUDE.md for the
three hook contracts they split into: a user-initiated submission that toasts
on failure, silent background housekeeping that doesn't, and a fetch with no
local fallback that surfaces loading/error state instead).

A sixth endpoint, `POST /api/export-log`, used to record export events this
same way; it's been replaced by client-side GA4 tracking (`src/lib/
analytics.ts`, `use-export-tracking.ts`) — see "Google Analytics (export
tracking)" below and root `CLAUDE.md`.

- **`src/lib/api.ts`** is pure: `normalizeBaseUrl`, `joinApiUrl`,
  `describeErrorBody`, `apiErrorToMessage`, the `ApiError` class and its
  `ApiErrorKind` union (`not-configured` | `network` | `timeout` | `http` |
  `malformed`). All of it is unit-tested in `api.test.ts`.
- **`src/lib/api-client.ts`** is the transport: `apiRequest<T>(path, options)`.
  It is deliberately untested, same reasoning as `song-file.ts`'s old Rust
  `invoke` wrappers before the `.sn` codec moved to plain TypeScript —
  everything decidable without a network was pushed into `api.ts`.
- **Plain `fetch`, not `@tauri-apps/plugin-http`.** The app ships as a desktop
  webview, an Android webview *and* a plain website; `fetch` is the one code
  path all three share, and it needs no capability or Rust dependency. The cost
  is that both the backend's CORS policy and the CSP `connect-src` have to allow
  the app's origin.
- **The base URL is `VITE_API_BASE_URL`**, read once at module load. It follows
  the same build-time-config idea as `APP_MODE` but through a *different*
  mechanism: it lives in the **repo-root** `.env` (see `.env.example`) and
  Vite bakes it into the JS bundle, whereas `APP_MODE` lives in
  `src-tauri/.env` and `build.rs` bakes it into the Rust binary. It is visible
  in the shipped bundle, so it must never hold a secret.
  Unset ⇒ every request fails as `ApiError("not-configured")` rather than
  hitting a path relative to the webview's own origin.
- **The backend's CORS allows every origin this app runs from.** The app's
  origins are `tauri://localhost` (macOS/Linux), `http://tauri.localhost`
  (Windows/Android) and `http://localhost:1420` under `npm run dev`, plus
  `FRONTEND_URL` for a deployed website — `simple-notation-api`'s
  `config/cors.php` lists all four.
- **None of the five endpoints need auth** — they're deliberately
  unauthenticated (each rate-limited instead; see `docs/backend-api-endpoints.md`'s
  shared conventions). `apiRequest` sends no credentials and exposes a
  `headers` option for whenever an authenticated endpoint does arrive; bearer
  tokens, not cookies, would be the seam to use — a `tauri://` origin can't
  reliably rely on cross-site cookies.

## Google Analytics (export tracking)

Which export format and preview mode a user picks in the export-format dialog
is tracked with a client-side GA4 event, `gtag('event', 'export', {export_type,
preview_type})`, instead of a backend endpoint — this is the one piece of
analytics that talks to a third party rather than `simple-notation-api`.
`export_type` is `pdf` / `html` / `copy` / `share-html`.

- **`src/lib/analytics.ts`** owns the whole mechanism: `GA_MEASUREMENT_ID`/
  `isGaConfigured()` (read from `VITE_GA_MEASUREMENT_ID`, empty ⇒ disabled),
  `ensureGtagLoaded()` (lazily injects the `gtag.js` `<script>` tag and defines
  `window.dataLayer`/`window.gtag` the first time it's needed, not on every
  app load), and `trackExport()`. Like `api-client.ts`, it's a transport
  wrapper rather than pure logic and is deliberately untested — script
  injection and `window.gtag` need a real browser.
- **`use-export-tracking.ts`** (`src/hooks/`) is the thin hook wrapper
  `editor-page.tsx` actually calls, right after `useExportFormatPrompt`'s
  dialog resolves — same call site the old `useExportLog`/`/api/export-log`
  call used, just swapped for `trackExport`.
- **Failures are silent**, matching the "invisible background housekeeping"
  contract other analytics-style hooks follow (`src/hooks/CLAUDE.md`): GA
  blocked by an ad blocker, no measurement id configured, or a non-browser
  environment all just no-op rather than surfacing anything to the user.
- **CSP.** `gtag.js` is loaded from `https://www.googletagmanager.com`
  (`script-src`) and reports to `https://www.google-analytics.com`/
  `https://*.google-analytics.com` (`connect-src`) — both hosts are added to
  **both** `csp` and `devCsp` in `tauri.conf.json`, the same "changing one
  means changing the other" relationship `VITE_API_BASE_URL`/`connect-src`
  already has (see Security below), just for `VITE_GA_MEASUREMENT_ID`
  instead.

## Security

- **CSP** ([tauri.conf.json](src-tauri/tauri.conf.json)): `default-src 'self'`
  with `style-src 'unsafe-inline'` (required by dnd-kit/Base UI inline style
  *attributes*) and `connect-src ipc: http://ipc.localhost` for Tauri IPC.
  `devCsp` additionally allows the Vite dev server for HMR and the local backend
  on `http://localhost` (the Laravel Sail default). Both CSPs also allow the
  Laravel Cloud API hosts — the production host
  (`https://simple-notation-api-production-zltqqu.laravel.cloud`) that the
  repo-root `.env` currently sets `VITE_API_BASE_URL` to, plus the dev host
  (`https://simple-notation-api-develop-inu5mr.laravel.cloud`) for local
  overrides. A build against any other host needs that host added to `csp`
  (see below).
  Tauri auto-nonces its injected init scripts — don't set
  `dangerousDisableAssetCspModification`.
  - **`connect-src` is the *only* thing bounding outbound requests**, since the
    app calls the backend with plain `fetch` rather than an HTTP plugin (see
    Backend API below). A host reachable at runtime has to be listed here by
    hand: the CSP is static JSON and `VITE_API_BASE_URL` is a build-time env
    var, so neither can be derived from the other — **changing one means
    changing the other**. Both `csp` and `devCsp` currently carry the Laravel
    Cloud dev API host (`https://simple-notation-api-develop-inu5mr.laravel.cloud`,
    the host the repo-root `.env` points `VITE_API_BASE_URL` at); a build aimed
    at any other host must add that host to `csp` or fail with a `connect-src`
    refusal in the console — the intended loud failure rather than a silent one.
    Both hosts currently listed are the production
    (`https://simple-notation-api-production-zltqqu.laravel.cloud`, the one in
    the repo-root `.env`) and dev (`https://simple-notation-api-develop-inu5mr.laravel.cloud`)
    Laravel Cloud APIs.
  - **`img-src` bounds remote images.** `SupportPage` renders the
    admin-managed donation QR codes straight from `qrUrl` as an `<img src>`,
    and those objects live on Cloudflare R2. The production
    `GET /api/donation-methods` currently returns QR URLs on
    `https://pub-ef242f54b3fb4f41b3b84e792a31a3b2.r2.dev`; the older
    `https://pub-09e77772218042148d0c6c2217941b38.r2.dev` bucket is kept in the
    allowlist too. Both are in `img-src` in `csp` and `devCsp`. Any future
    bucket change must be added there by hand and the app rebuilt, or the image
    fails silently and degrades to `QrCard`'s placeholder icon (there is no
    toast or console-independent signal for it).
  - **`'unsafe-inline'` buys nothing for injected `<style>` elements in a
    bundled app, and the difference is invisible in dev.** `tauri build` nonces
    every `<style>` in `index.html` (the anti-flash background block) and adds
    that `'nonce-…'` to `style-src`; a nonce makes `'unsafe-inline'` inert for
    elements, so a library that ships its CSS via
    `document.createElement("style")` gets silently dropped — while `tauri dev`,
    which serves Vite's un-rewritten HTML, looks fine. Import such a library's
    stylesheet instead so Vite bundles it (`main.tsx` does this for
    `sonner/dist/styles.css`; without it every toast lays out just below the
    page and is unreachable under `body { overflow: hidden }`). See
    `src/components/ui/CLAUDE.md`.
- **Capabilities** are minimal: dialog, dialog-scoped fs read/write, clipboard
  write, opener, and `sharekit:default` for the native share sheet. No shell
  and no HTTP *plugin* — networking is the webview's
  own `fetch`, which needs no capability and no Rust dependency, and is bounded
  by `connect-src` above instead of by an allowlist in
  `capabilities/default.json`.
- **Input validation** is layered: `parseSongFile` sanitizes anything read
  from disk before it reaches the store; the `add_recent_file` command
  re-validates its argument in Rust (it is callable by any frontend code).
- **Signing secrets** (`keystore.properties`, `*.jks`) are gitignored at the
  repo root and in `gen/android/`.
- **`.sn` obfuscation is not encryption.** There is no key at all — the
  custom magic header plus raw DEFLATE already defeats generic-tool
  auto-recognition and keeps the bytes unreadable in a text editor, which was
  the entire threat model. (An earlier version XORed the deflated bytes with
  a key baked into the compiled binary; it was removed because the key
  shipped with every install and so added no real protection a determined
  reverse-engineer couldn't strip in seconds, while adding a Rust dependency
  the codec no longer needs.) If genuine secrecy is ever needed, that
  requires user-supplied password-based encryption instead (a deliberate,
  discussed-and-deferred tradeoff — real encryption means a forgotten
  password permanently loses the file, which doesn't fit a casual
  song-notation format).

## Testing & tooling

- `npm test` — Vitest over `src/lib` (music rendering, file parsing, the
  metronome's BPM/tap math in `metronome.test.ts`, and the `.sn` codec's
  encode/decode round-trip + legacy-format fallbacks in `song-file.test.ts`).
  The `buildPreviewText` golden test locks the exact preview format; extend it
  when the format intentionally changes.
- `npm run lint` — ESLint flat config (ts-eslint + react-hooks).
- `npm run typecheck` / `npm run build` — strict TS.
- Rust: `cargo check` / `cargo clippy` in `src-tauri/`. No Rust unit tests
  remain — `read_song_file`/`write_song_file`/`add_recent_file` are thin
  enough not to warrant them, and the `.sn` codec they used to cover moved to
  TypeScript.

## Conventions & future work

- Add new chord qualities in `music.ts` (`Quality`, `QUALITY_SUFFIX`,
  `QUALITY_LABEL`, `QUALITIES`) — the picker and parser pick them up
  automatically.
- Keep `PANEL_CLOSE_ANIMATION_MS` in sync with the `duration-[180ms]` classes
  in `chord-picker-sheet.tsx`.
- The metronome transport lives in the sticky `EditorToolbar`; its split-mode
  row height is part of `--editor-chrome-h` (keep that measurement in sync).
- Known limitation: recent-file entries can outlive their fs grant on
  Android; the save/open fallbacks handle this gracefully.
