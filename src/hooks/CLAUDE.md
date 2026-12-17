# CLAUDE.md — src/hooks

Glue between `store/editor-store.ts`, `lib/`, and Tauri. See the repo root
`CLAUDE.md` for the overall layering rule: **this is the only directory allowed
to call Tauri (`invoke`, `@tauri-apps/plugin-*`) or read/write the store's raw
setters.** Components consume these hooks and never reach past them.

> **When adding new hooks or changing the Tauri boundary, update this file** — it
> defines the contract between platform calls and the component layer.

**The Tauri boundary is not the network boundary.** The rule below that "new
native calls belong in `use-song-file-io.ts`" is about `invoke` and
`@tauri-apps/plugin-*` only. Backend HTTP goes through `apiRequest()` in
`src/lib/api-client.ts` — plain `fetch`, which is not a Tauri API and so isn't
covered by that rule. Each endpoint gets its own hook here (one hook per job,
as below), never bolted onto `use-song-file-io.ts`.

## The five network hooks: three contracts, not one

All five wrap `apiRequest()`/`apiErrorToMessage()` and none of them ever throw
to their caller, but they split into three shapes depending on whether the
caller *asked* for the request and whether there's fallback content to lean on:

- **A user-initiated submission** (`use-feedback.ts`, `use-donation.ts`)
  follows the original contract: `try`/`catch` inside, `toast.error(apiErrorToMessage(err))`
  on failure, return a boolean, so the page only has to branch on the result
  to decide whether to reset its form. `use-donation.ts` differs from
  `use-feedback.ts` only in the request body — `buildDonationFormData`
  (`lib/api.ts`) turns the payload into a `FormData` for the screenshot,
  which `apiRequest` sends as-is rather than JSON-encoding (see that
  function's doc comment in `lib/api-client.ts`).
- **Invisible background housekeeping the user never asked for**
  (`use-version-check.ts`, `use-contact.ts`) does the opposite on failure:
  swallow it silently, no toast. An offline version check or a contact-info
  fetch that never loads are not failures the user should be interrupted
  about — both fetch once on mount and return `null` until (if ever)
  something arrives, same as `use-song-file-io.ts`'s `isDevMode` tolerating a
  brief `false` before its own mount-effect `invoke` resolves. Don't copy the
  toast-on-failure half of the submission contract onto a hook in this group.
  `use-export-tracking.ts` (below) follows this same silent-failure
  *philosophy* but isn't one of the five — it doesn't call `apiRequest` at all.
- **A fetch the page has no fallback for** (`use-donation-methods.ts`) is
  the third shape: unlike `use-contact.ts`, there's no hardcoded content left
  to degrade to (the whole point of the endpoint is that the method list no
  longer lives in the frontend), so this one exposes `{ methods, loading,
  error }` instead of either toasting or silently returning `null` — the page
  needs to tell "still loading" apart from "nothing to show" apart from
  "couldn't reach the server" to render the right one of three states.

`use-version-check.ts` and `use-contact.ts` are consumed from `App.tsx`/
`AboutPage` respectively, not from a page in the `use-song-file-io.ts`
sense — see their own doc comments for why (once per app session vs.
graceful-degradation fallback to placeholder content). `use-donation-methods.ts`
is consumed by `SupportPage`, which also owns picking a default selection
once the list arrives (see that page's doc comment) — that selection logic
isn't part of the hook itself.

## `use-export-tracking.ts`: analytics, but not one of the network hooks

Fires a GA4 `gtag('event', 'export', …)` via `trackExport()` (`src/lib/
analytics.ts`) — it replaced an earlier sixth network hook, `use-export-log.ts`,
which posted the same event shape to `POST /api/export-log` on the backend
(see root `CLAUDE.md` and `docs/backend-api-endpoints.md` for why the switch).
It's still called from the exact same spot, `editor-page.tsx`'s
`requestExportPdf`/`requestCopyText` right after the format-prompt dialog
resolves (an `ExportAction`/`PreviewMode` pair), not from inside
`use-song-file-io.ts`, which stays Tauri-file-focused. It's kept as its own
hook — same "not pure, not Tauri either" justification as `use-media-query.ts`
— purely so the component layer never reaches into `lib/` directly; the hook
itself is a one-line pass-through, since `trackExport` already swallows every
failure silently (GA blocked, no measurement id configured, non-browser
environment). `src/lib/analytics.ts` owns the `gtag.js` bootstrap and the
`VITE_GA_MEASUREMENT_ID` env var; the CSP allowances it needs are in root
`CLAUDE.md`.

## `use-editor-view-tracking.ts`: GA4 for the two toggles Enhanced Measurement can't see

Exposes `{ trackTabView, trackPreviewModeView }`, thin pass-throughs over
`trackTabView`/`trackPreviewModeView` (`src/lib/analytics.ts`) — same
one-line-wrapper shape and "not pure, not Tauri either" justification as
`use-export-tracking.ts` above. `editor-page.tsx` calls these from two local
wrapper functions, `changeStructureTab`/`changePreviewMode`, which pair the
tracking call with the actual `setStructureTab`/`setPreviewMode` state update
at every call site that changes either one (the Chord/Lyrics folder-tab
strip, `LyricsList`'s `onGoToEdit`, and `PreviewPanel`'s `onModeChange`) —
see `src/components/chord-builder/CLAUDE.md`'s `structureTab`/`previewMode`
section. Unlike `use-export-tracking.ts`, this exists specifically because
GA4's automatic tracking (Enhanced Measurement, see `analytics.ts`'s doc
comment) only sees route changes — both of these are local component state
inside `EditorPage`, never touching the URL, so GA has no way to observe them
on its own.

## The hook roster — don't blur their jobs

- `use-song-actions.ts` — structure CRUD (sections/bars/beats/key/arrangement/lyrics).
  Pure store glue, zero Tauri. Contains **no** undo/redo code: every mutation here
  reaches `setStructure`, and that setter is what records history (see
  `store/CLAUDE.md`). `updateBeat` also owns the editor's **auto-appended trailing
  bar**: writing a real chord (`chord.note !== "-"`) into a section's *final* bar
  appends a blank bar via `withAppendedEmptyBar` (`lib/music.ts`) in the same
  `updateData` patch, so the chord edit and the new bar are one undo step. It
  deliberately does nothing when the edited bar already has a blank bar after it
  (it isn't final) or when the write is a rest (clearing a beat shouldn't grow
  the section) — keep both bail-outs if you touch it.
- `use-editor-history.ts` — undo/redo. Exposes `{undo, redo, canUndo, canRedo}`
  over the store's `past`/`future`, and owns the app's *only* global keyboard
  shortcut (see below). No Tauri.
- `use-song-file-io.ts` — imports `@tauri-apps/plugin-dialog`, `plugin-fs`,
  `plugin-clipboard-manager`, and `@tauri-apps/api/core`'s `invoke` directly.
  New native file/dialog/clipboard calls belong here, not scattered elsewhere.
  Besides the save/open/export flows, it also exposes
  `getRecentFiles`/`clearRecentFiles` (thin wrappers around the
  `get_recent_files`/`clear_recent_files` Rust commands) and `readSongTitle`
  (reads a path's bytes via the shared internal `readSongBytes` helper — the
  same `isAndroid()`-branching read `loadSongFromPath` uses — then decodes
  just the title, without touching the editor draft) for the Recent Songs
  page. `migrateLegacySongs` (dev-mode only, see below) is the other
  batch/multi-file operation here: a multi-select `open()` picker, then for
  each path a decode-via-`legacy-sn-migration.ts`/re-encode-via-`encodeSongFile`/
  write-back-to-the-same-path loop — it never touches the editor store, since
  it's a standalone file-system operation, not a "load this song" one. It also
  returns the recurring support prompt's `supportPromptOpen`/
  `dismissSupportPrompt` (via `use-support-prompt.ts` below), and calls its
  `recordSave` from `writeSongTo`/`downloadSongFile` — i.e. only after a real
  write, never on a cancelled Save As.
- `use-support-prompt.ts` — `{ promptOpen, recordSave, dismissPrompt }`
  for the recurring "support Simple Notation" dialog, backed by one
  `localStorage` key (`chord-support-prompt`, `{ version, saveCount, triggerAt }`)
  and the pure progression in `lib/support-prompt.ts`. Each cycle opens the
  prompt on a random save between 10 and 20; the cycle stays pending from that
  save onward and reopens on mount until the user explicitly acknowledges it.
  `dismissPrompt` is that acknowledgment and starts the next cycle (count 0,
  fresh random trigger), so the prompt recurs every 10–20 saves. The dialog
  deliberately ignores Escape/backdrop close, so a cycle can't be consumed
  before it's read. Stored records are versioned (`version: 3`); older v1/v2
  records keep their count/trigger but lose the automatic `shown` flag, so an
  already-earned prompt opens once on the next mount. Same
  non-song-data reasoning as `use-metronome-settings.ts` below — no undo,
  dirty tracking or `resetDraft` participation. Consumed through
  `useSongFileIo`; `EditorPage` renders `support-prompt-dialog.tsx` from it.
- `use-open-external.ts` — `useOpenExternal()` returns one async function,
  `openExternal(url)`, that opens a URL (`https://…`, `mailto:`, `tel:`) in
  the OS's default handler via `@tauri-apps/plugin-opener`'s `openUrl`, or
  `window.open(url, "_blank", "noopener,noreferrer")` when `!isTauri()`. This
  is the one deliberate exception to "new native calls belong in
  `use-song-file-io.ts`" above — same "one hook per job" reasoning that gives
  backend HTTP its own hook once wired up, not because Tauri plugin calls are
  otherwise expected to spread across files. **Why it exists:** a plain
  `<a href="https://…">` inside the Tauri webview doesn't do what it does in
  a browser tab — the webview only knows how to render the app's own origin,
  so the navigation either gets silently blocked or replaces the whole app
  with a blank page (this is what broke `AboutPage`'s Contact Us links before
  this hook existed — see `src/pages/CLAUDE.md`). Any future external link
  (a changelog URL, a store listing, etc.) should route through this hook
  rather than a bare `<a href>`, in Tauri or not.
- `use-download-banner.ts` — `{ bannerDismissed, dismissBanner }` for the
  under-header "Get the App" banner, backed by
  `DOWNLOAD_BANNER_DISMISSED_STORAGE_KEY` (`"1"` once dismissed). Same
  non-song-data, own-`localStorage`-key pattern as `use-notation-style.ts`:
  seeded synchronously at mount so a returning browser visitor never sees
  the banner flash, no undo/dirty/`resetDraft` participation. Owned by
  `App.tsx` (session-long), which also gates the banner itself on
  `!isTauri()` — this hook only tracks dismissal, not visibility.
- `use-copy-to-clipboard.ts` — `useCopyToClipboard()` returns one async
  function, `copyToClipboard(text, label?)`, that writes `text` to the
  system clipboard and toasts `label` (default `"Copied"`) on success or the
  error on failure. Same `isTauri()` split as `use-open-external.ts` right
  above — `@tauri-apps/plugin-clipboard-manager`'s `writeText` when
  `isTauri()`, else `navigator.clipboard.writeText` — and carved out as its
  own hook for the same "one hook per job" reason: `use-song-file-io.ts`'s
  `copyPreviewText` (the "Copy text" preview export) calls the same plugin's
  `writeText` behind the identical split, but that hook is song-draft-focused,
  so unrelated UI (currently `AboutPage`'s per-contact-method copy buttons)
  gets its own hook instead of pulling in that one's file-I/O surface. Keep
  the two splits in sync if either changes — `copyPreviewText` used to call
  `writeText` unconditionally (no browser fallback, so "Copy text" silently
  failed with a raw Tauri error outside the webview) before it was brought in
  line with this hook.
- `use-qr-download.ts` — `useQrDownload()` returns one async function,
  `downloadQr(url, filename)`, used by `SupportPage`'s QR download button
  (and the QR viewer). Fetches the backend's CORS-enabled proxy URL, then
  saves: in Tauri (desktop + Android) through the native Save dialog
  (`@tauri-apps/plugin-dialog` `save`) and `writeFile`, because blob
  `<a download>` does nothing inside the Android WebView; in a plain browser
  through a blob URL + `<a download>`. Toasts success/failure, and a
  cancelled Save dialog is silent. Another deliberate "one hook per job"
  exception to the `use-song-file-io.ts` rule, same as `use-open-external.ts`
  and `use-copy-to-clipboard.ts` above.
- `use-menu-events.ts` — subscribes to every `menu-*` event emitted from
  Rust, once, for the lifetime of the app.
- `use-unsaved-changes-guard.ts` / `use-export-format-prompt.ts` — promise-based
  "ask the user, then continue" plumbing for a dialog the *caller* renders.
  `ExportAction` is `"pdf" | "copy" | "html"` so
  PDF/HTML export and copy all reuse the same four-mode picker (and
  `saveHtml` uses the same `isTauri()` fallback as `savePdf`).
- `use-song-file-io.ts` also exports `shareHtml(mode)`:
  - Native share on Tauri Android (plus Windows/macOS via
    `tauri-plugin-sharekit`, capability `sharekit:default`): the export bytes
    are written to the app cache dir's `share-source/` subdirectory by Rust
    (`write_share_file`, plain basename + `.pdf`/`.html` only, 10 MB cap), then
    `invoke("plugin:sharekit|share_file", { url, mimeType, title })` opens the
    OS share sheet. Android's share sheet uses the existing FileProvider
    (`res/xml/file_paths.xml`'s `<cache-path path="."/>`). The subdirectory is
    deliberate: sharekit copies the source to `activity.cacheDir/<basename>`,
    so keeping the source out of the cache root prevents the copy from
    truncating itself into a 0-byte file that share targets reject.
  - Plain browsers use the Web Share API with a `File` when
    `navigator.canShare({ files })` allows it.
  - Tauri Linux / browsers without file sharing (including share failures)
    fall back to `savePdf`/`saveHtml` with a "saving the file instead" toast.
  - Cancelling the share sheet is silent; other native errors toast.
- `use-scroll-collapse.ts` — `useScrollCollapse({enabled})` returns whether the
  toolbar should be in its compact form. Reads scroll position from
  `#app-scroll-root` (the `id` on `App.tsx`'s root div), not `window` — see the
  "Collapsing on scroll" note below. No Tauri.
- `use-media-query.ts` — `useMediaQuery(query)` wraps `window.matchMedia`, seeded
  synchronously so there's no flash on first paint; `useIsSplitLayout()` is the
  one call site the editor actually needs (see
  `src/components/chord-builder/CLAUDE.md`). No Tauri involved — it lives here
  because it's not pure, not because it touches native APIs.
- `use-metronome.ts` — the Web Audio metronome engine: lazily creates an
  `AudioContext` inside the play click (plain-browser autoplay policy), schedules
  oscillator clicks against `currentTime` with a 25 ms lookahead, and pumps the
  audio clock into a `currentBeat` index for the LEDs. It is called by
  `chord-builder/metronome-bar.tsx`, **not** `EditorPage` — `currentBeat` changes up
  to ~7 times/s, and lifting it to the page hub would re-render every section/bar.
  Ephemeral playback state only; the song tempo stays in `editor-store.ts`. No
  Tauri. Like `api-client.ts`, the scheduler/AudioContext half is untested by
  design; the deterministic math is `lib/metronome.ts`.
- `use-key-preview.ts` — one-shot "hear the key" piano chord. `useKeyPreview()`
  returns `previewKey(key)`, which synthesizes the key's major tonic triad (pitch
  math in `lib/key-preview.ts`) on a lazily created `AudioContext` — created
  inside the first key-change event to satisfy the plain-browser autoplay policy,
  same as `use-metronome.ts`. It fades a retriggered chord out rather than piling
  chords up, no-ops for "Number" mode, and closes the context on unmount.
  `EditorPage` owns the hook and passes `previewKey(song.key)` down to the
  toolbar as `onPreviewKey` — the speaker key beside the Key picker is the only
  trigger; selecting a key or transposing never plays it. Browser-only and
  untested by design, like the metronome scheduler.
- `use-metronome-settings.ts` — `{ volume, muted, setVolume, setMuted, toggleMuted }`
  backed by two `localStorage` keys (`chord-metronome-volume`/
  `chord-metronome-muted`). Same non-song-data reasoning as `use-notation-style.ts`;
  it must not participate in undo, dirty tracking or `resetDraft`. Consumed by
  `EditorPage` (passes volume/muted to the transport and wires the mute key) and
  `SettingsPage` (volume slider).
- `use-notation-style.ts` — `useNotationStyle()` returns `{ notationStyle,
  setNotationStyle }` for the "dash vs slash" rest-notation preference, backed
  by `localStorage` directly (not the store, not Tauri) — same non-Tauri
  justification as `use-media-query.ts`. It's a global UI preference, not song
  data, so it deliberately doesn't live in `editor-store.ts` (see that store's
  CLAUDE.md): it must not participate in undo history, `serializeSongFile`/
  dirty tracking, or `resetDraft()`'s "New Song" reset. A plain `useState`
  seeded from `localStorage` at mount is enough — `SettingsPage` and
  `EditorPage` are separate routes that fully unmount/remount on navigation
  (`src/pages/CLAUDE.md`), so there's no scenario where the value changes
  while a reader stays mounted and needs live cross-component sync. Consumed
  directly by `SettingsPage` (reads+writes), `src/pages/editor-page.tsx`
  (passes `notationStyle` down to `PreviewPanel`), and `useSongFileIo` itself
  (threads it into `buildSongPdf`/`buildPreviewText` for PDF export and
  clipboard copy).
- `use-chord-tab-default.ts` — `useChordTabDefault()` returns
  `{ defaultChordTab, setDefaultChordTab }` for which tab the chord picker
  sheet opens on (`"common"` — the default — or `"advanced"`), backed by
  `CHORD_TAB_STORAGE_KEY`. Same non-Tauri, non-song-data shape and per-mount
  `useState` reasoning as `use-notation-style.ts` above. The `ChordTab` type
  is exported from here rather than from the sheet because both `SettingsPage`
  and `chord-picker-sheet.tsx` need it; a component may import that type (the
  same way `section-list.tsx` imports `SectionActions`), but only a page reads
  or writes the preference. Consumed by `SettingsPage` (reads+writes) and
  `EditorPage` (reads, then threads `defaultChordTab` through
  `SectionList`/`SectionCard` into `ChordPickerSheet`, keeping the sheet
  presentational).
- `use-preview-font-size.ts` — `usePreviewFontSize()` returns `{ fontSize,
  setFontSize }` for the on-screen preview's text-size preference (`'base' |
  'lg' | 'xl' | '2xl'`), same `localStorage`-backed, non-Tauri,
  unmount-on-route-change shape as `use-notation-style.ts` immediately above
  (same reasoning — read that entry first). `PreviewFontSize` itself is
  declared in `@/lib/music`, not here — this file just re-exports it — because
  `pdf-export.ts` (`src/lib/`) needs the type too, once PDF export started
  scaling with this preference, and `lib` may not import from `hooks` (root
  `CLAUDE.md`'s layering rule); only the runtime `VALID_SIZES` validation
  array stays local to this hook. Consumed by `SettingsPage` (reads+writes),
  `src/pages/editor-page.tsx` (passes `fontSize` down to `PreviewPanel`, which
  maps it to Tailwind size classes via the `FONT_SIZE_CLASSES` table in that
  file — see `src/components/chord-builder/CLAUDE.md`), and `useSongFileIo`
  itself (threads it into `buildSongPdf` — see `src/lib/CLAUDE.md` — but *not*
  `buildPreviewText`, since clipboard copy has no font to scale).
- `use-recent-songs.ts` — owns the Recent Songs page's data: fetches the
  recent-path list from `fileIo.getRecentFiles()` on mount, then fetches each
  entry's title independently via `fileIo.readSongTitle()` (not `Promise.all` —
  one moved/deleted/corrupt file must not block the rest of the list from
  rendering). Takes the `useSongFileIo()` return value as a parameter rather
  than calling `invoke` itself, so the Tauri-boundary rule above still holds —
  it composes on top of `use-song-file-io.ts` instead of duplicating its native
  calls. Reads through a ref to the latest `fileIo` (same shape as
  `use-menu-events.ts`'s `handlersRef`) so the fetch effect only runs once
  per mount (`[]` deps), not on `fileIo`'s unmemoized function identities.
  Each entry carries `fileName`/`location` from `lib/recent-files.ts`'s
  `describeRecentFile` — on Android the stored path is a SAF `content://`
  URI with no filesystem path behind it, so `fileName` can be null and
  `location` is a provider label ("Downloads", "Internal storage › Download");
  the page renders those, never the raw stored path.
  There's no `open` parameter — `src/pages/recent-songs-page.tsx` mounting
  this hook at all *is* "the page is open," per `src/pages/CLAUDE.md`.
- `use-feedback.ts` / `use-donation.ts` / `use-donation-methods.ts` /
  `use-version-check.ts` / `use-contact.ts` — the five network hooks. See
  "The five network hooks: three contracts, not one" above rather than
  duplicating their contracts here; consumed by `FeedbackPage`, `SupportPage`
  (both `use-donation.ts` and `use-donation-methods.ts`), `App.tsx`, and
  `AboutPage` respectively.
- `use-export-tracking.ts` — GA4 export-event tracking, not a network hook
  (see its own section above). Consumed by `editor-page.tsx`.
- `use-editor-view-tracking.ts` — GA4 tracking for the Chord/Lyrics tab and
  Preview mode toggles (see its own section above). Consumed by
  `editor-page.tsx`.

## Collapsing on scroll: `#app-scroll-root`, not `window`

`use-scroll-collapse.ts` can't listen on `window` for scroll events — `html`/
`body` are pinned `h-full overflow-hidden` (root CLAUDE.md's "document itself
never scrolls" note), so `App.tsx`'s root div is the only element that ever
scrolls, and it carries `id="app-scroll-root"` specifically so this hook can
find it. If you add another scroll-driven feature, look it up the same way
rather than adding a second id or reaching for `window.scrollY`.

The hook tracks direction with a `TOP_THRESHOLD_PX`/`MIN_DELTA_PX` pair rather
than a bare "did scrollTop increase" check: without the top threshold, the
toolbar would collapse on the first pixel of scroll before there's anything
below it to see; without the delta minimum, trackpad/touch jitter while
stationary would flicker it.

**It also has to ignore the scroll it causes itself.** Collapsing shortens the
toolbar, which shortens the scrollable content, and Chromium's scroll anchoring
then moves `scrollTop` by that same ~76px to hold the content visually still —
firing a scroll event nobody asked for. Read as user input, that looks like an
upward scroll of a whole toolbar's height, so the hook expands again, which
re-grows the content, re-anchors, and fights itself: a fast flick (i.e. *any*
touch scroll, where momentum arrives as one big delta) ended up expanded with a
layout jolt, while a slow wheel scroll kept feeding positive deltas over the top
of it — which is why this only ever showed up on a phone. The guard is to
compare `container.scrollHeight` against the previous event's: if it changed, the
event is at least partly self-inflicted, so re-baseline `lastY` and decide
nothing. Don't "simplify" that away; a plain delta check is wrong here.
Unrelated height changes (a tab switch, adding a section) land in the same
branch, where skipping one direction check is invisible.

`src/pages/editor-page.tsx` gates `enabled` on
`!isSplit` — the desktop split layout never collapses, both because it has
room and because `--editor-chrome-h` (globals.css) is measured assuming the
toolbar's split-mode shape is fixed.

## `use-editor-history.ts` is the one hook with two jobs, on purpose

It's both a state accessor and a `window` `keydown` listener. That reads against
"eight hooks, eight jobs," and the justification is that the two can't be used
apart — any consumer of the accessor wants the shortcut, so splitting them would
produce two hooks that must always be called together. (`use-media-query.ts` sets
the precedent for a hook living here for non-Tauri reasons.)

Four bail-out conditions, each load-bearing:

- **The event target is an `<input>`/`<textarea>`/`contenteditable`** — the
  focused field's own native undo handles it. This is only safe because *every*
  free-text field in the app keeps a local draft and writes to the store on blur
  (`components/chord-builder/draft-input.tsx`). A store-backed input that wrote
  on every keystroke would break this: the browser's undo fires an `input` event,
  so `onChange` would run and *push a new history entry* — Ctrl+Z in the field
  would grow the stack instead of shrinking it. Don't reintroduce one.
- **`event.isComposing`** — mid-IME-composition the keystroke belongs to the
  composition, not to us.
- **`enabled` is false** — the listener is on `window`, so without this Ctrl+Z
  would rewrite the draft sitting invisibly behind the unsaved-changes dialog or
  the export-format dialog. `src/pages/editor-page.tsx` passes the flag since it
  owns those two pieces of state. The Recent Songs screen needs no equivalent
  term here anymore — it's a separate route, so `EditorPage` (and this listener)
  is unmounted whenever Recent Songs is showing.
- **Ctrl+Y requires `ctrlKey && !metaKey`** so it can't shadow a Cmd binding.

It follows `use-menu-events.ts`'s ref pattern — subscribe once with `[]` deps and
dispatch through a ref — because `canUndo`/`canRedo` flip on nearly every edit and
the listener must not be torn down and re-registered each time.

## `isDirty` is derived, not tracked

`useSongFileIo`'s `isDirty` is `serializeSongFile(title, tempo, style, structure)
!== savedSnapshot` (memoized). There is no dirty flag to set/clear anywhere.
Consequence: **if you add a field to the store that should count toward
unsaved-changes detection, it must flow into `serializeSongFile`'s `SongFile`
shape** (`lib/song-file.ts`), or edits to it will never mark the draft dirty and
`saveSong`/the unsaved-changes guard will silently treat it as already saved.

## Smart save has a fallback path, not just a happy path

This section describes `saveSong()`'s Tauri branch only — in a browser it
returns via `downloadSongFile()` before any of this runs (see above).
`saveSong()` in `use-song-file-io.ts` tries a silent write to `currentFilePath`
first; if that throws, it clears `currentFilePath` and falls through to a
`save()` file-picker dialog instead of surfacing the error. This exists because
Android `content://` write grants on a previously-opened file can still expire
between sessions even with the vendored dialog-plugin fork (see below) —
treat a failed known-path write as "need a new picker round-trip," not as a
hard error, if you touch this code.

## Desktop file I/O bypasses the fs plugin's scope; Android can't

`loadSongFromPath`/`writeSongTo` branch on `isAndroid()` (`lib/platform.ts`):
everywhere except Android, they `invoke` the `read_song_file`/`write_song_file`
Rust commands (`src-tauri/src/lib.rs`), which read/write with plain `std::fs`
and so aren't subject to the fs plugin's dialog-granted scope at all — a path
remembered from Recents works exactly like one just picked. Android is the one
platform that still goes through `@tauri-apps/plugin-fs`'s `readFile`/
`writeFile`, because its paths are `content://` URIs that only the fs plugin's
JNI bridge can resolve; `std::fs` can't touch them. If you add another
path-based file operation, follow this same branch rather than calling the fs
plugin unconditionally — the fs-plugin-only path is what caused the original
"forbidden path" (read) and repeated "choose where to save" (write) bugs for
paths opened via Recents.

`openFile()` branches on `isAndroid()` to build different filter extensions
for Android vs. desktop — see the comment inline for why (`.sn` resolves to no
MIME type via Android's `MimeTypeMap`, so `.sn` must be dropped from the filter
and `application/octet-stream` used instead). `decodeSongFile` still works
regardless of what the user picks, since format detection is by magic bytes,
not extension.

## Browser fallback for PDF/HTML/JSON export, and now Open and Save

`isTauri()` (`lib/platform.ts`, checks `window.__TAURI_INTERNALS__`) tells
`savePdf()`/`saveHtml()`/`exportJson()` whether they can use the native `save()` dialog +
`writeFile()`, or must fall back to a plain browser download (`Blob` +
`URL.createObjectURL` + a synthetic `<a download>` click, see `downloadBytes()`
in this file). `shareHtml()` uses the same split one level up:
native share via `write_share_file` + `sharekit` on Tauri Android/Windows/
macOS, Web Share API with files on browsers that support it, then the export
save/download path as the final fallback. `openFile()` follows the same split: in a browser it opens a
hidden `<input type="file" accept=".sn,.json">` (`pickBrowserFile()`, same
file) instead of the dialog plugin, reads the chosen `File` via
`arrayBuffer()`, and hands the bytes to the same `applyLoadedSong()` the
Tauri path uses — no size check needed here since `decodeSongFile`/
`parseSongFile` already enforce `MAX_SONG_FILE_BYTES` (`lib/song-file.ts`).
`applyLoadedSong` sets `currentFilePath` to the browser `File`'s `name` (not
a real path) and still calls `rememberRecent()`, whose `invoke("add_recent_file",
…)` silently no-ops without a Tauri backend — harmless, since nothing in a
browser session reads that list back (see `use-recent-songs.ts` below).

`saveSong`/`saveSongAs` now share one browser fallback, `downloadSongFile()`:
rather than trying to distinguish "save" from "save as" without a real
writable path (no File System Access API in use here — same
no-extra-permissions posture as the rest of the app), both just trigger a
fresh `.sn` download every time in a browser. It still updates
`currentFilePath` (to `${baseName}.sn`, a label, not a path) and
`savedSnapshot`, so `isDirty` and the unsaved-changes guard treat a download
as a real save exactly like `writeSongTo` does on the Tauri path — this is
what makes the unsaved-changes guard's "Save" choice
(`use-unsaved-changes-guard.ts` → `fileIo.saveSong`) work correctly in a
browser now too, not just avoid crashing. `editor-toolbar.tsx` no longer
gates either Save entry point on `isTauri()`, matching `Open song`; `Recent
Songs` is the one dropdown item still hidden in a browser (see below). None
of this was ever about the `.sn` codec itself, which is plain JS with no
Tauri dependency (see root `CLAUDE.md`) — only about wiring a browser-side
equivalent for each native dialog. If you add another browser-safe file
action, branch on `isTauri()` the same way rather than introducing a
different detection method.

**`Recent Songs` is hidden, not adapted, in a browser** — unlike `Open song`
and `Save`, there's no browser-equivalent "recent files" concept to fall
back to: a browser `File` picked via `pickBrowserFile()`, or downloaded via
`downloadSongFile()`, carries no reopenable path, so even a perfect port of
`get_recent_files`/`add_recent_file` would have nothing real to list.
`use-recent-songs.ts`'s mount effect still has no `try/catch` around
`getRecentFiles()`, but that's moot as long as `editor-toolbar.tsx` never
renders the menu item that would navigate there in a browser — the gap would
only resurface if `RecentSongsPage` became reachable some other way (e.g. a
direct URL).

## Developer-only actions are gated by `isDevMode`, fetched async

`isDevMode` starts `false` and is only flipped by an `invoke("get_app_mode")`
call in a mount effect — it stays `false` (not an error) in a plain browser,
since that `invoke` has nothing to talk to and the `.catch(() => {})` swallows
the rejection. This is why `exportJson()` (gated on `isDevMode` in the toolbar,
see `editor-toolbar.tsx`) is unreachable outside `tauri dev`/a build with
`APP_MODE=development` baked in via `src-tauri/.env` — see root `CLAUDE.md`.
Don't assume `isDevMode` is known on first render; a feature gated on it should
tolerate the brief `false` before the invoke resolves.

`migrateLegacySongs` is the other `isDevMode`-gated action (`editor-toolbar.tsx`
gates its dropdown item the same way `exportJson`'s is gated). It's a one-time
recovery tool, not a permanent feature: `decodeSongFile` deliberately no longer
reads `.sn` files saved by the pre-migration XOR'd format (see root `CLAUDE.md`),
so this is how a file saved before that change gets moved forward — `src/lib/
legacy-sn-migration.ts`'s `decodeLegacyXorSongFile` tries every key a real build
could have had baked in (`VITE_LEGACY_SN_XOR_KEY` plus the historical hardcoded
fallback), and on success this hook re-encodes with the current codec and
overwrites the original file in place. Meant to be run directly on Android,
where a device's own old song files live and the desktop migration a developer
can do by hand can't reach.

## Guarded vs. unguarded actions

`withGuard()` (from `use-unsaved-changes-guard`) wraps only actions that would
discard the current draft: `newSong`, `openFile`, opening a recent file (from
either the native Recents submenu or the Recent Songs page — the latter hands
its chosen path back to `EditorPage` via router state rather than calling
`withGuard` itself, see `src/pages/CLAUDE.md`). Plain `saveSong`/`saveSongAs` are
never guarded — guarding them would be circular, since the guard itself may call
`save()` internally when the user picks "Save" in the confirmation dialog. If you
add a new destructive entry point (another way to replace the draft), route it
through `guard.withGuard(...)` in `src/pages/editor-page.tsx`, not through this
directory alone.

## Menu event wiring

`useMenuEvents` stores handlers in a ref and subscribes exactly once (empty
effect deps), so the twelve `listen(...)` calls aren't re-registered on every
render — dispatch always goes through `handlersRef.current`, so handlers can
close over fresh state without the subscription itself needing to change. Follow
this pattern for any new `menu-*` event rather than adding a `useEffect` with
handler functions in its dependency array.

## The two "prompt dialogs" hooks are the same pattern twice

`useUnsavedChangesGuard` and `useExportFormatPrompt` both hold a
`resolveRef<(...) => void>` and turn a UI event into an awaited Promise, letting
imperative code (`await guard.withGuard(...)`, `await
formatPrompt.promptFormat(...)`) `await` a user's dialog choice. Neither hook
renders anything — `src/pages/editor-page.tsx` renders the corresponding
`UnsavedChangesDialog`/`ExportFormatDialog` and wires `open`/`onResolve` back
in. A third confirm-and-continue flow should follow this same shape rather than
introducing a different one (e.g. a boolean + callback prop).
