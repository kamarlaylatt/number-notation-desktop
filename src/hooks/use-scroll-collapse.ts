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
 *
 * Direction is measured only across events where the scrollable height didn't
 * change, because this hook's own output changes it — see the scroll-anchoring
 * note inside `handleScroll`.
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
    let lastHeight = container.scrollHeight;
    let ticking = false;

    function handleScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = container!.scrollTop;
        const height = container!.scrollHeight;
        // Collapsing shortens the toolbar, which shortens the scrollable
        // content — and Chromium's scroll anchoring then *moves scrollTop by
        // that same amount* to keep the content visually still, firing a scroll
        // event we didn't ask for. Read naively, that reads as the user
        // scrolling up by ~the toolbar's height, so the hook would immediately
        // expand again — which re-grows the content, re-anchors, and fights
        // itself. A fast flick (i.e. any touch scroll on a phone, where
        // momentum delivers the whole gesture at once) ended up expanded with
        // a layout jolt; a slow wheel/trackpad scroll kept feeding positive
        // deltas over the top of it, which is why it looked fine on desktop.
        // Any height change means this event is at least partly self-inflicted,
        // so re-baseline and decide nothing — the user's next real scroll is
        // measured from here. Unrelated height changes (adding a section) land
        // here too, where skipping one direction check is harmless.
        if (height !== lastHeight) {
          lastHeight = height;
          lastY = y;
          ticking = false;
          return;
        }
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
