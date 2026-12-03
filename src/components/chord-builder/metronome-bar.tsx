import { useEffect, useRef, useState } from "react";
import {
  MetronomeIcon,
  MinusIcon,
  PlayIcon,
  PlusIcon,
  SquareIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";

import DraftInput from "@/components/chord-builder/draft-input";
import { useMetronome } from "@/hooks/use-metronome";
import { TEMPO_MAX, TEMPO_MIN } from "@/lib/constants";
import {
  bpmFromTapTimestamps,
  clampBpm,
  normalizeBeatsCount,
  parseBpmInput,
  TAP_RESET_MS,
} from "@/lib/metronome";
import { cn } from "@/lib/utils";

export interface MetronomeBarProps {
  bpm: number;
  beatsPerBar: number;
  volume: number; // 0..1
  muted: boolean;
  /** The narrow toolbar's scroll-collapse state; the bar stays visible while
   *  playing even when this is true. */
  collapsed: boolean;
  onBpmChange: (bpm: number) => void;
  onToggleMute: () => void;
}

/**
 * The editor's tempo transport row: BPM entry flanked by −/+ step keys,
 * play/stop, per-beat LEDs, tap tempo and mute. The row carries no "Tempo"
 * word label — the metronome icon anchors it — to save horizontal space in
 * the narrow toolbar.
 *
 * It owns `useMetronome` locally rather than receiving `playing`/`currentBeat`
 * from `EditorPage`: beat state changes up to ~7 times/s, and lifting it to the
 * page hub would re-render every section and bar on every beat.
 *
 * The bar is hidden with CSS (not unmounted) while the narrow toolbar is
 * collapsed and the metronome is stopped, for the same reason the title/style
 * fields are: the BPM field is a `DraftInput` holding an uncommitted draft, and
 * unmounting it would silently discard the user's typing.
 */
export default function MetronomeBar({
  bpm,
  beatsPerBar,
  volume,
  muted,
  collapsed,
  onBpmChange,
  onToggleMute,
}: MetronomeBarProps) {
  const { playing, currentBeat, toggle } = useMetronome({
    bpm,
    beatsPerBar,
    volume,
    muted,
  });
  const [tapPreview, setTapPreview] = useState<number | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const tapTimerRef = useRef<number | null>(null);

  function clearTapTimer() {
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
  }

  /** One store write and therefore one undo step per tap session. */
  function commitTapSession() {
    clearTapTimer();
    const estimate = bpmFromTapTimestamps(tapTimesRef.current);
    tapTimesRef.current = [];
    if (estimate !== null) onBpmChange(estimate);
  }

  function cancelTapSession() {
    clearTapTimer();
    tapTimesRef.current = [];
    setTapPreview(null);
  }

  function handleTap() {
    const now = performance.now();
    const times = tapTimesRef.current;

    // A gap longer than the reset window starts a new session; drop any
    // preview from the previous one so a single new tap can't leave stale BPM
    // text on screen until the next commit.
    if (times.length > 0 && now - times[times.length - 1] > TAP_RESET_MS) {
      times.length = 0;
      setTapPreview(null);
    }
    times.push(now);

    // The median barely moves past a handful of taps; keep the array bounded.
    if (times.length > 8) times.shift();

    const preview = bpmFromTapTimestamps(times);
    if (preview !== null) setTapPreview(preview);

    // The quiet window that ends the session is also the commit debounce:
    // tapping 4 times produces one `onBpmChange`, not four undo entries.
    clearTapTimer();
    tapTimerRef.current = window.setTimeout(commitTapSession, TAP_RESET_MS);
  }

  function handleTogglePlay() {
    // "Tap, tap, tap, play" should use the tapped tempo immediately. The first
    // scheduled beat may still use the old prop value for at most one beat
    // while the store update lands.
    if (tapTimesRef.current.length >= 2) commitTapSession();
    toggle();
  }

  // Once the store catches up with the tap preview, drop it so the field
  // follows undo/redo/file loads again.
  useEffect(() => {
    if (tapPreview !== null && tapPreview === bpm) setTapPreview(null);
  }, [bpm, tapPreview]);

  // Discard a pending tap on unmount rather than writing to the store during
  // teardown.
  useEffect(() => {
    return () => {
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
    };
  }, []);

  const beats = normalizeBeatsCount(beatsPerBar);
  const displayBpm = tapPreview ?? bpm;
  const litBeat = playing && currentBeat >= 0 ? currentBeat % beats : -1;

  /** One BPM per press, clamped to the shared 20–400 range. Any pending tap
   *  session is discarded first, so the tap timer's deferred commit can't
   *  overwrite the step; each press is one `setTempo` and one undo step. */
  function stepBpm(delta: number) {
    cancelTapSession();
    onBpmChange(clampBpm(displayBpm + delta));
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border/60 py-1.5",
        collapsed && !playing && "hidden"
      )}
    >
      <div className="flex items-center gap-1">
        <MetronomeIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />

        <button
          type="button"
          onClick={() => stepBpm(-1)}
          disabled={displayBpm <= TEMPO_MIN}
          className="rack-key p-1.5"
          title="Decrease tempo"
          aria-label="Decrease tempo"
        >
          <MinusIcon className="size-3.5" />
        </button>

        <div className="rack-inset flex items-center gap-1 px-2 py-1">
          <DraftInput
            value={String(displayBpm)}
            onCommit={(raw) => {
              cancelTapSession();
              const parsed = parseBpmInput(raw);
              if (parsed !== null) onBpmChange(parsed);
            }}
            normalize={(raw) => {
              const parsed = parseBpmInput(raw);
              return parsed === null ? null : String(parsed);
            }}
            inputMode="numeric"
            aria-label="Tempo in beats per minute"
            className="w-10 bg-transparent text-center font-chart text-sm outline-none"
          />
          <span className="rack-label text-[0.625rem] text-muted-foreground">BPM</span>
        </div>

        <button
          type="button"
          onClick={() => stepBpm(1)}
          disabled={displayBpm >= TEMPO_MAX}
          className="rack-key p-1.5"
          title="Increase tempo"
          aria-label="Increase tempo"
        >
          <PlusIcon className="size-3.5" />
        </button>
      </div>

      <button
        type="button"
        onClick={handleTogglePlay}
        className="rack-key p-1.5"
        title={playing ? "Stop metronome" : "Start metronome"}
        aria-label={playing ? "Stop metronome" : "Start metronome"}
        aria-pressed={playing}
      >
        {playing ? <SquareIcon className="size-3.5" /> : <PlayIcon className="size-3.5" />}
      </button>

      <div
        className="flex items-center gap-1"
        aria-hidden="true"
        title={`Beat indicator, ${beats} beats per bar`}
      >
        {Array.from({ length: beats }, (_, index) => (
          <span
            key={index}
            className={cn(
              "led led-beat",
              index > 0 && "led-signal",
              index === litBeat && "led-on"
            )}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={handleTap}
        className="rack-key rack-label px-2 py-1 text-[0.625rem]"
        title="Tap tempo"
        aria-label="Tap tempo"
      >
        Tap
      </button>

      <button
        type="button"
        onClick={onToggleMute}
        className="rack-key ml-auto p-1.5"
        title={muted ? "Unmute metronome" : "Mute metronome"}
        aria-label={muted ? "Unmute metronome" : "Mute metronome"}
        aria-pressed={muted}
      >
        {muted ? <VolumeXIcon className="size-3.5" /> : <Volume2Icon className="size-3.5" />}
      </button>
    </div>
  );
}
