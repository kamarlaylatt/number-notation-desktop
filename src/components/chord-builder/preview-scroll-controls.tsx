import { useEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** A tap travels this fraction of the visible scrollport — roughly the next
 *  chunk of lyrics/chords while keeping some of the current line in view. */
const TAP_STEP_RATIO = 0.6;
/** Glide duration for one tap. Deliberately slow and eased at both ends: a
 *  player mid-song can afford a single tap, and needs to be able to follow
 *  the chart as it slides rather than losing their place on a fast jump. */
const TAP_ANIMATION_MS = 2000;
/** A press held longer than this becomes a continuous slow scroll; anything
 *  shorter is a tap and steps once on release. */
const HOLD_DELAY_MS = 240;
/** Continuous scroll speed while held. Deliberately slow: a lyric/chord line
 *  is roughly 24-28px tall, so this advances about one line a second. */
const HOLD_SPEED_PX_PER_S = 24;
/** Treat "within a pixel" as the edge, so sub-pixel scroll positions don't
 *  leave a button looking enabled but doing nothing. */
const EDGE_EPSILON_PX = 1;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Nearest ancestor that actually scrolls vertically. `PreviewPanel` is
 * mounted inside three different scroll surfaces — `#app-scroll-root` in the
 * narrow layout (the document itself never scrolls, see root CLAUDE.md), the
 * sticky preview column in the split layout, and the fullscreen overlay's own
 * `overflow-y-auto` body — so the control discovers its scroller from the DOM
 * instead of taking a ref. It must not be hoisted above `PreviewPanel` for
 * exactly this reason.
 *
 * Walking up from here never crosses `.readout` (it's a sibling): that
 * element is `overflow-x-auto`, which makes computed `overflow-y` `auto` too,
 * and it can never scroll vertically.
 */
function findScrollContainer(start: HTMLElement | null): HTMLElement | null {
  let node = start?.parentElement ?? null;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
    node = node.parentElement;
  }
  return null;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

interface Metrics {
  scrollable: boolean;
  atTop: boolean;
  atBottom: boolean;
}

const INITIAL_METRICS: Metrics = { scrollable: false, atTop: true, atBottom: true };

/* The keys are deliberately near-invisible while idle (10%) so they never
   obscure the lyrics/chords underneath; the surface comes up on hover, press
   and keyboard focus. At 88px (`size-22`) the touch target is very large and
   easy to find even though the button is barely painted. */
const BUTTON_CLASS = cn(
  "flex size-22 items-center justify-center rounded-full",
  "border border-border/60 bg-card/60 text-foreground",
  "touch-none select-none transition-opacity",
  "opacity-10",
  "enabled:hover:opacity-60",
  "enabled:active:opacity-100",
  "focus-visible:opacity-100",
  "disabled:opacity-5",
);

/**
 * Translucent up/down keys that scroll the preview surface itself. Rendered
 * as a zero-height `sticky bottom-0` box at the end of the panel so it stays
 * pinned to the bottom of whichever element is scrolling without becoming
 * `position: fixed` — a fixed descendant of the split layout's
 * sticky+overflow preview column is clipped to that column in Chromium (see
 * `preview-panel.tsx`'s fullscreen portal comment), and fixed would also pin
 * to the wrong box in the narrow layout once the panel scrolls out of view.
 *
 * Interaction is pointer-based rather than click-based: a quick tap steps by
 * 60% of the viewport on a two-second, smoothstep-eased glide — one touch
 * mid-song has to stay followable — and holding past `HOLD_DELAY_MS` switches
 * to the slow continuous creep for hands-free read-ahead. Keyboard/assistive
 * activation arrives as a `click` with `detail === 0` and takes the same step.
 */
export default function PreviewScrollControls() {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState<Metrics>(INITIAL_METRICS);
  const metricsRef = useRef(metrics);
  const animationRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdingRef = useRef(false);
  const pressedRef = useRef(false);

  // Track whether there is anything to scroll, and the two edge states that
  // disable the keys. Scroll events don't bubble, so listen in the capture
  // phase; `ResizeObserver` on the content wrapper catches mode/font-size
  // changes, which alter the height without firing a scroll.
  useEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;

    let scroller: HTMLElement | null = findScrollContainer(anchor);
    let frame = 0;

    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        scroller = findScrollContainer(anchor);
        const maxScroll = scroller ? scroller.scrollHeight - scroller.clientHeight : 0;
        const next: Metrics = scroller
          ? {
              scrollable: maxScroll > EDGE_EPSILON_PX,
              atTop: scroller.scrollTop <= EDGE_EPSILON_PX,
              atBottom: scroller.scrollTop >= maxScroll - EDGE_EPSILON_PX,
            }
          : INITIAL_METRICS;

        const prev = metricsRef.current;
        if (
          prev.scrollable !== next.scrollable ||
          prev.atTop !== next.atTop ||
          prev.atBottom !== next.atBottom
        ) {
          metricsRef.current = next;
          setMetrics(next);
        }
      });
    };

    const onScroll = (event: Event) => {
      if (event.target === scroller) measure();
    };

    measure();
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);

    const observer = new ResizeObserver(measure);
    observer.observe(anchor.parentElement ?? anchor);
    if (scroller) observer.observe(scroller);

    return () => {
      cancelAnimationFrame(frame);
      // A hold or tap animation may still be in flight if the panel unmounts
      // mid-gesture (New/Open, arrangement emptied, route change); cancel
      // directly through the refs rather than through the helpers so the
      // effect keeps an empty dependency list.
      if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, []);

  function stopAnimation() {
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
  }

  function clearHoldTimer() {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }

  function step(direction: 1 | -1) {
    const scroller = findScrollContainer(anchorRef.current);
    if (!scroller) return;
    stopAnimation();

    const maxScroll = scroller.scrollHeight - scroller.clientHeight;
    const target = Math.max(
      0,
      Math.min(maxScroll, scroller.scrollTop + direction * scroller.clientHeight * TAP_STEP_RATIO),
    );
    const start = scroller.scrollTop;
    if (prefersReducedMotion() || Math.abs(target - start) < EDGE_EPSILON_PX) {
      scroller.scrollTop = target;
      return;
    }

    const startedAt = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / TAP_ANIMATION_MS);
      // Smoothstep rather than ease-out: the easy-out curve front-loads most
      // of the travel, which reads as a fast flick even over a full second.
      // Starting and ending gently keeps the whole glide readable.
      const eased = progress * progress * (3 - 2 * progress);
      scroller.scrollTop = start + (target - start) * eased;
      animationRef.current = progress < 1 ? requestAnimationFrame(tick) : null;
    };
    animationRef.current = requestAnimationFrame(tick);
  }

  function startHold(direction: 1 | -1) {
    const scroller = findScrollContainer(anchorRef.current);
    if (!scroller) return;
    stopAnimation();
    holdingRef.current = true;

    let last = performance.now();
    const tick = (now: number) => {
      // Clamp dt so a backgrounded tab doesn't jump the page on return.
      const dt = Math.min(now - last, 50) / 1000;
      last = now;
      const before = scroller.scrollTop;
      scroller.scrollTop = before + direction * HOLD_SPEED_PX_PER_S * dt;
      if (scroller.scrollTop === before) {
        // Clamped at an edge; stop rather than spin until release.
        animationRef.current = null;
        holdingRef.current = false;
        return;
      }
      animationRef.current = requestAnimationFrame(tick);
    };
    animationRef.current = requestAnimationFrame(tick);
  }

  function handlePointerDown(direction: 1 | -1, event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pressedRef.current = true;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // No active pointer to capture (synthetic events, some assistive
      // input): the gesture still works, it just won't get the release
      // outside the button's own bounds.
    }
    stopAnimation();
    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      startHold(direction);
    }, HOLD_DELAY_MS);
  }

  function handlePointerUp(direction: 1 | -1) {
    // The primary button only — a right/middle-click pointerup must not step.
    if (!pressedRef.current) return;
    pressedRef.current = false;
    clearHoldTimer();
    if (holdingRef.current) {
      holdingRef.current = false;
      stopAnimation();
      return;
    }
    step(direction);
  }

  /** Cancel/lost-capture: clean up without treating the release as a tap. */
  function handlePointerEnd() {
    pressedRef.current = false;
    clearHoldTimer();
    if (holdingRef.current) {
      holdingRef.current = false;
      stopAnimation();
    }
  }

  /** Pointer taps already stepped on `pointerup`; only keyboard/assistive
   *  activation (`detail === 0`) reaches here as a real activation. */
  function handleClick(direction: 1 | -1, event: ReactMouseEvent<HTMLButtonElement>) {
    if (event.detail === 0) step(direction);
  }

  return (
    <div
      ref={anchorRef}
      className="sticky bottom-[calc(1rem+var(--safe-bottom))] z-20 h-0"
    >
      <div
        className={cn(
          "absolute bottom-0 right-6 flex flex-col gap-3",
          !metrics.scrollable && "hidden",
        )}
      >
        <button
          type="button"
          aria-label="Scroll preview up"
          title="Scroll up"
          disabled={!metrics.scrollable || metrics.atTop}
          onPointerDown={(event) => handlePointerDown(-1, event)}
          onPointerUp={() => handlePointerUp(-1)}
          onPointerCancel={handlePointerEnd}
          onLostPointerCapture={handlePointerEnd}
          onClick={(event) => handleClick(-1, event)}
          onContextMenu={(event) => event.preventDefault()}
          className={BUTTON_CLASS}
        >
          <ChevronUpIcon className="size-9" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Scroll preview down"
          title="Scroll down"
          disabled={!metrics.scrollable || metrics.atBottom}
          onPointerDown={(event) => handlePointerDown(1, event)}
          onPointerUp={() => handlePointerUp(1)}
          onPointerCancel={handlePointerEnd}
          onLostPointerCapture={handlePointerEnd}
          onClick={(event) => handleClick(1, event)}
          onContextMenu={(event) => event.preventDefault()}
          className={BUTTON_CLASS}
        >
          <ChevronDownIcon className="size-9" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
