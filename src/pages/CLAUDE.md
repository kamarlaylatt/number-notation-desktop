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
`FeedbackPage` (`/feedback`), `AboutPage` (`/about`), and `SupportPage`
(`/support`).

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
third control, a `.rack-segment` of four "A" buttons rendered at increasing
sizes (so the control previews its own effect), reads/writes
`usePreviewFontSize()` the same way — it also scales PDF export (unlike
Dark Mode/Chord Notation's Switch and two-button segment, this one and the
notation-style segment above it both needed a responsive stack-below-`sm`
layout — see `settings-page.tsx` — because a phone-width row otherwise
squeezes the segment past its min-content width and `.rack-segment` clips
the overflow rather than wrapping it).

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
dropdown (below a separator, since none of the three is a File/Edit action) and
the native File menu (`src-tauri/src/lib.rs`, after a separator, before
`Quit`) — `Feedback`, `Support`, `About`, in that order in both places — wired
through `onFeedback`/`onSupport`/`onAbout` → `navigate("/feedback"|"/support"|"/about")`
in `editor-page.tsx`. `AboutPage` reuses `AppMark` (exported from
`site-header.tsx` with a `className` prop) at a larger size rather than a
second copy of the icon's path data — the same single-source-of-truth
instinct as `EDITOR_SHELL`. Its `APP_VERSION` constant is kept in sync with
`package.json`'s and `tauri.conf.json`'s `version` fields by hand; there's no
build-time injection of it into the frontend today (unlike
`SN_XOR_KEY`/`APP_MODE`, which are baked in via `build.rs`), so bump all three
together on a version change. Below the app summary, a second `rack-panel`
lists contact methods (Facebook page, email, phone) as `rack-inset` link
rows, sourced from `useContact()` (`src/hooks/use-contact.ts`, `GET
/api/contact`) via `contactMethodsFrom()` — falling back to
`PLACEHOLDER_CONTACT_METHODS` (`facebook.com/`, `info@example.com`, a fake
phone number) whenever the fetch hasn't resolved yet, isn't configured, or the
backend simply hasn't set real values — the same "ship the layout ahead of
the real content, degrade instead of erroring" idea as `SUPPORT_OPTIONS`'s QR
`onError` fallback, just at the hook layer instead of an `<img>`'s.
`phoneNumbers` can be a list, so each becomes its own row. Each row's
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
by "is this a website."

`SupportPage` shows one donation QR code at a time, picked via a
`.rack-segment` over `SUPPORT_OPTIONS` (`support-page.tsx`) — the same
segmented-control pattern `settings-page.tsx` uses, chosen over a static
grid so a phone-width screen doesn't have to fit three QR tiles at once. Each
option is expected at a fixed path under `public/qr/` (`kpay.png`,
`cbpay.png`, `kplus.png`); until a given file actually exists, `QrCard`'s
`onError` swaps it for a generic placeholder icon instead of a broken-image
glyph, so the page is safe to ship ahead of the real photos. Drop the real QR
images at those exact paths (same filenames) when they're ready — nothing
else on this page needs to change. `QrCard` also resets its own `failed`
state on `src` change, since switching the segment reuses the same mounted
`QrCard` rather than unmounting it — without that reset, a load failure on
one method would incorrectly stick after switching to a method whose image
loads fine.

Below that, a donation-confirmation form (name, email, description, a
required screenshot) is local `useState`, same as `FeedbackPage` — and
submits the same way, via `useDonation()` (`src/hooks/use-donation.ts`,
`POST /api/donations`), one step past `useFeedback()`: the screenshot forces
`multipart/form-data`, built by `buildDonationFormData()` (`lib/api.ts`)
rather than the plain JSON `apiRequest()` sends by default (see that
function's doc comment in `lib/api-client.ts` for how it detects a `FormData`
body). `SUPPORT_OPTIONS` also carries each option's `method` slug
(`"kpay"`/`"cbpay"`/`"kplus"`) alongside its `label`/`src`, so the wire value
sent to the backend is decoupled from the display label the same way
`DonationMethod` (`lib/api.ts`) is decoupled from it server-side.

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

## Menu-event-driven navigation

`use-menu-events.ts` (`src/hooks/`) stays router-agnostic — it's a raw event
relay. A page that wants a menu event to navigate elsewhere (e.g. `EditorPage`'s
`onOpenRecentSongs` handler) just calls `navigate(...)` inside the callback it
passes to `useMenuEvents`, same as any other callback. Don't add router-awareness
inside `src/hooks/`.

## Naming and file convention

One file per page, kebab-case, `-page.tsx` suffix, named export matching the
file (`EditorPage`, `RecentSongsPage`). Each page's route is registered in
`App.tsx`'s `<Routes>` — keep that list and this folder's file list in 1:1
correspondence.
