# CLAUDE.md — src/components

Guidance for the component layer. See the repo root `CLAUDE.md` for commands and
overall architecture; `chord-builder/` and `ui/` have their own CLAUDE.md.

> **When adding new component patterns or patterns, update this file** — it
> documents the layering boundary and conventions that keep the tree consistent.

## The one hard rule

**Components never call Tauri APIs and never call the store's setters directly.**
No `invoke`, no `@tauri-apps/plugin-*` imports anywhere under `src/components/`.
Everything native lives in `src/hooks/`; components receive plain data plus
callbacks as props. Each page component in `src/pages/` (currently `EditorPage`
and `RecentSongsPage`) is a seam that reads the store and hooks for its own
screen and wires them into this directory's presentational tree — `src/components/`
itself never contains a stateful hub; hubs live in `src/pages/` (see
`src/pages/CLAUDE.md`).

Reading derived values from `@/lib/music` (`renderChord`, `renderArrangement`,
`KEY_OPTIONS`, …) is fine and expected — `lib` is pure.

## What lives directly here

App-shell pieces: `site-header.tsx` (sticky, `z-40`, with
`pt-[var(--safe-top)]` — that padding is what keeps the header clear of
the Android status bar; don't drop it), `theme-provider.tsx`, and
`theme-toggle.tsx`. Also `version-check-dialog.tsx` — an app-level dialog,
but not chord-builder-specific (unlike `chord-builder/unsaved-changes-dialog.tsx`/
`export-format-dialog.tsx`, both driven by `EditorPage`), so it doesn't fit
that directory; it's rendered from `App.tsx` instead, since it can interrupt
any screen the app cold-starts into, not just the editor. See
`src/hooks/CLAUDE.md`'s network-hooks section for `use-version-check.ts`,
the hook behind it. Also `download-banner.tsx` — the dismissible "Get the
App" strip rendered from `App.tsx` directly under `SiteHeader`, likewise
app-shell and page-independent. Two load-bearing choices: it is
**non-sticky** (in flow inside `#app-scroll-root`, so it scrolls away under
the sticky `EditorToolbar` and neither `--header-h` nor `--editor-chrome-h`
moves — a sticky banner would shift both hand-maintained offsets), and
`App.tsx` renders it only while `!isTauri()` and not yet dismissed
(`hooks/use-download-banner.ts`), since an installed-app user has nothing
to download. It calls `useNavigate` itself for `/download` (the
`SiteHeader` precedent); only `onDismiss` arrives as a prop.

`SiteHeader` is the one theme-split surface: light mode paints it in `--primary`
(the burnt amber) as a brand bar — logo in the `.rack-inset` chip, wordmark via
`.rack-label`, both in `primary-foreground` — while the header's `dark:`
overrides restore the graphite `bg-card/95` faceplate for "blackface". Its icon
keys use `Button`'s `on-primary` variant (a ghost recoloured for a filled amber
surface) so hover/focus states stay legible; don't hand-roll those colours at
the call site, and don't use `on-primary` on ordinary panel backgrounds. The
bar is still `h-14` + `--safe-top`, so `--header-h` and everything measured
from it are unaffected. The bar also carries a standalone Share key before
`ThemeToggle` — editor-route only (`pathname === "/"`), mobile devices only
(`isMobilePlatform()` in `lib/platform.ts`, so desktop builds keep the
dropdown/menu entries), and only while `EditorPage` has registered its handler
through `App` (`registerShareHtmlHandler`, see `src/pages/CLAUDE.md`); the
header stays presentational and never reaches into the store or Tauri itself.
It is a *second* entry point to "Share HTML" besides the toolbar dropdown's
(which still asks for a preview mode): the header key is one-tap and shares in
the mode already selected.

`support-prompt-dialog.tsx` is the recurring "support Simple Notation" prompt
(note the `.rack-label` title styling shared with the other `AlertDialog`s).
Unlike `VersionCheckDialog` it is dismissible, but only through its own
"Not now"/"Go to Support" buttons — it deliberately omits `onOpenChange` so
Escape can't close it before it's read; either button acknowledges the cycle
and starts the next 10–20-save countdown via `hooks/use-support-prompt.ts`.
Unlike the chord-builder dialogs it isn't about the draft: `EditorPage`
renders it from `fileIo.supportPromptOpen`, and "Go to Support" dismisses it
then calls `navigate("/support")`. The save-count trigger and persistence live
in `hooks/use-support-prompt.ts` — don't move counting into this component.

`ThemeProvider` is *almost* a pass-through over `next-themes`: the one thing it
adds is reading the CSP nonce Tauri stamps onto `index.html`'s inline `<style>`
and forwarding it as next-themes' `nonce` prop. Without that,
`disableTransitionOnChange` is silently inert in a bundled app — next-themes
implements it by injecting a `<style>`, and a nonce in `style-src` makes
`'unsafe-inline'` inert for elements. It's the same rule that broke sonner's
toasts; see the CSP section in `ui/CLAUDE.md` before adding a dependency that
ships CSS at runtime.

**Anything measuring from the top of the viewport must go through
`--header-h`, never a literal `3.5rem`/`top-14`.** `--safe-top`
(`env(safe-area-inset-top, 0px)`) and `--header-h` (`calc(3.5rem +
var(--safe-top))`) are declared in `globals.css`; `SiteHeader` pads itself by the
first, so its *rendered* height is the second, not its `h-14` content box. The
inset is 0 in a desktop webview and in a browser and only non-zero on Android —
so a hardcoded offset looks perfect everywhere you can easily test it and buries
that many pixels of content under the header on a phone. That's exactly how
`EditorToolbar`'s Key/Undo/Redo/Save/Menu row became untappable while scrolled
(taps landed on the header, which is `z-40` over the toolbar's `z-30`);
`--editor-chrome-h` adds `--safe-top` for the same reason.

`--safe-bottom` (`env(safe-area-inset-bottom, 0px)`) is the same story for the
navigation bar, and it matters most for `position: fixed` UI, which can't be
scrolled out from under a system bar — `ui/sonner.tsx`'s toast offset is the
current user (see `ui/CLAUDE.md`). Both insets are 0 on desktop and in a browser,
so **neither of these bugs is reproducible anywhere except a phone**; to check
one, override the variable (`:root { --safe-top: 28px }`) in the browser and
re-measure.

`ThemeToggle` gates its icon behind a `mounted` flag because `resolvedTheme` is
only known client-side — the same pattern is needed for anything else that
renders differently per theme.

## Conventions

- Compose classes with `cn()` from `@/lib/utils` (clsx + tailwind-merge) so
  caller overrides actually win over base classes.
- Editor sub-components use `export default`; the app-shell components here and
  everything in `ui/` use named exports. Match the neighbours you're editing.
- The z-index scale in use: editor toolbar `z-30` (`sticky top-[var(--header-h)]`
  — see the safe-area note above), site header `z-40`, chord-picker backdrop `z-40`, and
  `z-50` for the picker sheet itself plus all `ui/` portals and overlays. Slot new
  layers into that scale rather than inventing higher values.
- Icons come from `lucide-react` in this directory and in `ui/`; `chord-builder/`
  mostly inlines raw `<svg>` instead. Don't convert one to the other as a
  drive-by change.
- Tailwind v4 — there is no `tailwind.config.js`. Theme tokens are declared in
  `src/globals.css` (`@theme inline`), which also imports
  `src/styles/shadcn-tailwind.css`. Use semantic tokens (`bg-card`,
  `text-muted-foreground`, `border-border`) rather than raw palette colours, so
  dark mode works via the `.dark` class variant.
- The visual language is **"Studio Rack"** — the UI is dressed as pro-audio
  hardware (graphite panels and amber LEDs in dark, brushed aluminium in light).
  Its shared surfaces are `@layer components` classes in `globals.css`:
  `.rack-panel` (a bevelled faceplate), `.rack-brushed` (header texture),
  `.rack-label` (condensed uppercase silkscreen, uses `--font-display`),
  `.rack-key` (a pressable key), `.rack-inset` (a recessed well for inputs and
  selects), `.rack-segment` (segmented toggle), `.rack-tabs` (docked folder tabs
for a sub-view switch), `.led`/`.led-on` (plus the
  metronome's `.led-beat`/`.led-signal` modifiers), and `.readout`.
  Compose those rather than hand-rolling a bevel; they're the same
  single-source-of-truth idea as `EDITOR_SHELL`.
- Three font roles: `font-sans` (Geist, UI), `font-display` (Archivo, panel
  labels — always via `.rack-label`), and `font-chart` (JetBrains Mono, chord
  degrees and the readout). `font-mono` is Geist Mono, kept for utility text like
  file paths. Don't use `font-mono` for chord content.
- There are no component tests (Vitest is configured for `src/**/*.test.ts` in a
  `node` environment only). Logic that deserves a test belongs in `src/lib/`.
- `EDITOR_SHELL` (`@/lib/constants`) is the one column-width class string —
  `mx-auto w-full px-4` plus the `md`/`lg` width ladder. `SiteHeader` and
  `EditorToolbar` both apply it via `cn(EDITOR_SHELL, …)` so the header, toolbar,
  and editor content stay aligned at every breakpoint. Don't hardcode a
  `max-w-*` at a new call site that should track this — extend `EDITOR_SHELL`
  in one place instead.
