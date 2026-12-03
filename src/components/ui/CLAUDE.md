# CLAUDE.md — src/components/ui

Generic primitives. See `../CLAUDE.md` for the component-layer rules.

> **When adding new primitives, update this file** — document the Base UI atoms they
> wrap and any design-system conventions they introduce.

## These are Base UI, not Radix

The primitives wrap [`@base-ui/react`](https://base-ui.com) — `AlertDialog` from
`@base-ui/react/alert-dialog`, `Menu` from `@base-ui/react/menu`, `Button` from
`@base-ui/react/button`. They are shadcn-*styled*, so the API looks familiar, but
Base UI's structure and attribute names differ from Radix's. When adding or
editing a primitive, follow the Base UI docs, not shadcn/Radix snippets:

- **Anatomy** is `Root → Portal → Backdrop / Positioner → Popup`. There is no
  `Content`; positioning is a separate `Positioner` element (see
  `dropdown-menu.tsx`, which bundles Portal + Positioner + Popup into one
  `DropdownMenuPortal` export).
- **Animation** hooks off `data-[starting-style]` / `data-[ending-style]`, *not*
  Radix's `data-[state=open]` / `data-[state=closed]`.
- **Highlighted menu items** are styled via `data-[highlighted]` (see
  `DropdownMenuItem`), not Radix's `data-[highlighted]`/`data-[state]` pairing.
- Prop types come from the primitive's own namespace
  (`AlertDialogPrimitive.Popup.Props`, `MenuPrimitive.Item.Props`), so spread
  `...props` and let those types flow through instead of hand-rolling interfaces.

**The shadcn CLI is not a dependency and must not be used here** — it would emit
Radix-based components. `src/styles/shadcn-tailwind.css` is a vendored copy of
`shadcn@4.8.0`'s `dist/tailwind.css` (newer versions no longer ship it), imported
from `src/globals.css`. Add new primitives by hand.

## Conventions

- Re-export the root under a friendlier alias at the bottom of the file
  (`AlertDialogRoot as AlertDialog`, `DropdownMenuRoot as DropdownMenu`) and use
  named exports.
- Always merge incoming `className` through `cn()` so consumers can override.
- Style with semantic tokens (`bg-popover`, `text-popover-foreground`,
  `border-border`) — never raw colours. Overlays use `z-50`.
- `button.tsx` is the only `cva` component: variants
  `default | outline | secondary | ghost | on-primary | destructive | link`, sizes
  `default | xs | sm | lg | icon | icon-xs | icon-sm | icon-lg`. Extend the
  `cva` map rather than passing one-off classes at call sites. `on-primary` is
  the ghost treatment recoloured for a **filled `--primary` surface** (today
  only the light-mode `SiteHeader` brand bar): it inherits `primary-foreground`,
  hovers with a translucent wash of it, uses a `primary-foreground` focus ring,
  and restores the ordinary ghost colours under `dark:` (where that surface is
  a graphite faceplate instead). Note that much of
  `chord-builder/` uses plain `<button>` with inline Tailwind instead of this
  component; that's existing style, not a bug to fix wholesale — those get the
  same press physics from the `.rack-key` class in `globals.css`.
- The filled variants carry a bevel shadow, and the shared base has
  `active:shadow-none` next to `active:translate-y-px`: the catch-light along a
  key's top edge vanishes as it travels, which is what sells the press. A new
  filled variant should carry the bevel too; `ghost` and `link` deliberately
  don't.
- `AlertDialog`'s backdrop uses `bg-scrim`, not `bg-black/50` — a black wash is
  nearly invisible over the graphite background.
- `switch.tsx` wraps `Switch` from `@base-ui/react/switch` (`Root` + `Thumb`).
  Styled as a recessed track (`.rack-inset`'s bevel, inlined rather than via the
  class since the track also needs the `data-[checked]` colour swap) that
  fills with `bg-primary` when on — state comes from Base UI's `data-checked`/
  `data-unchecked` attributes on `Root`, not a Radix `data-state`. Used by
  `SettingsPage`'s dark-mode toggle.
- `sonner.tsx` bridges the toast theme to our CSS variables via `--normal-bg`
  etc. and reads the active theme from `next-themes`. Toasts are triggered by
  `toast()` calls from the hooks layer, not from components. Its `offset`/
  `mobileOffset` props add `--safe-bottom` (the Android navigation-bar inset) to
  the default 16px — **keep both.** A toast is `position: fixed`, so unlike page
  content it can't be scrolled out from under a system bar: at the bare 16px the
  "Song saved" confirmation renders behind the navigation bar on a phone and is
  never seen, while looking perfect on desktop and in a browser where the inset
  is 0. Sonner writes `--offset-*` above 600px and `--mobile-offset-*` below it,
  so setting only one leaves half the widths broken.

## CSP constraint

`style-src` allows `'unsafe-inline'` for the inline `style` **attributes** Base UI
and dnd-kit set; `script-src` does **not** allow it. Keep any new primitive free
of inline `<script>` or `eval`-style dynamic code, or it will work in
`npm run dev` and break under `tauri build`.

**`'unsafe-inline'` does not cover an injected `<style>` element in a bundled
app** — don't rely on it. `tauri build` stamps `nonce="__TAURI_STYLE_NONCE__"`
onto every `<style>` in `index.html` (currently the anti-flash background block)
and appends the matching `'nonce-…'` to `style-src` at runtime; per CSP3 a nonce
in a directive makes `'unsafe-inline'` inert for *elements*, so any stylesheet a
library injects with `document.createElement("style")` is silently dropped. Only
in the bundle: `dev`/`tauri dev` serve `index.html` straight from Vite, so it has
no nonce and everything works — the classic "works in dev, broken after build".

This is why `main.tsx` imports `sonner/dist/styles.css`: Vite then bundles those
rules into the app's own CSS asset, which loads from `'self'` and is unaffected.
Without it the toaster renders with `position: static`/`z-index: auto` and every
toast lays out just past the bottom of the page, where `body { overflow: hidden }`
means it can never be scrolled to — saving looks like it did nothing. **If you add
a dependency that injects its own stylesheet, import that stylesheet the same
way** rather than loosening the CSP or reaching for
`dangerousDisableAssetCspModification`.

A library that lets you *hand it* the nonce can be fixed that way instead —
`../theme-provider.tsx` reads the stamped nonce off the DOM and passes it to
next-themes, which is what keeps `disableTransitionOnChange` working in a build.
Note it reads `style[nonce]`, **not** a `<meta http-equiv>` tag: a bundled app
receives its CSP as an HTTP response header, so there is no meta tag to parse.
