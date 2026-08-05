import { useEffect, useState } from "react";

/** Below this scroll offset the toolbar is always full-size, regardless of
 *  direction — otherwise the tiniest downward wobble right at the top would
 *  collapse it before there's anything to scroll past. */
const TOP_THRESHOLD_PX = 24;
/** Minimum scroll movement before a direction counts, to ignore the
 *  sub-pixel jitter some trackpads/touchscreens report on a stationary hold. */
const MIN_DELTA_PX = 6;

interface Options {
  /** Only the narrow/mobile layout wants this. The desktop split layout has
   *  room for the full toolbar, and its preview column's sticky offset
   *  (`--editor-chrome-h`, globals.css) is hand-measured assuming the
   *  toolbar's split-mode shape never changes — collapsing it there would
   *  silently invalidate that measurement. */
  enabled: boolean;
}

/**
 * Whether the toolbar should be in its compact form (Key + Undo + Redo +
 * Save only) — true once the user has scrolled down past `TOP_THRESHOLD_PX`
 * and last moved downward, false once they scroll back up or return near the
 * top. `enabled: false` always reports `false` and skips the listener.
 *
 * Reads scroll position from `#app-scroll-root` (App.tsx), not `window` —
 * `html`/`body` are pinned `overflow-hidden` (see the root CLAUDE.md's
 * "document itself never scrolls" note), so `window` never fires a scroll
 * event in this app.
 */
export function useScrollCollapse({ enabled }: Options): boolean {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setCollapsed(false);
      return;
    }
    const container = document.getElementById("app-scroll-root");
    if (!container) return;

    let lastY = container.scrollTop;
    let ticking = false;

    function handleScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = container!.scrollTop;
        const delta = y - lastY;
        if (y <= TOP_THRESHOLD_PX) setCollapsed(false);
        else if (delta > MIN_DELTA_PX) setCollapsed(true);
        else if (delta < -MIN_DELTA_PX) setCollapsed(false);
        lastY = y;
        ticking = false;
      });
    }

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, [enabled]);

  return collapsed;
}
