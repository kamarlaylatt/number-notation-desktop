# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A cross-platform (desktop + Android) chord-chart editor built on Tauri 2 + React 19.
Songs are written in **number notation** (scale degrees `1`–`7`, optionally resolved
into a major key), assembled from reusable sections, and saved to a proprietary `.sn`
binary file or exported to PDF / plain text.

**Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before non-trivial work** — it
covers the layering rules, state/dirty-tracking model, rendering pipeline, Tauri
integration, Android quirks, and the security model. [docs/song-file-format.md](docs/song-file-format.md)
is the reference for the on-disk format and every parsing/sanitization rule.
(`README.md` is unmodified Tauri template boilerplate — ignore it.)

## Commands

```bash
npm run dev              # Vite dev server on :1420 (browser only — Tauri APIs unavailable)
npm run tauri dev        # full desktop app (spawns Vite itself)
npm run tauri android dev  # Android on a connected device/emulator
npm run tauri build      # desktop bundle (host platform)
npm run windows:build    # Windows MSI/NSIS bundle via cargo-xwin cross-compilation — needs cargo-xwin + the x86_64-pc-windows-msvc target; downloads the Windows SDK on first run
npm run android:build      # signed APK (needs src-tauri/gen/android/keystore.properties)
npm run android:build:aab  # signed .aab for Google Play — same keystore; versionCode from tauri.conf.json's version

npm test                 # Vitest (frontend)
npm run typecheck        # tsc --noEmit, strict
npm run lint             # ESLint flat config
npm run build            # tsc && vite build

cd src-tauri && cargo clippy
```

Single test / single case:

```bash
npx vitest run src/lib/music.test.ts
npx vitest run -t 'renders slash chords'
npx vitest run src/lib/song-file.test.ts   # .sn encode/decode round-trip + legacy-format fallbacks
```

Prefer the `preview_*` MCP tools (`.claude/launch.json` defines `dev` on :1420 and
`dev-preview` on :5184) over `npm run dev` in Bash for browser verification. Note that
in a plain browser all Tauri `invoke`/plugin calls fail, so save/open/export dialogs
can only be exercised under `tauri dev` — the `.sn` codec itself (`song-file.ts`) has
no Tauri dependency and works the same in a plain browser.

## Architecture essentials

**Strict layering** — violating this is the most common way to break things:

- `src/lib/` — pure domain logic. No React, no Tauri. This is the only tested layer.
- `src/hooks/` — the *only* place Tauri APIs (`invoke`, dialog/fs/clipboard plugins)
  are called. May import `lib` and the store.
- `src/components/` — presentational; receive data + callbacks as props, never touch
  Tauri directly.
- `src/pages/` — one file per full-screen route (a screen the user navigates to and
  from, as opposed to a modal/overlay that appears on top of the current screen).
  Each page is the stateful hub for its own screen: it may read the store and call
  hooks directly, the role `chord-builder-editor.tsx` used to play for the whole
  app. See `src/pages/CLAUDE.md` for the page-vs-overlay test and how pages
  coordinate with each other.
- `src-tauri/src/lib.rs` — Rust commands (`read_song_file`, `write_song_file`,
  `add_recent_file`) + the desktop-only native menu, gated behind `#[cfg(desktop)]`.

**Single sources of truth.** Two functions fan out to multiple consumers; change them
in one place rather than at the call sites:

- `renderArrangement()` in `src/lib/music.ts` → consumed by `buildPreviewText`
  (clipboard), `PreviewPanel` (padded columns), and `buildSongPdf`.
- `serializeSongFile()` in `src/lib/song-file.ts` → also *is* the dirty check:
  `isDirty` is `serializeSongFile(current) !== savedSnapshot`. There are no dirty flags
  to maintain, but it does mean any field you add to the store must be included in
  serialization or edits to it won't register as unsaved.

**One Zustand store** (`src/store/editor-store.ts`), persisted to localStorage under
`chord-editor-draft`. All structure mutations go through `useSongActions`, which
rebuilds `MusicStructure` immutably.

**The store's setters are the undo/redo choke point.** `setTitle`/`setTempo`/
`setStyle`/`setStructure` each record the pre-change state onto a `past` stack (via
the pure helpers in `src/lib/history.ts`), so `useSongActions` contains no history
code and any mutation reaching those setters is undoable for free. Two invariants
fall out of this, both detailed in `src/store/CLAUDE.md`: snapshots hold
**references**, so nothing may ever mutate a `Section`/`Bar`/`Chord` in place; and
**no free-text input may write to the store per keystroke** — use
`chord-builder/draft-input.tsx`, because the browser's own undo inside such a field
fires `input`, which would push a *new* history entry instead of consuming one. The
stacks are in-memory only (`partialize` keeps them out of localStorage; `loadSong`
and `resetDraft` clear them), and `nextSectionId` is deliberately not part of a
snapshot so section ids stay monotonic across an undo.

**Tempo has one song field and one transport.** `tempo` is the existing top-level
`SongFile` number — already serialized, parsed, undo-tracked and dirty-tracked; the
editor's tempo transport bar is its first UI. Pure BPM/tap math lives in `src/lib/metronome.ts`
(tested), the Web Audio scheduler in `src/hooks/use-metronome.ts` (browser-only,
untested by design like `api-client.ts`), volume/mute preferences in
`use-metronome-settings.ts` (localStorage, not song data), and the presentational
transport in `chord-builder/metronome-bar.tsx`, mounted inside the sticky
`EditorToolbar`. Beats per bar come from `defaultTimeSig[0]`; per-bar signatures
are not walked (this is a practice metronome, not arrangement playback). BPM entry
must go through `DraftInput` and tap tempo must commit **once per session** —
`setTempo` records one undo step per call. No Web Audio dependency, CSP entry or
Tauri capability is involved (oscillators are in-process). Exported standalone
HTML embeds its own inline-JS copy of the metronome (fixed at the song's exported
BPM/time signature, with an icon-only Play/Stop button beside the header Tempo
readout + beat dots and no external assets) and another Play button beside the
Key selector that sounds the selected key's major tonic triad; PDF export has
no sound.

**The Key control can be heard.** A speaker key beside the Key picker plays the
current key's major tonic triad as a short synthesized piano chord, voiced from
middle C; selecting a key or pressing ± stays silent. Pure pitch math is
`src/lib/key-preview.ts` (tested); the one-shot Web Audio synth is
`src/hooks/use-key-preview.ts` (lazily creates its `AudioContext` inside the
button's click, untested by design like `use-metronome.ts`). `EditorPage` owns
the hook and passes `onPreviewKey` down through the presentational toolbar.
"Number" mode has no named tonic, so the speaker key is disabled there.
Exported standalone HTML has its own inline-JS Play button beside the Key
selector that plays the selected key's major tonic triad with the same
middle-C voicing/partials; PDF export has no sound.

**The `.sn` codec is plain TypeScript, not Rust** (`SN1\0` magic + raw deflate via
the Web Streams `CompressionStream`/`DecompressionStream` APIs, in `song-file.ts`).
There is no key — this is obfuscation against casual inspection (Notepad, "open
with archive manager"), not encryption against a determined attacker, so a build
key would add complexity without adding real protection. Because it has no Tauri
dependency, it works identically on desktop, Android, and a plain website.
`encodeSongFile`/`decodeSongFile` are still **async** (the stream APIs are
inherently async), unlike the synchronous `serializeSongFile`/`parseSongFile`
beside them. `.sn` round-trip and legacy-fallback coverage is in `song-file.test.ts`
(Vitest), not `cargo test` — there's no Rust half of this format left to test.
An earlier version of this format XORed the deflated bytes with a build-time key
baked into the compiled binary (`SN_XOR_KEY`); that step added no real protection
(the key shipped in every binary) so it was removed, and `.sn` files saved by that
earlier build no longer decode — a deliberate breaking change, not an oversight.

**Parsing is forgiving by design.** `parseSongFile` clamps/coerces/drops bad scalar
fields rather than rejecting; only an unrecognizable payload throws. Preserve that
behavior when extending the schema, and add the corresponding normalization —
see the sanitization list in `docs/song-file-format.md`.

**Developer-only features are gated by a build-time `APP_MODE` flag**, following
the same pattern as `SN_XOR_KEY`: set in the gitignored `src-tauri/.env`, baked
into the binary via `build.rs`/`option_env!`, and exposed to the frontend through
the `get_app_mode` Tauri command (`src-tauri/src/lib.rs`). `APP_MODE=development`
currently unlocks the "Export JSON" menu/toolbar action (dumps the raw
`serializeSongFile()` output instead of the compressed/XOR'd `.sn` format) — it's
hidden in a plain browser (`get_app_mode` can't be invoked without Tauri) and in
any build where `.env` is absent or `APP_MODE` isn't `"development"`.

**Backend HTTP calls go through `apiRequest()` in `src/lib/api-client.ts`** —
plain `fetch`, deliberately *not* `@tauri-apps/plugin-http`, because the app is a
desktop webview, an Android webview and a plain website and `fetch` is the one
code path all three share (it also needs no capability and no Rust dependency).
Everything decidable without a network — URL building, the `ApiError` type, the
error-to-toast-text mapping — lives beside it in the pure, tested `src/lib/api.ts`;
`api-client.ts` itself is untested on purpose, exactly like `song-file.ts`'s
`invoke` wrappers. All six endpoints in `docs/backend-api-endpoints.md` are now
wired up — five through their own hook in `src/hooks/`, plus the QR-proxy
endpoint used directly by `downloadBinaryUrl()` in `src/lib/api-client.ts` —
see that directory's
CLAUDE.md for the three hook contracts (user-initiated submission, silent
background housekeeping, and a fetch with no local fallback) they split into.

**Export tracking goes to Google Analytics, not the backend.** A sixth
endpoint, `POST /api/export-log`, used to record which export format and
preview mode a user picked; it's been removed from the frontend in favor of a
client-side GA4 `gtag('event', 'export', …)` call, fired from the same spot
in `editor-page.tsx` right after the export-format dialog resolves. The
mechanism lives in `src/lib/analytics.ts` (a transport wrapper, untested by
design, same posture as `api-client.ts`) and is invoked through
`use-export-tracking.ts` (`src/hooks/`) — see that hook's own doc comment and
`src/hooks/CLAUDE.md`. Per-page view counts need no equivalent code: GA4's
Enhanced Measurement already tracks `react-router-dom` navigation
automatically (see `analytics.ts`'s doc comment for why a manual `page_view`
call was tried and reverted). The editor's two local, non-routed toggles —
the Chord/Lyrics structure tab and the Preview panel's chord-notation mode —
get the same manual treatment as export tracking, via `trackTabView()`/
`trackPreviewModeView()` and `use-editor-view-tracking.ts`, precisely because
Enhanced Measurement can't see a state change that never touches the URL.
Loading gtag.js needs its own env var,
`VITE_GA_MEASUREMENT_ID` (repo-root `.env`, empty ⇒ tracking is a silent
no-op), and its own CSP allowances — `https://www.googletagmanager.com` in
`script-src`, `https://www.google-analytics.com`/`https://*.google-analytics.com`/
`https://www.googletagmanager.com` in `connect-src`, added to **both** `csp`
and `devCsp` in `tauri.conf.json` alongside the existing backend-API entries.

**Two things must change together for a network call to work:**
`VITE_API_BASE_URL` (repo-root `.env`, baked into the JS bundle by Vite — a
*different* mechanism from `src-tauri/.env`'s `SN_XOR_KEY`/`APP_MODE`, and never
a place for a secret) and the `connect-src` list in **both** `csp` and `devCsp`
in `tauri.conf.json`. The CSP is static JSON and the base URL is an env var, so
neither can be derived from the other. `devCsp` allows the Vite dev server and
the Laravel Sail dev host (`http://localhost`); both `csp` and `devCsp` also
carry the Laravel Cloud API hosts — the repo-root `.env` currently points
`VITE_API_BASE_URL` at the production host
(`https://simple-notation-api-production-zltqqu.laravel.cloud`), and the dev host
(`https://simple-notation-api-develop-inu5mr.laravel.cloud`) is kept alongside it.
Forgetting to update the CSP when changing `VITE_API_BASE_URL` silently blocks every
API call in the desktop and Android webviews.
A build aimed at any other host must add that host to `csp` by hand, or every
request fails with a `connect-src` refusal. See `docs/ARCHITECTURE.md`'s
Backend API section for the CORS/auth constraints on the server side.

**The download banner and "Get the App" page are env-driven, web-gated.**
`App.tsx` renders a dismissible banner directly under `SiteHeader` (plain
browser builds only — `!isTauri()`, dismissed state in `localStorage` via
`use-download-banner.ts`) linking to the `/download` route
(`src/pages/download-page.tsx`), which shows one card per platform with a
download button and a QR code (`react-qr-code`, inline SVG). The URLs come
from repo-root `.env` (`VITE_DOWNLOAD_*_URL` plus `VITE_WEB_APP_URL` for the
"Use on Web" card),
baked in by Vite like `VITE_API_BASE_URL` and normalized in
`src/lib/app-downloads.ts` — unset/invalid ⇒ that platform joins the page's
grouped "Coming soon" panel with no QR, and the same variables must be set in Vercel for the website
build. These hosts need **no** `connect-src` entry: the page opens them
via `useOpenExternal()` in the OS browser, so the webview never fetches
from them. The banner is non-sticky by design (it scrolls away under the
sticky editor toolbar) so neither `--header-h` nor `--editor-chrome-h`
moves; the permanent entries to the same page — toolbar ⋮ "Get the App"
and the About page row — show in every build including the installed app.

**Responsive layout is JS-driven above `lg`, CSS-driven below it.** `EDITOR_SHELL`
(`src/lib/constants.ts`) is the one column-width string shared by `SiteHeader`,
`EditorToolbar`, and the editor pane shell — it widens at `md`/`lg` purely via
Tailwind classes. Whether the editor and preview panes sit side by side is a
separate, JS-side decision (`useIsSplitLayout()` in `src/hooks/use-media-query.ts`,
matching `SPLIT_LAYOUT_QUERY`, the same `lg` breakpoint), because the split changes
which tabs even exist (the Preview tab disappears) rather than just spacing — that
can't be expressed with a `lg:` class alone. See
`src/components/chord-builder/CLAUDE.md` for how `tab`/`structureTab` and the
`--editor-chrome-h` sticky offset fit together.

**Navigation between full-screen views uses `react-router-dom`'s `BrowserRouter`**
(wired in `App.tsx`), since the app also runs as a plain website in a browser,
not just inside the Tauri desktop/Android webview — the address bar should
track the active screen (e.g. show `/recent-songs`) and support back/forward
there. Vite's dev server and Tauri's bundled `frontendDist` both serve
`index.html` for any unknown path, so this works under `npm run dev`,
`npm run tauri dev`, and a production Tauri build without extra config; the
Tauri window itself always cold-starts at `/` regardless of router type. **The
Vercel web deploy relies on `vercel.json`'s SPA rewrite** (`/(.*)` →
`/index.html`) so a hard refresh on a non-root path doesn't 404; any other
static host (Netlify/etc.) needs its own equivalent (`_redirects`, etc.).
`number-notation-desktop` is a Vite-preset project building from `main` in
`kamarlaylatt/number-notation-desktop` with `VITE_API_BASE_URL`,
`VITE_APP_VERSION` and `VITE_GA_MEASUREMENT_ID` set as Vercel project env
vars — a Git-based build never sees the gitignored `.env`. `SiteHeader` renders inside the
router but outside `<Routes>`, so it stays a fixed cross-page sibling rather than
being re-rendered per route. See `src/pages/CLAUDE.md`.

**The document itself never scrolls — the app's root div does.** `html, body` are
pinned to `h-full overflow-hidden` (`src/globals.css`), and the outer `<div>` in
`App.tsx` is `h-dvh overflow-y-auto` instead of `min-h-screen`. This exists because
Android's WebView doesn't reliably keep `position: fixed` (used by sonner's toast
container, portalled to `body`) pinned to the visual viewport when the *document*
is the scrolling element — on a long page the toast would only be visible after
scrolling all the way down. Making an inner div the sole scroll container fixes it,
since the ICB `position: fixed` is measured against then stays a constant, unscrolled
viewport. Anything sticky (`SiteHeader`, `EditorToolbar`, the split-layout preview
column) still works the same way, just against this div instead of the document —
don't reintroduce document-level scrolling (e.g. `min-h-screen` on a new top-level
wrapper) or the bug comes back. It also carries `id="app-scroll-root"`, since a
`scroll` event doesn't bubble — anything that needs to know about scrolling
(currently `src/hooks/use-scroll-collapse.ts`, which shrinks the toolbar to
Key/Undo/Redo/Save on scroll-down in the narrow layout) has to attach its
listener directly to this element by that id rather than to `window`.

**Top-anchored offsets go through `--header-h`; never hardcode `3.5rem`/`top-14`.**
`--safe-top` (`env(safe-area-inset-top, 0px)`) and `--header-h` (`calc(3.5rem +
var(--safe-top))`) live in `globals.css`, and `SiteHeader` pads itself by the
first, so its rendered height is the second. The inset is 0 in a desktop webview
and in a browser and non-zero only on Android — so a hardcoded offset tests clean
on every surface that's easy to check and silently buries that many pixels of
sticky chrome under the header on a phone (which is what made the collapsed
toolbar's buttons untappable there). `--editor-chrome-h` includes `--safe-top`
for the same reason, and `--safe-bottom` is the navigation-bar half of the same
problem — it's what keeps sonner's toasts (`position: fixed`, so never
scrollable into view) from rendering behind the system bar, which is why saving
appeared to do nothing on Android. Both insets are 0 off-device, so simulate one
by overriding the variable in a browser rather than trusting that it looks fine. Also phone-only, and worth knowing before adding anything
scroll-driven: UI that changes the scrollable height *in response to* scrolling
has to ignore the `scrollTop` adjustment Chromium's scroll anchoring makes in
reply, or it fights itself — see `src/hooks/CLAUDE.md`.

**The visual language is "Studio Rack" — one look, not a theme system.** The UI is
dressed as a piece of pro-audio hardware: graphite rails with lighter panel faceplates,
machined bevels, engraved labels, an amber LED accent. Dark ("blackface") is the primary
look; light ("silverface") is brushed aluminium with the amber darkened for contrast.
There is deliberately no runtime template picker — only the existing light/dark toggle.
The one theme-split surface is `SiteHeader`: light mode paints it in `--primary` as
a brand bar (logo + wordmark in `primary-foreground`, icon keys via `Button`'s
`on-primary` variant), while its `dark:` overrides keep the graphite `bg-card`
faceplate for "blackface". The bar's height is unchanged, so `--header-h` and
everything measured from it are unaffected.

Everything comes from `src/globals.css`: semantic OKLch tokens (unchanged names, so
`bg-card`/`border-border`/`text-muted-foreground` carry the look everywhere), plus a
shared surface vocabulary in `@layer components` — `.rack-panel`, `.rack-brushed`,
`.rack-label`, `.rack-key`, `.rack-inset`, `.rack-segment`, `.rack-tabs`,
`.led`/`.led-on`, `.readout`. **Compose those rather than re-deriving a bevel at a call site**; they play
the same single-source-of-truth role as `EDITOR_SHELL`. Three font roles are bundled via
`@fontsource-variable` and imported in `main.tsx`: `font-sans` (Geist, UI),
`font-display` (Archivo, panel labels), `font-chart` (JetBrains Mono, chord degrees and
the readout). `font-mono` (Geist Mono) is for utility text like file paths only.

Two native surfaces duplicate `--background` as an sRGB literal because they paint
before any CSS runs — `index.html`'s inline `<style>`, `tauri.conf.json`'s
`backgroundColor`, and the Android `colors.xml`. Changing the token means changing those
too, or the app flashes the old colour on cold start.

## Documentation maintenance

When implementing new features or fixes, **update all affected CLAUDE.md files** (root
+ folder-level docs in `src/lib/`, `src/hooks/`, `src/components/`, `src/pages/`,
`src/store/`, etc.)
to reflect architectural changes, new invariants, or patterns worth preserving. These
files are the reference for future work — they decay if left behind.

## Conventions

- Import via the `@/` alias (mapped to `src/` in `tsconfig.json`, `vite.config.ts`, and
  `vitest.config.ts` — all three need it).
- Vitest only picks up `src/**/*.test.ts` in a `node` environment, so component tests
  are not currently possible without config changes; keep logic worth testing in `lib/`.
- New chord qualities: add to `Quality`, `QUALITY_SUFFIX`, `QUALITY_LABEL`, `QUALITIES`
  in `music.ts` — the picker and parser pick them up automatically. Which
  chords the chord sheet's default Common tab offers as one-tap buttons is a
  separate, curated list, `ESSENTIAL_CHORDS` in the same file.
- Every native menu action (File **and** Edit) must also have a toolbar button, because
  Android has no menu bar. The Edit menu's Undo/Redo carry no keyboard accelerator on
  purpose — see `src/components/chord-builder/CLAUDE.md`. The File menu's Save item is
  the one exception with a native accelerator (`CmdOrCtrl+S`, desktop-only, set on the
  `MenuItemBuilder` in `build_menu`): unlike Undo/Redo, Ctrl+S has no competing meaning
  inside a focused text field for the accelerator to pre-empt, so it needs none of
  `use-editor-history.ts`'s frontend focus-awareness — it just fires the same
  `menu-save` event the Save toolbar button already triggers.
- `Bar.id` and `Section.id` are stable identities (lyric links reference bar ids so they
  survive reordering). Never renumber them; section ids come from the store's
  `nextSectionId` counter and are never reused.
- `PANEL_CLOSE_ANIMATION_MS` in `constants.ts` must stay in sync with the
  `duration-[180ms]` classes in `chord-picker-sheet.tsx`.
- The `buildPreviewText` golden test locks the exact preview text format — update it
  only when the format change is intentional.
- Manual edits in `src-tauri/gen/android/` do **not** survive `tauri android init` —
  reapply by hand if regenerating. Currently: no `enableEdgeToEdge()` in
  `MainActivity.kt`; release `signingConfig` in `app/build.gradle.kts`; the Play
  `applicationId = "com.simple_notation"` in `app/build.gradle.kts` (the Gradle
  namespace/Kotlin package deliberately stays `com.user.number_notation_desktop`
  so Tauri's identifier-derived JNI symbols still resolve — Play only cares
  about the applicationId); the rack
  colours plus `windowBackground`/status-bar items in `res/values/colors.xml`,
  `res/values/themes.xml` and `res/values-night/themes.xml`; and the
  "Simple Notation" labels in `res/values/strings.xml`. (Icons under
  `res/mipmap-*` are regenerated by `npm run tauri icon public/icon.svg`.)
- The product name is **Simple Notation**. It appears in `tauri.conf.json`
  (`productName` and the window `title`), `index.html`, the Android
  `strings.xml`, and `site-header.tsx` — change all five together.
- Keep `MAX_SN_FILE_BYTES` (Rust) and `MAX_SONG_FILE_BYTES` (TS) in sync.
- Keep `VITE_API_BASE_URL`'s host and `connect-src` in `tauri.conf.json`'s
  `csp`/`devCsp` in sync — a host that isn't in both is refused by the webview.
  Remote donation QR images are `<img src>` loads bounded by **`img-src`**, not
  `connect-src`: the R2 public-bucket hosts the backend actually returns
  (`https://pub-ef242f54b3fb4f41b3b84e792a31a3b2.r2.dev`, and the older
  `https://pub-09e77772218042148d0c6c2217941b38.r2.dev`) must stay in
  `img-src` in both CSPs, or `SupportPage` silently shows its placeholder icon.
  The `qrUrl` values come from the API response, so a backend bucket change
  requires updating the CSP by hand and rebuilding.
- `src-tauri/vendor/tauri-plugin-dialog/` is a patched fork of the upstream crate
  (wired via `[patch.crates-io]` in `src-tauri/Cargo.toml`), fixing Save-after-Open
  on Android — see docs/ARCHITECTURE.md's Android platform support section. Any
  upstream `tauri-plugin-dialog` upgrade must be re-applied to this fork by hand
  (diff `android/src/main/java/DialogPlugin.kt` against the new upstream version).
