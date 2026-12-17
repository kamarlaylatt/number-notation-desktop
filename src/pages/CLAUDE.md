# CLAUDE.md — src/pages

Full-screen route components — the things the user "navigates to," as opposed to
a modal/dialog/overlay that appears on top of the current screen without losing
it. See the repo root `CLAUDE.md` for the layering rule and `App.tsx` for where
`<BrowserRouter>` and `<Routes>` live.

> **When adding a new page or changing how pages coordinate, update this file** —
> it documents the constraints that keep navigation and cross-page state
> consistent.

## What belongs here vs. what doesn't

A page: (1) has its own route in `App.tsx`'s `<Routes>`, (2) is reached via
`navigate(...)`, and (3) when shown, the previous screen is fully gone from the
DOM (unmounted), not layered underneath. Currently: `EditorPage` (`/`),
`RecentSongsPage` (`/recent-songs`), `SettingsPage` (`/settings`),
`FeedbackPage` (`/feedback`), `AboutPage` (`/about`), `SupportPage`
(`/support`), and `DownloadPage` (`/download`).

A page component is the stateful hub for its own screen — the role
`chord-builder-editor.tsx` used to play for the whole app: it reads the Zustand
store and calls hooks directly. Everything in `src/components/` stays
presentational and receives data/callbacks as props, per the root layering rule.

**What does NOT belong here:** anything that overlays the *current* screen
without the user losing that screen's context — e.g. `PreviewPanel`'s fullscreen
mode (`components/chord-builder/preview-panel.tsx`, portalled to
`document.body`). That's reached by a local boolean + `createPortal`, not a
route, precisely because closing it must return to exactly the editor state the
user left, with zero navigation-history implications.

## Page vs. overlay: the exact line

Ask: **if the user's device back-gesture/button fired right now, should it undo
this, or leave the current screen?** An overlay (fullscreen preview, any
dialog/sheet) should just close on its own trigger and never register as a
distinct place in navigation history. A page is a distinct place — closing
`RecentSongsPage` is "go back to the editor," not "toggle a boolean." (Note:
`react-router-dom` does not itself wire up Android/hardware back — that remains
a follow-up if/when it's needed; today every page's own explicit close button
is the only way back.)

`SettingsPage` follows the same shape: a distinct destination you navigate to
and explicitly leave (via its own close button, same as `RecentSongsPage`), not
a toggle over the current screen. It's reached from `SiteHeader`'s gear icon
rather than a menu/toolbar entry — it's app-level navigation, not a File/Edit
action, so the "every native menu action needs a toolbar button" rule (root
`CLAUDE.md`) doesn't apply to it. Its first control (the dark-mode
`Switch`) duplicates `ThemeToggle` in the header rather than replacing it —
both just read/write the same `next-themes` state, so there's no sync to
maintain, and the header keeps its one-tap shortcut. Its second control, a
`.rack-segment` "Dash (-)" / "Slash (/)" pair, reads/writes
`useNotationStyle()` (`src/hooks/CLAUDE.md`) — another cross-cutting
preference kept independent of the song draft for the same reason as theme,
persisted to its own `localStorage` key rather than `editor-store.ts`. Its
third control, a `.rack-segment` "Common" / "Advanced" pair, reads/writes
`useChordTabDefault()` — which tab the chord picker sheet opens on;
`EditorPage` reads the same hook and threads the value down through
`SectionList`/`SectionCard` to the sheet, which stays presentational. Its
fourth control, a `.rack-segment` of four "A" buttons rendered at increasing
sizes (so the control previews its own effect), reads/writes
`usePreviewFontSize()` the same way — it also scales PDF export (unlike
Dark Mode/Chord Notation's Switch and two-button segment, this one and the
notation-style segment above it both needed a responsive stack-below-`sm`
layout — see `settings-page.tsx` — because a phone-width row otherwise
squeezes the segment past its min-content width and `.rack-segment` clips
the overflow rather than wrapping it). Its fifth control is a native range
slider reading/writing `useMetronomeSettings()` (`src/hooks/CLAUDE.md`) for the
metronome click volume — same non-song-data, its-own-localStorage pattern. The
mute key lives in the editor's transport bar rather than here, so this page
only sets the level.

`EditorPage` wires the transport: it reads `tempo`/`setTempo` from the store,
calls `useMetronomeSettings()`, and passes a `metronome` prop object to
`EditorToolbar` (which renders `MetronomeBar` inside its sticky container). The
bar owns `useMetronome` locally, so `currentBeat` re-renders only the transport,
not the editor tree. The metronome is editor-scoped: navigating to
Settings/Recent Songs unmounts `EditorPage`, closes the AudioContext and stops
the click. That is intentional — there is no app-global transport.

`FeedbackPage`'s form state (`message`/`email`) is local `useState`, not the
Zustand store — it's scratch UI state, not song-draft data, so it correctly
sits outside `useSongActions`/undo-redo entirely. `handleSubmit` calls
`useFeedback()` (`src/hooks/use-feedback.ts`), which posts to
`POST /api/feedback` and already toasts the mapped error on failure — this
component only branches on the boolean it returns to decide whether to reset
the form. It used to be reached from `SiteHeader`'s message icon, but now
lives in the same `editor-toolbar.tsx` ⋮ dropdown group (and native File menu
group) as `SupportPage`/`AboutPage` — see the next paragraph — wired through
`onFeedback` → `navigate("/feedback")` in `editor-page.tsx`.

`AboutPage` is static — no store, no hooks beyond `navigate`. Unlike Settings,
it is **not** reached from a `SiteHeader` icon — it, `FeedbackPage`, and
`SupportPage` share one group at the bottom of `editor-toolbar.tsx`'s ⋮
dropdown (below a separator, since none of them is a File/Edit action) and
the native File menu (`src-tauri/src/lib.rs`, after a separator, before
`Quit`) — `Feedback`, `Support`, `About`, in that order in both places — wired
through `onFeedback`/`onSupport`/`onAbout` → `navigate("/feedback"|"/support"|"/about")`
in `editor-page.tsx`. `DownloadPage` sits at the top of that same dropdown
group (`Get the App` → `onGetApp` → `navigate("/download")`) but is the one
member with **no native File menu counterpart** — deliberate: the desktop
menu only exists inside the installed app, where a download link is largely
redundant, while the web build that needs it has no menu bar at all. Below
the app summary, `AboutPage` also carries a "Get the App" panel whose single
row navigates internally to `/download` — the permanent counterpart to the
web-only, dismissible under-header banner (see `src/components/CLAUDE.md`). `AboutPage` reuses `AppMark` (exported from
`site-header.tsx` with a `className` prop) at a larger size rather than a
second copy of the icon's path data — the same single-source-of-truth
instinct as `EDITOR_SHELL`. Its `APP_VERSION` constant is kept in sync with
`package.json`'s and `tauri.conf.json`'s `version` fields by hand; there's no
build-time injection of it into the frontend today (unlike `APP_MODE`, which is
baked in via `build.rs`), so bump all three together on a version change. Below the app summary (and the "Get the App" panel above), a `rack-panel`
lists contact methods (Facebook page, email, phone) as `rack-inset` link
rows, sourced from `useContact()` (`src/hooks/use-contact.ts`, `GET
/api/contact`) via `contactMethodsFrom()` — falling back to
`PLACEHOLDER_CONTACT_METHODS` (`facebook.com/`, `info@example.com`, a fake
phone number) whenever the fetch hasn't resolved yet, isn't configured, or the
backend simply hasn't set real values — the same "degrade instead of
erroring" idea as `SupportPage`'s `QrCard` `onError` fallback below, just at
the hook layer instead of an `<img>`'s. `phoneNumbers` can be a list, so each
becomes its own row. Each row's
`onClick` calls `preventDefault()` and routes the `href`
through `useOpenExternal()` (`src/hooks/CLAUDE.md`) instead of letting the
`<a>` navigate on its own — the `href` is kept on the element purely for
semantics/right-click-copy, not as the actual navigation mechanism. This
isn't optional styling: inside the Tauri webview, an unhandled `<a
href="https://…">` either has its navigation silently blocked or replaces
the whole app with a blank page (there's nothing at that external origin the
webview is allowed to render), which is exactly what happened here before
this hook existed — clicking any of the three contact links dead-ended on a
blank screen. `mailto:`/`tel:` links need the same treatment, not just
`https://` ones, since the webview intercepts navigation by scheme, not just
by "is this a website." Each row also carries its own copy button (a
`Button` with `variant="ghost" size="icon-sm"`, matching the header's Close
button) wired to `useCopyToClipboard()` (`src/hooks/use-copy-to-clipboard.ts`)
— `ContactMethod` splits `label` (what's shown, e.g. "Facebook Page") from
`copyValue` (what's actually copied, e.g. the URL) since for the Facebook
row those two differ, while for email/phone rows they're the same string.
The `<a>` and the copy `Button` are siblings inside one `rack-inset` row
rather than the whole row being the link, so a copy click doesn't also
trigger `openExternal`. Below the contact panel, a fourth `rack-panel`
labelled **Legal** carries a single **Privacy Policy** row, opened through
the same `useOpenExternal()` hook from `PRIVACY_POLICY_URL`
(`lib/constants.ts`). The policy itself is the static, script-free
`public/privacy.html`, served by the website deploy at
`https://simple-notation-app.vercel.app/privacy.html` — Google Play requires
the same policy to be linked from the store listing *and* from inside the
app, so this row is the in-app half; keep the URL constant in sync if the
site moves to a custom domain.

`SupportPage` shows one donation QR code at a time, picked via a native
`<select>` over `useDonationMethods()`'s list (`GET /api/donation-methods`,
`src/hooks/use-donation-methods.ts`) — an admin manages the real list, QR
images included, entirely through the Filament panel, so there's no
hardcoded option array or local `public/qr/*.png` asset the way this page
used to have; a `.rack-segment` (the pattern `settings-page.tsx` still uses
elsewhere) was deliberately dropped in favor of a plain `<select>` because
the method count is admin-controlled and unbounded, and a segmented control
clips its overflow rather than wrapping it once there are more than a
handful. The page owns picking a default selection (the first method once
the list arrives) in a `useEffect` keyed on `methods` — that's page-level
concern, not the hook's; see that hook's own doc comment for why it exposes
`{ methods, loading, error }` rather than following `use-contact.ts`'s
silent-fallback shape (there's no hardcoded content left to fall back to).
`QrCard`'s `onError` still swaps a failed/slow image load for a generic
placeholder icon rather than a broken-image glyph, keyed on `qrUrl` now
instead of a local path, and still resets its own `failed` state on that
prop changing, for the same reason as before: switching the picker reuses
the same mounted `QrCard` rather than unmounting it, so without the reset a
load failure on one method would incorrectly stick after switching to a
method whose image loads fine. The `qrUrl` is a remote Cloudflare R2 object —
production currently returns `https://pub-ef242f54b3fb4f41b3b84e792a31a3b2.r2.dev/…`
(the older `pub-09e77772218042148d0c6c2217941b38.r2.dev` bucket is kept in the
allowlist for legacy objects) — so those hosts must stay in `img-src` in
**both** `csp` and `devCsp`
(`src-tauri/tauri.conf.json`) — otherwise the webview refuses the image and
the placeholder icon is all that ever shows in a built app, with no other
visible error.

`QrCard` also has a download button beside the method label. It uses the
`qrDownloadUrl` from `GET /api/donation-methods` (the backend's
`GET /api/donation-methods/{id}/qr` proxy) via `useQrDownload()`
(`hooks/use-qr-download.ts`), **not** `qrUrl`: R2 sends no CORS headers, so
fetching the image directly is refused cross-origin, and a plain `<a href>`
would replace the webview with a blank page. The hook fetches the proxy and
saves it (native Save dialog + `writeFile` in Tauri — required on Android,
where blob `<a download>` does nothing — or a blob URL + `<a download>` in
a browser), keeping the uploaded filename from `qrUrl`, and toasts on
failure. The endpoint only needs the already allowed API host in
`connect-src`, so no new CSP entry is required.

Tapping the QR image itself opens a full-screen image viewer (`QrViewer`
in the same file; `viewingQr` state in `SupportPage`) — larger image on a
white panel, method label, a download button, and an X / Escape / backdrop
close, matching `DownloadPage`'s `QrViewer` shape. The thumbnail is only
clickable when the image loaded (`failed` state renders the placeholder
icon instead).

Below that, a donation-confirmation form (name, email, description, a
required screenshot) is local `useState`, same as `FeedbackPage` — and
submits the same way, via `useDonation()` (`src/hooks/use-donation.ts`,
`POST /api/donations`), one step past `useFeedback()`: the screenshot forces
`multipart/form-data`, built by `buildDonationFormData()` (`lib/api.ts`)
rather than the plain JSON `apiRequest()` sends by default (see that
function's doc comment in `lib/api-client.ts` for how it detects a `FormData`
body). The submitted `donationMethodId` is the selected method's `id` from
`useDonationMethods()` — there's no separate slug concept the way there used
to be (`"kpay"`/`"cbpay"`/`"kplus"`) now that the method list itself is
dynamic; Send stays disabled until a method is actually selected, same as
the existing description/screenshot checks.

`DownloadPage` (`/download`) is the "Get the App" page: same fixed
`inset-0 z-50` overlay shape as `AboutPage`, one `rack-panel` card per
platform from `APP_DOWNLOAD_TARGETS` (`lib/app-downloads.ts` — URLs baked
from repo-root `.env`'s `VITE_DOWNLOAD_*_URL` and `VITE_WEB_APP_URL` at build
time, normalized there; icon/copy presentation lives in the page's
`PLATFORM_META`, not the pure target list — the `web` card is labelled
"Use on Web"). Each configured card's button opens its URL through
`useOpenExternal()` and its QR code (`react-qr-code`, inline SVG on a fixed
white field) encodes the same URL — the Android card's QR is the point for
a desktop-browser visitor continuing on their phone. Tapping a card's QR
opens a full-screen viewer (`QrViewer` in the same file; `viewingQr` state
in `DownloadPage`) — large QR on white, the raw URL as mono text, and an
open-link button; X, Escape, or a backdrop click closes it. Button/blurb wording
follows the configured URL's host (`classifyDownloadLink` in
`lib/app-downloads.ts`): Google Play / App Store wording only when the host
really is that store, generic "Download for (platform)" wording for any
other link (direct APK, project page, TestFlight, …). Unconfigured platforms
are grouped into a single "Coming soon" panel of compact rows (2-up at `sm`
and up, no buttons or QRs, hidden entirely once none are pending) rather
than each spending a full card on a disabled button. The card matching
`detectPlatform()` (`lib/platform.ts`) carries a "Your device"
badge. Reached three ways: the web-only under-header banner (`App.tsx`),
the toolbar ⋮ "Get the App" item (`onGetApp` → `navigate("/download")` in
`editor-page.tsx`, shown in every build including the installed app), and
the About page's "Get the App" row. No store, no guard involvement — it
never touches the draft.

## Guard coordination across pages

Only `EditorPage` owns `useUnsavedChangesGuard` — there is exactly one guard
instance for the whole app, matching there being exactly one piece of guardable
state (the song draft). A page that wants to trigger a guarded action elsewhere
(e.g. `RecentSongsPage`'s "open this file" row) does **not** create its own guard
instance — it calls `navigate("/", { state: { openPath } })`, and `EditorPage`
resolves the guarded load in an effect keyed on `useLocation().state`, then
clears that state (`navigate(".", { replace: true, state: null })`) so it can't
refire on a later, unrelated navigation back to `/`. Don't duplicate
`useUnsavedChangesGuard` in a second page; there's nothing for a second instance
to protect that the first doesn't already own, and two instances would mean two
independent confirmation dialogs.

## Recurring support prompt

`EditorPage` renders `SupportPromptDialog` from `fileIo.supportPromptOpen`
(the hook lives in `use-song-file-io.ts` → `use-support-prompt.ts`, and counts
only saves that actually wrote). It opens every 10–20 saves and stays
pending/reopens until explicitly acknowledged — the dialog's own buttons are
the only exits, and `dismissSupportPrompt` both acknowledges the cycle and
starts the next 10–20-save countdown. `EditorPage` also adds
`!fileIo.supportPromptOpen` to `useEditorHistory`'s `enabled` flag, alongside
the guard/format dialogs, so Ctrl+Z can't rewrite the draft behind it. Its
"Go to Support" dismisses first and then navigates to `/support` — the same
destination as the toolbar ⋮ / native File menu entry, not a new route.

## Menu-event-driven navigation

`use-menu-events.ts` (`src/hooks/`) stays router-agnostic — it's a raw event
relay. A page that wants a menu event to navigate elsewhere (e.g. `EditorPage`'s
`onOpenRecentSongs` handler) just calls `navigate(...)` inside the callback it
passes to `useMenuEvents`, same as any other callback. Don't add router-awareness
inside `src/hooks/`.

## The header Share key is registered by `EditorPage`, held by `App`

`SiteHeader` sits outside `<Routes>` but carries a one-tap Share HTML key
(before `ThemeToggle`) that needs the editor hub's state — preview mode,
export tracking, `useSongFileIo`. The key is mobile-only (`isMobilePlatform()`
from `lib/platform.ts`) as well as editor-route-only; desktop has no share
entry point at all. Rather than a second `useSongFileIo`
instance in the header (duplicate support-prompt/dev-mode state, and it
still couldn't know the selected preview mode), `EditorPage` registers a
stable handler with `App` on mount via its `registerShareHtmlHandler` prop
and clears it (`null`) on unmount; `App` holds it in state and passes it to
`SiteHeader`, which renders the key only on `/` while a handler is
registered. `App` wraps the handler as `() => handler` when storing it —
storing a bare function would make React invoke it as a state updater. The
registered wrapper reads the latest closure through a ref (the
`use-menu-events.ts` `handlersRef` shape), because `useSongFileIo`'s
functions aren't memoised and re-registering on every render would churn
`App`'s state on every edit. The key shares HTML directly in the currently
selected preview mode — no format dialog — and fires the `share-html` GA
export event from `editor-page.tsx`.

## Naming and file convention

One file per page, kebab-case, `-page.tsx` suffix, named export matching the
file (`EditorPage`, `RecentSongsPage`). Each page's route is registered in
`App.tsx`'s `<Routes>` — keep that list and this folder's file list in 1:1
correspondence.
