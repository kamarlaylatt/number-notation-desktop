# CLAUDE.md — src/components/chord-builder

The editor UI. See `../CLAUDE.md` for the component-layer rules and the repo root
`CLAUDE.md` for architecture.

> **When adding new UI patterns or editing existing flows (chord pickers, drag-and-drop,
> dialogs), update this file** — it documents the architectural constraints and
> invariants that keep the editor reliable.

## Ownership

`src/pages/editor-page.tsx` is the stateful hub for the editor screen: it reads
the Zustand store, calls the editor-screen hooks (`useSongActions`,
`useSongFileIo`, `useUnsavedChangesGuard`, `useExportFormatPrompt`,
`useMenuEvents`, `useEditorHistory`), and passes everything down to the
presentational components in this directory. It owns local state for the active
`tab`, `structureTab`, and `previewMode`. **This directory no longer contains any
full-screen "page" components** — those live in `src/pages/` (see
`src/pages/CLAUDE.md`); everything remaining here is either presentational or
owns only ephemeral UI state (open picker, in-progress rename, collapse set),
unchanged from before.

Section mutations arrive as a single `SectionActions` bag (`song.sectionActions`),
so `SectionCard`/`LyricsSectionCard` take one `actions` prop rather than a dozen
callbacks. Add new per-section operations to `SectionActions` in
`use-song-actions.ts` rather than threading another prop.

## All three panes stay mounted

The Chord / Lyrics / Preview panes are all rendered and merely hidden with the
`hidden` class (see the comment at `src/pages/editor-page.tsx:152`). This is
deliberate: local state — open pickers, collapsed sections, half-typed renames —
survives tab switches instead of resetting on remount. **Don't "optimise" this
into conditional rendering.** A consequence to be aware of: the Chord tab and the
Lyrics tab each keep their *own* `collapsedSections` set, so collapsing in one
does not affect the other.

## Responsive: `tab` vs `structureTab`, and the desktop split layout

`useIsSplitLayout()` (`@/hooks/use-media-query`) reports whether the viewport is
`≥lg` (1024px). Below that (mobile/tablet), the toolbar shows two top-level
tabs, Edit/Preview, single `EDITOR_SHELL` column. At `≥lg` the editor and
preview sit side by side; the toolbar's whole tab-bar row disappears
(`EditorToolbar`'s `showTabBar` prop — it's all-or-nothing, not per-button)
because it isn't needed there: Preview is always visible in the right column.

`EditorPage` holds two independent pieces of tab state:

- `tab: EditorTab` ("edit" | "preview") — which pane narrow-mode shows. Has no
  meaning in split mode (both panes are always visible there), and `showTabBar`
  is what hides its toolbar buttons in that mode.
- `structureTab: "edit" | "lyrics"` — which of Chord/Lyrics is shown, via a
  docked folder-tab strip (`.rack-tabs`) at the top of the left/structure
  column. It is deliberately *not* the `.rack-segment` used by
  `EditorToolbar`'s Edit/Preview tab bar, `PreviewPanel`'s mode switch, and the
  chord sheet's Common/Advanced switch: stacked one above the other at phone
  width, a second identical segment read as another Edit/Preview bar. The
  `.rack-tabs` tabs are content-width, sit on a baseline and light by raised
  tab shape rather than an amber fill, which makes the main/sub-view hierarchy
  visible. Both classes keep selection in `aria-pressed` on the child buttons
  and express the lit state in CSS, not a `cn()` branch — restyle the class,
  not the call sites. This control
  renders whenever `isSplit || tab === "edit"` — i.e. always in split mode,
  and only while the narrow-mode Edit tab is active otherwise — and is the
  single source of truth for Chord vs Lyrics in *both* layouts. There's no
  narrow/wide coupling to maintain: switching `tab` to "preview" and back
  leaves `structureTab` untouched, so whichever of Chord/Lyrics you had open
  is still there when you return to Edit.

Because the two states are fully independent, callers only ever set the one
that's actually changing — `setTab` for the toolbar's Edit/Preview buttons and
the empty-preview "Go to Edit" button, `structureTab`'s own `changeStructureTab`
wrapper (not the bare `setStructureTab`) for the folder-tab strip and
`LyricsList`'s `onGoToEdit`. `EditorToolbar` only takes `tab` (for
its own two buttons) — it doesn't need `structureTab` at all: the time-signature
selector is shown unconditionally, on both the Chord and Lyrics structure tabs,
per user feedback that hiding it while editing lyrics was unwanted (a song's
time signature is a property of the whole song, not just the chord view).

`changeStructureTab`/`changePreviewMode` (both local to `editor-page.tsx`) pair
the state setter with a GA4 view-tracking call (`useEditorViewTracking()`,
`src/hooks/CLAUDE.md`) — `setTab` (Edit/Preview) has no such pairing since it's
purely a narrow-layout affordance with no reporting value, but every
`structureTab`/`previewMode` call site goes through the wrapper rather than the
raw setter, so a new one (e.g. a future second "Go to Lyrics" entry point)
should too, or that switch silently won't be counted.

**`ArrangementStrip` renders exactly once**, above the Chord/Lyrics folder-tab
strip, rather than once per pane — it holds no local component
state (just a `dnd-kit` sensors hook derived from props), so a single shared
instance is safe in every layout mode, and it's the same arrangement
regardless of which of Chord/Lyrics/Preview is currently showing.
Its wrapper hides as a whole on the narrow-mode Preview tab
(`!isSplit && tab === "preview"`); in split mode it's never hidden. `SectionList`
and `LyricsList` stay mounted underneath it exactly as before, each in their own
`hidden`-toggled wrapper — **`min-w-0` on both the structure column and the
preview column is load-bearing** — without it the `overflow-x-auto` bar row in
`section-card.tsx` and the `whitespace-nowrap` monospace preview push the flex
item wider than the shell instead of scrolling inside it, which reintroduces
page-level horizontal scroll.

The preview column is `sticky top-[var(--editor-chrome-h)]` in split mode, where
`--editor-chrome-h` (`src/globals.css`) is `--safe-top` plus the combined height
of `SiteHeader` and the sticky `EditorToolbar` **as it renders in split mode** —
i.e. without the tab-bar row but **with** the tempo/metronome transport row, since
`showTabBar` is false there. The transport added ~47px to the old 138px total;
the variable is now `calc(11.75rem + var(--safe-top))` and must be re-measured if
the transport or any other toolbar row changes height. (The
`--safe-top` term is the Android status-bar inset; every top-anchored offset in
the app needs it — see `../CLAUDE.md`.) **This is a hand-maintained
invariant, not a computed one** — if either component's row count or height
changes, re-measure with `preview_inspect` (bounding-box bottom of the toolbar,
at a `≥lg` viewport) and update the variable, the same way
`PANEL_CLOSE_ANIMATION_MS` must track the picker sheet's `duration-[…]` classes.

`chord-picker-sheet.tsx` deliberately stays at `max-w-lg` in every layout mode —
widening a thumb-reach bottom sheet to the split-layout column width would make
its buttons absurdly large for no benefit.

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

## The quick-entry "Type Chord" text box

`chord-picker-sheet.tsx` also has a free-text field above the Degree buttons that
accepts a whole chord (e.g. `Am7/C`, or `1m7/5` in Number mode) and parses it via
`parseChordInput` (`@/lib/music`) — see that file's CLAUDE.md for the parsing
algorithm. It's two-way synced with the buttons: a `useEffect` re-seeds the draft
from `renderChord(currentChord, musicKey)` whenever `currentChord` changes and the
field isn't focused, so clicking Degree/Quality/Base updates the text, and typing
updates the buttons on commit. On blur or Enter, a valid draft calls the single
`onPickChord(chord)` prop — **not** the individual `onPick*` callbacks — because
those each re-merge the *other* current fields (see "whole-chord writes" below);
firing several of them back-to-back for one parsed chord would clobber each other
via stale closures. `onPickChord` (→ `section-card.tsx`'s `pickChord`) writes the
already-complete parsed `Chord` directly. An invalid draft reverts to the current
chord's rendered text instead of committing. Pressing Enter on a *valid* draft also
closes the whole sheet (`onClose()`), since typing a complete chord makes the
button sections below redundant; Enter on invalid text just blurs, leaving the
sheet open so the user can fix it. The field selects all its text on focus
(`e.target.select()` in its `onFocus`, the same pattern as the section-rename
inputs) so typing immediately replaces the current chord. Focus is placed
there automatically whenever the Advanced pane is showing — an effect keyed on
`chordTab` calls `select()` on the field, so opening the sheet on Advanced
(the user's default-tab setting, see above) or switching to it drops the
cursor in with the whole chord selected. That effect is deliberately not a
mount-only one: the field only mounts with the Advanced pane, and on a Common
default it isn't mounted at all when the sheet opens.

One more wrinkle: some chords are enharmonically ambiguous to reconstruct from
typed letter-name text (e.g. in key `Bb`, both degree `5` flatted and degree `4`
sharped render as `"E"` — see `parseChordInput`'s tier-priority note). Committing
therefore no-ops when the draft still equals the current chord's own rendered
text, so merely focusing and blurring the field (or its auto-select-all on open)
can never silently flip a chord to its enharmonic sibling.

## The chord panel opens on Common; the old UI is the Advanced tab

The chord panel is two views behind one `.rack-segment` switch, defaulting to
**Common**: a curated grid of one-tap chords imported from
`ESSENTIAL_CHORDS` in `@/lib/music` (diatonic triads, the common sevenths
`1⁷`/`1maj7`/`4⁷`/`5⁷`, and the borrowed `1m`/`2`/`♭3`/`3`/`4m`/`♭6`/`6`/`♭7`
— parallel-minor colours plus the major II/III/VI secondary dominants; Triads
follow pop-progression order `1`/`5`/`6m`/`3m`/`4`/`2m`, while Sevenths and
Borrowed are ordered by root, C→B, natural before flat on the same letter).
The whole pre-tabs UI — Type Chord, Degree,
Accidental, Quality, Custom Quality, Base — is unchanged and lives behind
**Advanced**. The time-signature panel deliberately gets no tabs; it renders
from `panel.type === 'timesig'` and never reads `chordTab`.

- A Common button calls `onPickChord` with an already-complete `Chord` (the
  same no-merge handler the quick-entry field uses, **not**
  `pickDegree`/`pickQuality`) and **closes the sheet** — one tap for the common
  case. Tapping the chord the beat already holds skips the write entirely so it
  can't spend an undo step, but still closes.
- The lit button is the current chord, compared by `renderChord` output rather
  than by field equality: `{ note: '1' }` and `{ note: '1', quality: 'maj' }`
  are the same chord and must light the same button.
- **Editing this set is a `music.ts` change, not a component change** —
  `ESSENTIAL_CHORDS` is domain data, grouped by role (`Triads` / `Sevenths` /
  `Borrowed`), and `music.test.ts` golden-tests its rendered labels for key `C`
  plus distinctness across all twelve keys and Number mode.
- `switchChordTab` commits the Advanced pane's Type Chord draft **only while
  that input still holds focus** (`chordDraftRef.current ===
  document.activeElement`). Two engine behaviours meet here: unmounting a
  focused input fires no blur at all, so the draft would vanish; and WebKit
  (the desktop macOS webview) does not move focus when a button is clicked, so
  it is still focused at that moment. In Chromium the click blurs the field
  first, the blur handler has already committed, and a second commit would push
  a duplicate undo step from a stale `currentChord` prop — the activeElement
  check is what separates the two engines. Don't replace it with a
  `chordDraftFocused` state read; that state update hasn't re-rendered yet when
  the click handler runs, so it still reads `true`.
- `chordTab` is local state seeded from the `defaultChordTab` prop. That prop
  is the user's setting, read once by `EditorPage` from `useChordTabDefault()`
  (`src/hooks/CLAUDE.md`) and threaded down `SectionList` → `SectionCard` →
  here so the sheet stays presentational. Because the sheet remounts per beat,
  every beat's sheet opens on the configured tab — which is the point of the
  setting; the tab a user picks *within* one sheet never carries over to the
  next.

## The picker sheet needs its target to still exist

`SectionCard` gates the sheet on `panelTargetExists` as well as `panel`, because
the sheet is keyed per beat and therefore does **not** remount when the structure
changes underneath it. An undo (or a file opened while it's up) can delete the bar
it points at, leaving it re-rendering with `currentChord === null` and a draft
seeded from the vanished chord — it degrades rather than crashes, but shows a
stale chord it can no longer commit. The guard covers both panel kinds, since a
`timesig` panel can lose its bar the same way.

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
- **Section rename inputs select-all on focus** (`section-card.tsx` and
  `lyrics-section-card.tsx`), via a plain `onFocus={e => e.target.select()}`
  alongside their existing `autoFocus` — so typing immediately replaces the
  whole name rather than inserting at a cursor position, matching the chord
  quick-entry field's select-all-on-open below. `onChange` still drives
  `nameVal`, so typing over the selection works exactly like typing into any
  other selected text.
- **Never write free text to the store on every keystroke.** This is now a
  correctness rule, not a preference: the store's setters record undo history, so
  a keystroke-per-write input means the browser's own Ctrl+Z inside that field
  fires `input` → `onChange` → a *new* history entry, growing the undo stack
  instead of shrinking it (and `use-editor-history.ts` steps aside inside text
  fields precisely so native undo can work there). `draft-input.tsx` packages the
  pattern for an always-visible field — the toolbar's title and style inputs use
  it, as does the transport's BPM field (with its optional `normalize` hook to
  clamp/reject a draft before commit, and `inputMode="numeric"`). The three
  click-to-edit fields above still implement it inline; they could adopt
  `DraftInput` but haven't been converted.
  Its two subtleties, if you touch it: `blur()` dispatches its handler
  *synchronously*, so Escape sets a **ref** (not state) to tell the blur handler
  to discard, and Enter merely blurs rather than committing — making blur the
  single commit point so Enter can't commit twice.
- **Chord edits are whole-chord writes.** `updateBeat` replaces the chord, so
  `pickAccidental`/`pickQuality`/`pickBaseDegree` all re-pass the other fields
  explicitly. If you add a field to `Chord`, you must thread it through *every*
  `pick*` handler in `section-card.tsx` or that field will be silently dropped
  when the user touches an unrelated control. Rests (`note === '-'`) drop all
  other fields by design. `pickChord` (backing the quick-entry text box and the
  Common tab's one-tap buttons, see below) is the one handler that doesn't
  re-merge anything — it's only ever called with an already-complete `Chord`
  from `parseChordInput` or a curated `ESSENTIAL_CHORDS` entry, so it writes it
  straight through.
- **The section keeps one blank bar at the end.** Writing a real chord into a
  section's last bar auto-appends a fresh blank bar (policy lives in
  `updateBeat`, `hooks/use-song-actions.ts` — see `hooks/CLAUDE.md`), so the
  "keep writing" flow never needs a "+ Bar" click. If a blank bar already
  follows the edited one, nothing is added; rest writes don't grow the section.
  Don't add the same append logic to `section-card.tsx`'s `pick*` handlers — the
  single `updateBeat` choke point is what keeps it one undo step.
- Toggling the Base switch off calls `onPickBaseDegree('-')`, which clears both
  `baseDegree` and `baseAccidental` — the switch is not just a visual affordance.

## Preview modes

`PREVIEW_MODES` from `@/lib/music` drives both the `PreviewPanel` toggle and the
`ExportFormatDialog` grid, so adding a mode there lights up both (PDF, HTML,
Share PDF, Share HTML and Copy text); the native Export submenu carries
Export PDF/HTML and Share PDF/HTML items too, and each has a matching toolbar
dropdown item. Each of the four views in `preview-panel.tsx`
formats the output of `renderArrangement()` (or `renderLyricsOnly()`); the
chord/lyric alignment maths belongs in `lib/music.ts`, not here. `PreviewPanel`
returns `null` on an empty arrangement, and `EditorPage` separately renders an
empty state — both guards exist.

`PreviewPanel` also takes a `notationStyle` prop (from `EditorPage`'s
`useNotationStyle()`, `src/hooks/CLAUDE.md`) for the "dash vs slash"
rest-notation preference, threaded through `ModeContent` to `ChordsView`/
`ChordsAndLyricsView` only — those are the two views that ever show a rest as
filler. Each applies `withNotationStyle()` (`@/lib/music`) to a bar's chord
array right before joining it into display text; `CleanLyricsView` and
`LyricsOnlyView` don't take the prop at all, since they never show rests. See
`src/lib/CLAUDE.md` for why this substitution can't happen earlier, inside
`renderArrangement()` itself.

`PreviewPanel` also takes a `fontSize` prop (`EditorPage`'s
`usePreviewFontSize()`, `src/hooks/CLAUDE.md`), threaded through `ModeContent`
to **all four** views this time — every one of them renders chord/lyric
content a user might want bigger. The `FONT_SIZE_CLASSES` table at the top of
`preview-panel.tsx` maps each `PreviewFontSize` to a `{ main, secondary,
tagHeight, lineGap, rowGap }` class set: `main` is the size a view's primary
line uses (`ChordsView`'s chords, `ChordsAndLyricsView`'s lyric line,
`CleanLyricsView`'s word line, `LyricsOnlyView`'s lyric lines); `secondary` is
one Tailwind step down, for a line that's already smaller at the base size
(`ChordsAndLyricsView`'s linked-chords line, `CleanLyricsView`'s chord tags) —
scaling it by the same step keeps that size *relationship* intact rather than
letting it catch up to the main line as everything grows. `tagHeight` only
exists because `CleanLyricsView`'s chord tags sit in a fixed-height row
(originally a bare `h-4`) for vertical alignment with the word below; it grows
in step with `secondary` so a larger tag doesn't clip. `lineGap`/`rowGap`
scale the vertical space *between* lines (a `space-y-*`/`gap-y-*` per-section
container: a chord row above its lyric line, consecutive Clean L/Lyrics
lines, a Chords bar row wrapping onto a second visual line) — on user
feedback that a bigger `fontSize` still felt cramped, because that spacing was
a fixed value that didn't grow with the text around it. Add a new size by
extending this one table, not by threading more props into the views
themselves.

The panel body is `.readout` — an inset display surface with its own
`--readout-bg` / `--readout-fg` / `--readout-dim` tokens, deliberately
independent of page chrome so it stays legible in both themes. Text inside it
should use `text-readout-dim` for secondary content, **not**
`text-muted-foreground`, which is tuned against page chrome instead. This is
why `ChordTokens` dims a rest with `text-readout-dim` rather than
`text-muted-foreground` — `BarSeparator`'s line color (`bg-signal`) borrows the
`--signal` token instead, which isn't used anywhere else in the app, so bars
get their own hue distinct from both the chord accent (`--primary`) and the
rest tone (`--readout-dim`).

`PreviewPanel` also owns a local `fullscreen` boolean (not lifted to
`EditorPage`, since there's exactly one trigger for it — the `Maximize2Icon`
button next to the mode-switch segment control). When true it renders a second,
additional overlay using the same `fixed inset-0 z-50` / `rack-brushed` header /
`EDITOR_SHELL`-wrapped-content look as `src/pages/recent-songs-page.tsx`, but it
deliberately stays a portalled overlay rather than becoming a route — see
`src/pages/CLAUDE.md`'s page-vs-overlay test: closing it must return to exactly
the editor state the user left, with nothing to navigate "back" from. The
overlay intentionally has no mode-switch toolbar of its own — it just re-renders
whatever `mode` was already active via a shared `ModeContent` helper, so the
four-way view switch isn't duplicated between the inline panel and the overlay.
**It's rendered via `createPortal(…, document.body)`, not in place** —
`PreviewPanel` itself lives inside the sticky/`overflow-y-auto` preview column
(`src/pages/editor-page.tsx`), and a `position: fixed` descendant of a
`position: sticky` + `overflow` ancestor gets its paint and hit-testing clipped
to that ancestor in Chromium even though `getBoundingClientRect` still reports
full-viewport size — the overlay would render invisibly/unclickable behind the
column's own content without the portal.

**`PreviewScrollControls` (`preview-scroll-controls.tsx`) adds the nearly
invisible up/down keys that scroll the preview surface itself.** They sit at
`opacity-10` while idle (a visible circle would sit on top of the chart and
hide lyrics/chords), rise to 60% on hover and 100% while pressed or
keyboard-focused, and are `size-22` (88px) specifically so the large touch
target stays easy to find and hit despite the faint paint. It is rendered
twice —
at the end of the inline `PreviewPanel` root, and inside the fullscreen
overlay's content — and each instance discovers its own scroll surface by
walking up to the nearest ancestor whose computed `overflow-y` is `auto`/
`scroll`, instead of taking a ref. That's deliberate: the same component lives
in three different scrollers (the `#app-scroll-root` page in the narrow layout,
the sticky preview column in the split layout, and the fullscreen overlay's own
body), so a ref would have to be plumbed through every context — don't hoist it
above `PreviewPanel`.

The wrapper is `sticky bottom-[calc(1rem+var(--safe-bottom))] h-0`, with the
buttons absolutely positioned inside it. Sticky rather than fixed is
load-bearing: a `position: fixed` descendant of the split layout's
sticky+`overflow-y-auto` preview column is clipped to that column in Chromium
(the same clipping that forces the fullscreen overlay through a portal, above),
and `fixed` would also pin to the viewport instead of the panel in narrow mode.
The zero height keeps the control out of layout, so showing or hiding it can't
change `scrollHeight` and feed back into its own scrollability test — don't
give the wrapper a real height or conditionally unmount it; the hidden keys are
`display: none` while the measured wrapper stays mounted.

Interaction: a quick tap steps 60% of the visible scrollport over two full
seconds, using a smoothstep curve so the glide starts and ends gently — a
player mid-song can afford one tap, and the movement must stay followable
rather than reading as a fast jump. Holding past 240ms switches to a slow
(~24 px/s) continuous creep for hands-free read-ahead, stopping on release or
at an edge. It is pointer-based
(`pointerdown`/`pointerup` plus pointer capture) so a tap doesn't become a
`click` double-step; keyboard/assistive activation arrives as a `click` with
`detail === 0` and takes the same step. The keys hide entirely when the
discovered surface has no vertical overflow, disable at their respective edge,
and respect `prefers-reduced-motion` by stepping instantly.

**Bars/chords/rests are per-token spans, not a joined string — colored via
`ChordTokens`, separated via `BarSeparator`.** `ChordsView` and
`ChordsAndLyricsView` (`preview-panel.tsx`) each render a bar as a flex row:
`ChordTokens` (in the same file) turns a bar's raw chord array into one
`text-primary` span per sounding chord and one `text-readout-dim` span per rest
— color is decided from the *raw* `'-'` sentinel, before `withNotationStyle`
maps it to the display glyph, since the mapped value can't be checked by
style-agnostic equality (see `src/lib/CLAUDE.md`). `BarSeparator`
(`bar-separator.tsx`) replaces the old literal `|`/`||` characters with a real
CSS vertical rule (`self-stretch` inside a flex row with `items-stretch`, so
its height tracks the row's own line box rather than a font glyph's
cap-height); its `variant="double"` renders two rules with a small **fixed**
gap between them, deliberately independent of the surrounding bar-to-bar
spacing, so a double bar reads as one tight mark rather than two spread-out
single bars. `ChordsView` uses `double` for the leading/trailing bar of a
line; `ChordsAndLyricsView` never does — it has no double-bar concept, only a
single trailing separator after every bar.

Inter-token spacing that used to be a literal joined `sep` string (`'  '`/`' '`,
`≥sm`/narrow) is now a flex `gap` utility on `ChordTokens`' wrapper span. This is
also why these two views changed from `whitespace-pre` to `whitespace-nowrap`:
flex `gap` is never collapsed regardless of `white-space`, so the
whitespace-collapse problem `whitespace-pre` used to guard against no longer
exists here — `whitespace-nowrap` now serves a different, still-necessary
purpose, keeping a whole bar (tokens + trailing separator) as one atomic
`inline-flex` unit so a wrapped line only ever breaks *between* bars, never
inside one. `CleanLyricsView` still uses `nowrap` for its own, unrelated
reason — there it holds a word and its stacked chords together, not spacing
chords apart — and is otherwise untouched by any of this.

## The section status LED

`SectionCard` and `LyricsSectionCard` both take an `inArrangement` prop and
render a `.led` that is `.led-on` when true. It answers a question the UI
otherwise hides: a section can be written and never placed in the arrangement,
so it never plays. `EditorPage` derives the set once
(`arrangedSectionIds`, memoised on `song.arrangement`) and passes it through
`SectionList` / `LyricsList`; the cards never read the store themselves, per the
layering rule in `../CLAUDE.md`.

The metronome transport's beat LEDs are the **second** intentional use: one
`.led` per beat, the downbeat amber (`.led-on`), beats 2..N green
(`.led-signal.led-on`, using `--signal`), with `.led-beat` shortening the base
`.led`'s 200 ms fade to 80 ms so the flash stays crisp at high BPM. They are
functional, not decorative — don't add a third always-on LED use without a
signal to carry.

## The tempo/metronome transport

`metronome-bar.tsx` is the tempo transport row inside `EditorToolbar`'s sticky
`EDITOR_SHELL` div, between Row 2 and Row 3. It carries no "Tempo" word label
— the metronome icon anchors it — to keep the narrow toolbar compact; screen
readers still get "Tempo in beats per minute" from the BPM field's
`aria-label`. It is presentational (props from
`EditorPage`: `bpm`, `beatsPerBar`, `volume`, `muted`, `onBpmChange`,
`onToggleMute`) but calls `useMetronome` itself, like `PreviewPanel` calls
`useMediaQuery` — beat state must stay local or the whole editor would re-render
on every beat.

- BPM uses `DraftInput` with `normalize`/`inputMode`; invalid text reverts and
  `parseBpmInput` clamps 20–400. One commit = one undo step. The well is
  flanked by −/+ step keys: 1 BPM per press, `clampBpm`-ed, and `disabled` at
  the 20/400 bounds. A step cancels any pending tap session first (so the tap
  timer's deferred commit can't overwrite it); each press is one `setTempo` →
  one undo step.
- Tap tempo collects `performance.now()` timestamps, shows a local preview, and
  commits once after the 2 s `TAP_RESET_MS` quiet window (or when play is
  pressed). That is what keeps a 4-tap gesture to one undo step, not four.
- LEDs: one per `defaultTimeSig[0]` beat; downbeat amber, others green
  (`--signal`); the current beat comes from the hook's rAF queue.
- The bar is hidden with `collapsed && !playing` via the `hidden` class, never
  conditional rendering, so an in-progress BPM draft survives a scroll collapse.
- `EditorPage` owns `useMetronomeSettings` (volume/muted/toggleMuted) and passes
  them down; the settings are localStorage, not song data.

## The Key control can be heard

The speaker key at the end of the `KeyControl` cluster (both Row 2 and the
collapsed Row 1 stand-in) plays the current key's major tonic triad through
`useKeyPreview()` — pitch math in `lib/key-preview.ts`. Choosing a key or
pressing ± stays silent; only the explicit speaker key sounds, and it is
disabled in "Number" mode (no named tonic). `EditorPage` owns the hook and
passes `onPreviewKey` through `EditorToolbar`, so the toolbar stays
presentational — don't move the hook or its `AudioContext` into `KeyControl`.
The speaker key is a fifth 24px control on the collapsed Row 1; the 360px fit
note under "Toolbar / menu parity" still applies.

## The toolbar collapses on scroll, in the narrow layout only

`EditorPage` computes `toolbarCollapsed` via `useScrollCollapse({enabled:
!isSplit})` and passes it to `EditorToolbar` as `collapsed`. While true, the
title and Row 2 (key/time/style) hide, as does the transport row when the
metronome is stopped. While the metronome is playing, the transport stays
visible (its own local `playing` state) so the stop key and beat LEDs remain
reachable; stopping hides it again. That leaves the compact row: Key on the
left, Undo/Redo/Save/Menu grouped on the right (`ml-auto` on that group, rather
than relying on the title's `flex-1` to do the pushing, since the title is
exactly what's hidden), plus the transport's own line while playing. Scrolling
back up (or returning near the top) restores the rest. Three things
deliberately stay visible through the collapse rather than joining the hide
list:

- **Row 3's Edit/Preview toggle** — the only way to switch panes in the narrow
  layout; hiding it would strand the user on whichever pane they scrolled
  away on.
- **The transport row while the metronome is playing** — its stop key and beat
  LEDs must remain reachable; it hides once playback stops.
- **The Menu (⋮) dropdown** — losing New/Open/Recent Songs/Export while
  scrolled would be a real capability gap on a device with no menu bar
  (Android), not just a visual compaction.

Two things about this were only ever wrong on a physical phone, both worth
knowing before touching it:

- The toolbar sticks to `--header-h`, **not** `top-14` — the header is taller
  than its `h-14` by the Android status-bar inset, so a literal offset slid the
  whole collapsed row under the header and made Key/Undo/Redo/Save/Menu
  untappable. See `../CLAUDE.md`'s safe-area note.
- Collapsing changes the page's scroll height, and Chromium's scroll anchoring
  answers that by moving `scrollTop` — which the collapse hook used to read as
  the user scrolling back up. See `hooks/CLAUDE.md`.

It's implemented as `hidden`-class toggling, not conditional rendering: the
title and style fields are `DraftInput`s holding an uncommitted local draft,
and unmounting one mid-edit would silently discard it (only blur commits, and
removal from the tree fires no blur). Getting everything onto one line means
Row 2 hides in its entirety rather than just its Time/Style children, and
`KeyControl` gets a second, stand-in instance inside Row 1 for that state —
cheap since it holds no state of its own. See `editor-toolbar.tsx`'s
file-level comment and `use-scroll-collapse.ts` for the mechanics.

## Toolbar / menu parity

Android has no native menu bar, so every File **and Edit** action must be
reachable from `editor-toolbar.tsx` too. `onSave` is currently wired to both the
standalone save button and a dropdown item; `New`, `Open`, `Recent Songs`
(`isTauri()`-gated, see below), `Export PDF`, `Export HTML`, `Share PDF`, `Share HTML`, `Copy text`, and `Export JSON`
(dev-gated, see below) live in the dropdown. Anything new added to the Rust
menu needs a toolbar counterpart here. `Share HTML` is the one exception
with a second, header-level entry point: `SiteHeader`'s standalone Share key
before `ThemeToggle` (editor route and mobile platform only) shares HTML in
one tap in the currently selected preview mode, skipping the format dialog —
see `src/components/CLAUDE.md` and `src/pages/CLAUDE.md` for how `EditorPage`
registers that handler through `App`.

The dropdown is visually grouped by `DropdownMenuSeparator`s into: (1) `New
song`/`Open song`/`Recent Songs` — ways to change which song is loaded; (2)
`Save`/`Export PDF`/`Export HTML` (plus the dev-gated `Export JSON` and
`Migrate Legacy Songs…`) — writing the current song to a file, `Save` back to
`currentFilePath` and the exports as a new file in the chosen format; `Save`
is **first** in this group, not last, so the most common file action isn't
buried under the export formats; (3) `Share PDF`/`Share HTML`/`Copy text` —
sending the current song out through the OS share sheet or the clipboard
rather than writing a file the user keeps; (4)
`Get the App`/`Feedback`/`Support`/`About` — app-level navigation, not a file operation at
all (see below). Keep new items in whichever group matches this grouping's
logic rather than appending to the end of the list.

`Get the App`, `Feedback`, `Support`, and `About` are the four dropdown items that aren't
File/Edit actions — app-level navigation to `DownloadPage`
(`src/pages/download-page.tsx`), `FeedbackPage`
(`src/pages/feedback-page.tsx`), `SupportPage` (`src/pages/support-page.tsx`),
and `AboutPage` (`src/pages/about-page.tsx`). `Feedback`/`Support`/`About`
are also in the native File menu (after a separator, before `Quit`, in that
same order) instead of a `SiteHeader` icon, on request; `Get the App` is
deliberately **toolbar-only** with no native-menu counterpart — the desktop
menu exists only inside the installed app, where a download link is largely
redundant, and the web build that needs it has no menu bar. `Feedback` used to be a
`SiteHeader` icon like Settings still is; it moved into this group rather
than staying there. All four sit behind the same `DropdownMenuSeparator` at
the bottom of the dropdown to read as "not a file operation" despite living
in the same menu; `onGetApp`/`onFeedback`/`onSupport`/`onAbout` are plumbed through
`EditorPage` to `navigate("/download")`/`navigate("/feedback")`/`navigate("/support")`/
`navigate("/about")` exactly like `onOpenRecentSongs`. `Get the App` shows
in every build (including the installed app); only the under-header banner
for the same page is web-only (gated on `!isTauri()` in `App.tsx`).

`Undo`/`Redo` are the Edit menu's two items and appear as icon buttons in toolbar
row 1, before Save — always visible rather than in the dropdown, since they're the
most-repeated actions in the app. They're the only `disabled` buttons in this
directory; the dimming comes from `.rack-key:disabled` in `globals.css`, not a
`disabled:` utility at the call site. Row 1 fits all four keys plus the title
input down to 360px (verified) — check that again if you add a fifth.

Two deliberate divergences from the rest of the parity table: the native Edit
items carry **no accelerator** (a native `CmdOrCtrl+Z` fires globally and would
pre-empt text-field undo inside the webview — `use-editor-history.ts` binds the
keyboard with the focus-awareness that needs), and they stay **permanently
enabled** while the toolbar buttons grey out, because `refresh_menu` rebuilds the
whole menu whenever recents change and enabled-state would have to be re-applied
every time. The frontend no-ops on an empty stack.

The File menu's `Save` item is the mirror-image case: it **does** carry a native
accelerator (`CmdOrCtrl+S`, built via `MenuItemBuilder` in `build_menu` rather
than the plain `.text(id, label)` shorthand every other item uses), because
Ctrl+S has no competing meaning inside a focused text field to pre-empt — it
just fires the same `menu-save` event `onSave` already handles, with no
frontend keydown listener needed. Desktop-only, like the rest of the native
menu; Android reaches Save through the toolbar button alone.

`Recent Songs` is wrapped in `isTauri()` and hidden entirely in a plain
browser — unlike `Open song` and `Save` below, it has no browser-safe
equivalent to fall back to: `use-recent-songs.ts`'s `getRecentFiles()` is
backed by the `get_recent_files` Rust command, and a per-session file the
browser fallback just read (see `hooks/CLAUDE.md`) isn't a real path a future
session could reopen the way desktop/Android recents are. It's the one item
with no per-file quick-open counterpart in the
dropdown — it navigates to `RecentSongsPage` (`src/pages/recent-songs-page.tsx`)
rather than opening a path directly, mirroring the desktop File menu's separate
`"recent-songs"` item (distinct from the existing `Recents` submenu, which still
quick-opens a path by filename and is untouched). It's a `fixed inset-0 z-50`
overlay that takes over the whole viewport, since a recent-files list with
title/filename/full path per row benefits from full width on desktop too, not
just mobile thumb-reach — but unlike `chord-picker-sheet.tsx`'s bottom sheet or
the small `AlertDialog`-based dialogs, it's an actual route, not a
component-local overlay (see `src/pages/CLAUDE.md`'s page-vs-overlay test).
Navigating there (`navigate("/recent-songs")`) is not destructive and isn't
guarded; picking a row navigates back to `/` with the chosen path in router
state, and `EditorPage`'s own guard resolves the load from there — see
`src/pages/CLAUDE.md`'s "Guard coordination across pages" for why the guard
isn't invoked from the Recent Songs screen itself.

Both `onSave` entry points (`editor-toolbar.tsx`), and `Open song`, are shown
unconditionally now — none of the three is gated on `isTauri()` any more.
`saveSong`/`saveSongAs` fall back to a plain browser download of the `.sn`
bytes (`downloadSongFile()`, same shape as `Export PDF`'s fallback) instead
of the native `save()` dialog, and `openFile()` falls back to a hidden
`<input type="file">` instead of the dialog plugin — see `hooks/CLAUDE.md`'s
"Browser fallback for PDF/HTML/JSON export, and now Open (and Save)". None of
this was ever blocked on the `.sn` codec itself, which has had no Tauri
dependency since it moved to plain JS (see root `CLAUDE.md`) — only on
wiring a browser-side equivalent for each dialog.

`Export JSON` and `Migrate Legacy Songs…` are the two exceptions to strict
parity: both are wired the same way as the other actions (a native menu item
on desktop, a dropdown item here), but additionally gated on `isDevMode`
(`EditorToolbar`'s `isDevMode` prop, from `fileIo.isDevMode`) — a build-time
`APP_MODE=development` flag, not a platform check (see root `CLAUDE.md`). So
unlike every other row here, these two are intentionally invisible in
ordinary desktop/Android builds, not just in a plain browser. `Migrate Legacy
Songs…` opens a multi-file picker and re-saves each selected `.sn` file that
was still in the pre-migration XOR'd format, in place — see
`hooks/CLAUDE.md`'s `use-song-file-io.ts` entry and
`src/lib/legacy-sn-migration.ts`.

Guarded vs unguarded matters: `New`, `Open`, and open-recent go through
`guard.withGuard(...)`; plain `Save`/`Save As` do not. Wire new destructive
actions through the guard.
