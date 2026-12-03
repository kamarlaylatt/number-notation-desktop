import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { SettingsIcon, Volume1Icon, XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useChordTabDefault } from "@/hooks/use-chord-tab-default";
import { useMetronomeSettings } from "@/hooks/use-metronome-settings";
import { useNotationStyle } from "@/hooks/use-notation-style";
import { usePreviewFontSize, type PreviewFontSize } from "@/hooks/use-preview-font-size";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";

// Escalating "A" sizes preview the control's own effect — kept modest
// (text-xs..text-lg, not the actual base/lg/xl/2xl values this sets) because
// four buttons at the full escalation don't fit this row's available width;
// `.rack-segment` clips overflow rather than wrapping, so it'd silently crop
// the last button instead of visibly breaking.
const FONT_SIZE_OPTIONS: { value: PreviewFontSize; label: string; className: string }[] = [
  { value: "base", label: "A", className: "text-xs" },
  { value: "lg", label: "A", className: "text-sm" },
  { value: "xl", label: "A", className: "text-base" },
  { value: "2xl", label: "A", className: "text-lg" },
];

/** Full-viewport "page" (see src/pages/CLAUDE.md's page-vs-overlay test),
 *  reached from `SiteHeader`'s gear icon: the dark-mode switch (the header's
 *  own `ThemeToggle` stays as the one-tap shortcut — both just read/write the
 *  same `next-themes` state, so there's nothing to keep in sync), the
 *  chord-notation-style segmented control (`use-notation-style.ts`), the
 *  chord-picker-tab default segmented control (`use-chord-tab-default.ts`),
 *  the preview text-size segmented control (`use-preview-font-size.ts`), and
 *  the metronome volume slider (`use-metronome-settings.ts`) — all separate
 *  global preferences persisted independently of the song draft. */
export function SettingsPage() {
  const navigate = useNavigate();
  const { resolvedTheme, setTheme } = useTheme();
  const { notationStyle, setNotationStyle } = useNotationStyle();
  const { defaultChordTab, setDefaultChordTab } = useChordTabDefault();
  const { fontSize, setFontSize } = usePreviewFontSize();
  const { volume, setVolume } = useMetronomeSettings();
  const [mounted, setMounted] = useState(false);

  // Avoid a flash — the resolved theme is only known on the client.
  useEffect(() => setMounted(true), []);

  const isDark = mounted && resolvedTheme === "dark";
  const onClose = () => navigate("/");

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="rack-label flex items-center gap-2 text-[0.9375rem]">
            <SettingsIcon className="size-4" />
            Settings
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close">
            <XIcon className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className={cn(EDITOR_SHELL, "py-4")}>
          <div className="rack-panel flex items-center justify-between gap-4 p-4">
            <div>
              <div className="font-medium">Dark Mode</div>
              <div className="text-sm text-muted-foreground">
                Switch between the blackface and silverface looks.
              </div>
            </div>
            <Switch
              checked={isDark}
              onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
              aria-label="Toggle dark mode"
            />
          </div>

          {/* Stacked below `sm` for the same reason as the Preview Text Size
              row below: side by side with this row's two-line label, a narrow
              phone squeezes the segment past its min-content width, and
              `.rack-segment` clips overflow rather than wrapping — cropping
              (and making unclickable) part of the "/" button instead of
              visibly breaking. */}
          <div className="rack-panel flex flex-col gap-3 p-4 mt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div>
              <div className="font-medium">Chord Notation</div>
              <div className="text-sm text-muted-foreground">
                Choose how held/repeated beats are shown in the preview.
              </div>
            </div>
            <div className="rack-segment text-xs sm:shrink-0">
              <button
                onClick={() => setNotationStyle("dash")}
                aria-pressed={notationStyle === "dash"}
                aria-label="Dash notation"
                className="py-1.5 px-4"
              >
                -
              </button>
              <button
                onClick={() => setNotationStyle("slash")}
                aria-pressed={notationStyle === "slash"}
                aria-label="Slash notation"
                className="py-1.5 px-4"
              >
                /
              </button>
            </div>
          </div>

          {/* Picker-tab default, stacked below `sm` for the same
              `.rack-segment`-clips-instead-of-wrapping reason as its
              neighbours. */}
          <div className="rack-panel flex flex-col gap-3 p-4 mt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div>
              <div className="font-medium">Chord Picker</div>
              <div className="text-sm text-muted-foreground">
                Choose which tab the chord picker opens on.
              </div>
            </div>
            <div className="rack-segment text-xs sm:shrink-0">
              <button
                onClick={() => setDefaultChordTab("common")}
                aria-pressed={defaultChordTab === "common"}
                className="py-1.5 px-3"
              >
                Common
              </button>
              <button
                onClick={() => setDefaultChordTab("advanced")}
                aria-pressed={defaultChordTab === "advanced"}
                className="py-1.5 px-3"
              >
                Advanced
              </button>
            </div>
          </div>

          {/* Three buttons need more width than the Dark Mode Switch or the
              two-button Chord Notation segment above — side by side with the
              label, that's tight enough on a narrow phone that the label
              crowds the segment past its natural width, and `.rack-segment`
              clips overflow rather than wrapping, silently cropping (and
              making unclickable) whichever button lost the squeeze. Stacking
              below `sm` gives the segment the row's full width instead, where
              `.rack-segment > button`'s `flex: 1 1 0%` divides it evenly. */}
          <div className="rack-panel flex flex-col gap-3 p-4 mt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div>
              <div className="font-medium">Preview Text Size</div>
              <div className="text-sm text-muted-foreground">
                Make the Chords/Lyrics preview text bigger or smaller.
              </div>
            </div>
            <div className="rack-segment sm:shrink-0">
              {FONT_SIZE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  onClick={() => setFontSize(option.value)}
                  aria-pressed={fontSize === option.value}
                  aria-label={`${option.value} preview text size`}
                  className={cn("py-1.5 px-3", option.className)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* Native range rather than a segmented control: volume is a
              continuous value, and the app has no `ui/Slider` primitive. The
              mute key lives in the transport bar; this row only sets the
              persisted level. */}
          <div className="rack-panel flex flex-col gap-3 p-4 mt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div>
              <div className="font-medium">Metronome Volume</div>
              <div className="text-sm text-muted-foreground">
                Set how loud the tempo click is. Mute it from the transport bar.
              </div>
            </div>
            <div className="flex items-center gap-2 sm:shrink-0">
              <Volume1Icon className="size-4 text-muted-foreground" />
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(volume * 100)}
                onChange={(e) => setVolume(Number(e.target.value) / 100)}
                aria-label="Metronome volume"
                className="w-40 accent-primary"
              />
              <span className="w-10 text-right font-chart text-sm">
                {Math.round(volume * 100)}%
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
