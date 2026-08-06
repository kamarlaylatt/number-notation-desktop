import { useState } from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * The CSP nonce `tauri build` stamped onto `index.html`'s inline `<style>`, or
 * `undefined` when there isn't one (dev, and a plain browser).
 *
 * Why this is needed: next-themes implements `disableTransitionOnChange` by
 * injecting a `<style>` element that kills all transitions for one frame. In a
 * bundled app that injection is silently dropped — Tauri nonces every `<style>`
 * in `index.html` (the anti-flash background block) and appends the matching
 * `'nonce-…'` to `style-src`, and per CSP3 a nonce in a directive makes
 * `'unsafe-inline'` inert for elements. Handing next-themes the same nonce (its
 * `nonce` prop, which it puts on that element) is what lets the suppression
 * apply. See the CSP note in `ui/CLAUDE.md` — sonner hit the same rule.
 *
 * Read off the DOM rather than from a `<meta http-equiv>` tag: a bundled app
 * gets its CSP as an **HTTP response header** (`protocol/tauri.rs`), so there is
 * no meta tag to parse and doing so would look right while quietly always
 * yielding `undefined`. The stamped `<style nonce>` is present either way.
 *
 * `.nonce` before `getAttribute`: CSP nonce hiding blanks the content attribute
 * while keeping the IDL value, so `getAttribute` alone returns `""` under the
 * very CSP this exists for. The attribute is the fallback for engines that
 * don't implement hiding.
 */
function tauriStyleNonce(): string | undefined {
  const styled = document.querySelector<HTMLStyleElement>("style[nonce]");
  return styled?.nonce || styled?.getAttribute("nonce") || undefined;
}

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  // Lazy `useState` rather than module scope: one read, on first render, by
  // which point the head has certainly been parsed.
  const [nonce] = useState(tauriStyleNonce);

  return (
    // `nonce` before the spread so an explicit prop from a caller still wins.
    <NextThemesProvider nonce={nonce} {...props}>
      {children}
    </NextThemesProvider>
  );
}
