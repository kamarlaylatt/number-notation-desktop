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
  `default | outline | secondary | ghost | destructive | link`, sizes
  `default | xs | sm | lg | icon | icon-xs | icon-sm | icon-lg`. Extend the
  `cva` map rather than passing one-off classes at call sites. Note that much of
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
- `sonner.tsx` bridges the toast theme to our CSS variables via `--normal-bg`
  etc. and reads the active theme from `next-themes`. Toasts are triggered by
  `toast()` calls from the hooks layer, not from components.

## CSP constraint

`style-src` allows `'unsafe-inline'` specifically because Base UI, dnd-kit, and
sonner inject inline styles; `script-src` does **not** allow it. Keep any new
primitive free of inline `<script>` or `eval`-style dynamic code, or it will work
in `npm run dev` and break under `tauri build`.
