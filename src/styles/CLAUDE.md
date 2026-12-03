# CLAUDE.md — src/styles

Currently just `shadcn-tailwind.css`, imported from `src/globals.css` (the real
entry point, one level up, not in this directory).

## It's vendored, not authored

The header comment says it plainly: this is a copy of `shadcn@4.8.0`'s
`dist/tailwind.css`, kept because newer shadcn releases no longer ship that file
as a standalone artifact. **The shadcn CLI is not a project dependency and must
not be run** (`npx shadcn add ...` etc.) — it would scaffold Radix-based
components that don't match the Base UI primitives actually used in
`src/components/ui/` (see that directory's CLAUDE.md). Treat this file as a
manually-maintained asset: edit the keyframes/utilities directly if a new one is
needed, don't try to regenerate it from the CLI.

## No `tailwind.config.js` — Tailwind v4, CSS-first config

There's no JS config file anywhere in the repo. All theme tokens are declared as
CSS custom properties in `src/globals.css`'s `@theme inline` block and `:root`/
`.dark` selectors, using `oklch(...)` colour values. This file supplies the
`@keyframes` (`accordion-down`/`accordion-up`) and any custom utility classes
those `@theme inline` tokens reference. When adding a new semantic colour or
animation, add the CSS variable in `globals.css` and, if it needs a keyframe or
utility Tailwind doesn't generate by default, put that here rather than
reaching for a config file that doesn't exist.

## Dark mode is a class variant, not a media query

`globals.css` declares `@custom-variant dark (&:is(.dark *))`, and `next-themes`
(wired in `theme-provider.tsx`, toggled from `theme-toggle.tsx`) is what applies
the `.dark` class to the root element. Anything styled in this file that should
differ in dark mode needs a `.dark &` (or `dark:` utility) rule.

The one `prefers-color-scheme` rule in the project lives in `index.html`'s inline
`<style>`, and it only paints the boot background. `next-themes` can't help there
— its class lands after the bundle executes, so without that rule the window
shows white for the first frame. If you change `--background` in `globals.css`,
update the sRGB literals in `index.html`, `src-tauri/tauri.conf.json`
(`backgroundColor`), and `src-tauri/gen/android/.../values/colors.xml` to match.

## The rack vocabulary lives in `globals.css`, not here

The redesign's shared surface treatments — `.rack-panel`, `.rack-brushed`,
`.rack-label`, `.rack-key`, `.rack-inset`, `.rack-segment`, `.rack-tabs`,
`.led`/`.led-on`, `.readout`, `.cn-toast` — are in `globals.css`'s `@layer components` block,
alongside the tokens they read. Reach for those instead of re-deriving a bevel or
an engraved label at a call site.

Ordering matters when composing them with utilities: Tailwind sorts `utilities`
after `components`, so `bg-primary` at a call site beats `.rack-key`'s own
background without needing `!important`. Several call sites rely on this.
