import {
  FileJsonIcon,
  FilePlusIcon,
  FileCodeIcon,
  FileTextIcon,
  FolderOpenIcon,
  EllipsisVertical,
  ClipboardCopyIcon,
  DownloadIcon,
  HandCoinsIcon,
  HistoryIcon,
  InfoIcon,
  MessageSquareIcon,
  Redo2Icon,
  RefreshCwIcon,
  SaveIcon,
  Share2Icon,
  Undo2Icon,
  Volume2Icon,
} from "lucide-react";
import { EDITOR_SHELL } from "@/lib/constants";
import { KEY_OPTIONS, TIME_SIGNATURES, formatKeyLabel } from "@/lib/music";
import { isTauri } from "@/lib/platform";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import DraftInput from "@/components/chord-builder/draft-input";
import MetronomeBar, { type MetronomeBarProps } from "@/components/chord-builder/metronome-bar";

export type EditorTab = "edit" | "preview";
export type StructureTab = "edit" | "lyrics";

/** The "− [key] +" cluster, shared between its normal home in Row 2 and its
 *  stand-in inside Row 1 while the toolbar is collapsed (see `collapsed`
 *  below) — extracted so those two spots can't drift apart, not to avoid a
 *  few lines of JSX. It holds no state of its own, so having two DOM
 *  instances (one hidden) is harmless. The trailing speaker key is an
 *  explicit, on-demand preview: choosing a key stays silent. */
function KeyControl({
  musicKey,
  onKeyChange,
  onTranspose,
  onPreviewKey,
}: {
  musicKey: string;
  onKeyChange: (key: string) => void;
  onTranspose: (direction: 1 | -1) => void;
  onPreviewKey: () => void;
}) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      <span className="rack-label mr-0.5 text-[0.6875rem] text-muted-foreground">Key</span>
      <button
        onClick={() => onTranspose(-1)}
        className="rack-key w-6 h-6 flex items-center justify-center font-chart leading-none"
        title="Transpose down"
      >
        −
      </button>
      <select
        value={musicKey}
        onChange={(e) => onKeyChange(e.target.value)}
        className="rack-inset px-2 py-1 font-chart text-sm"
      >
        {KEY_OPTIONS.map((k) => (
          <option key={k} value={k}>{formatKeyLabel(k)}</option>
        ))}
      </select>
      <button
        onClick={() => onTranspose(1)}
        className="rack-key w-6 h-6 flex items-center justify-center font-chart leading-none"
        title="Transpose up"
      >
        +
      </button>
      <button
        type="button"
        onClick={onPreviewKey}
        disabled={musicKey === "Number"}
        className="rack-key w-6 h-6 flex items-center justify-center"
        title={musicKey === "Number" ? "Choose a key to hear its chord" : "Hear the key chord"}
        aria-label="Play the key chord"
      >
        <Volume2Icon className="size-3.5" />
      </button>
    </div>
  );
}

interface Props {
  title: string;
  onTitleChange: (title: string) => void;
  tab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  musicKey: string;
  onKeyChange: (key: string) => void;
  onTranspose: (direction: 1 | -1) => void;
  /** Plays the current key's tonic chord — the speaker key beside the picker. */
  onPreviewKey: () => void;
  defaultTimeSig: [number, number];
  onDefaultTimeSigChange: (ts: [number, number]) => void;
  style: string;
  onStyleChange: (style: string) => void;
  /** Tempo/metronome transport row. The bar owns its own playback state; these
   *  are the song tempo, persisted volume/mute preferences, and callbacks.
   *  `collapsed` comes from this toolbar's own prop, not this object. */
  metronome: Omit<MetronomeBarProps, "collapsed">;
  onSave: () => void;
  onNew: () => void;
  onOpen: () => void;
  onOpenRecentSongs: () => void;
  onExportPdf: () => void;
  onExportHtml: () => void;
  onSharePdf: () => void;
  onShareHtml: () => void;
  onExportJson: () => void;
  onMigrateLegacySongs: () => void;
  onCopyText: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onAbout: () => void;
  onSupport: () => void;
  onFeedback: () => void;
  /** App-level navigation like the three above: the "Get the App" page. Shown
   *  unconditionally (including inside the installed app) as the permanent
   *  counterpart to the web-only under-header download banner. */
  onGetApp: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Build-time developer flag (APP_MODE=development) — gates the
   *  "Export JSON" action, which dumps the raw song data for debugging. */
  isDevMode: boolean;
  /** False in the desktop split layout, where Preview is always visible
   *  alongside the editor and Chord/Lyrics live in a local control in the
   *  structure column instead — neither of these two tabs is needed there. */
  showTabBar: boolean;
  /** True once the user has scrolled down past the top of the page in the
   *  narrow layout (`use-scroll-collapse.ts`). Hides everything except Key,
   *  Undo, Redo, and Save — always `false` in the split layout. See the
   *  "Collapsing on scroll" note below for why this hides via CSS rather
   *  than by not rendering these elements. */
  collapsed: boolean;
}

/**
 * Sticky toolbar under the SiteHeader: title, file actions, key/time, the
 * tempo/metronome transport, and tabs.
 *
 * The transport (`MetronomeBar`) is the one row whose collapse rule is
 * `collapsed && !playing`: while the click is running its stop key and beat
 * LEDs stay reachable. It hides via CSS, never conditional rendering, because
 * its BPM field holds an uncommitted `DraftInput` draft — same rule as the
 * title/style fields below.
 *
 * Collapsing on scroll: while `collapsed` (narrow layout only, see
 * `use-scroll-collapse.ts`), Row 1's title and all of Row 2 hide, leaving the
 * compact row: Key (left) — Undo, Redo, Save, Menu (right, grouped so `ml-auto`
 * has one edge to pin rather than spreading each button individually). The
 * transport row hides too when the metronome is stopped, but stays visible
 * while it is playing (its own local state), so the stop key and beat LEDs
 * remain reachable. Row 3's Edit/Preview toggle stays put regardless, since
 * it's the only way to switch panes in the narrow layout and hiding it would
 * strand the user on whichever pane they scrolled away on; the Menu dropdown
 * stays too, since losing New/Open/Export while scrolled would be a real
 * capability gap, not just a compaction. Hiding the title is a `hidden` class, not conditional
 * rendering — it's a `DraftInput` holding an uncommitted local draft, and
 * unmounting it mid-edit (e.g. the user starts typing, then scrolls) would
 * discard that draft, since only a blur commits it and removal from the tree
 * fires no blur event. Row 1 (title/actions) and Row 2 (key/time/style) are
 * ordinarily two separate lines; collapsing to a single line means Row 2
 * hides in its entirety and `KeyControl` gets a second, stand-in
 * instance inside Row 1 rather than Row 1 growing to wrap Row 2's content —
 * `KeyControl` has no state of its own, so the extra DOM node is free.
 */
export default function EditorToolbar({
  title,
  onTitleChange,
  tab,
  onTabChange,
  musicKey,
  onKeyChange,
  onTranspose,
  onPreviewKey,
  defaultTimeSig,
  onDefaultTimeSigChange,
  style,
  onStyleChange,
  metronome,
  onSave,
  onNew,
  onOpen,
  onOpenRecentSongs,
  onExportPdf,
  onExportHtml,
  onSharePdf,
  onShareHtml,
  onExportJson,
  onMigrateLegacySongs,
  onCopyText,
  onUndo,
  onRedo,
  onAbout,
  onSupport,
  onFeedback,
  onGetApp,
  canUndo,
  canRedo,
  isDevMode,
  showTabBar,
  collapsed,
}: Props) {
  return (
    // Continues the header's faceplate rather than sitting on the rails — the
    // two together read as one piece of chrome. The sticky offset is
    // `--header-h` (globals.css) — SiteHeader's `h-14` *plus* the Android
    // status-bar inset it pads itself by. Hardcoding `top-14` here buries this
    // row under the header by the inset's height on a phone, which is not
    // reproducible in a browser (see src/components/CLAUDE.md).
    <div className="sticky top-[var(--header-h)] z-30 border-b bg-card/95 backdrop-blur-sm">
      <div className={cn(EDITOR_SHELL, "py-2 space-y-1.5")}>
        {/* Row 1: title + actions */}
        <div className="flex items-center gap-2">
          <DraftInput
            value={title}
            onCommit={onTitleChange}
            aria-label="Song title"
            placeholder="Untitled song"
            className={cn(
              "flex-1 min-w-0 bg-transparent font-display text-base font-semibold tracking-tight placeholder:font-normal placeholder:text-muted-foreground outline-none",
              collapsed && "hidden"
            )}
          />
          {/* Stands in for Row 2's Key control while collapsed, so it lands on
              the same line as Undo/Redo/Save instead of a second, near-empty
              row underneath — Row 2 itself is fully hidden in that state. */}
          {collapsed && (
            <KeyControl musicKey={musicKey} onKeyChange={onKeyChange} onTranspose={onTranspose} onPreviewKey={onPreviewKey} />
          )}
          {/* `ml-auto` rather than relying on the title's `flex-1` to push this
              group to the right edge: the title is hidden while collapsed, so
              without its own margin this group would sit packed right next to
              the Key control instead of pinned to the far side. */}
          <div className="flex items-center gap-2 ml-auto shrink-0">
            {/* Undo/Redo need a toolbar home regardless of the native Edit menu —
                Android has no menu bar at all (see CLAUDE.md's parity rule). */}
            <button
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo"
              aria-label="Undo"
              className="rack-key text-sm p-1.5 shrink-0"
            >
              <Undo2Icon className="size-3.5" />
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo"
              aria-label="Redo"
              className="rack-key text-sm p-1.5 shrink-0"
            >
              <Redo2Icon className="size-3.5" />
            </button>
            <button
              onClick={onSave}
              title="Save"
              className="rack-key text-sm p-1.5 shrink-0"
            >
              <SaveIcon className="size-3.5" />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger
                title="Menu"
                className="rack-key text-sm p-1.5 shrink-0"
              >
                <EllipsisVertical className="size-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuPortal>
                <DropdownMenuItem onClick={onNew}>
                  <FilePlusIcon className="size-3.5" />
                  New song
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onOpen}>
                  <FolderOpenIcon className="size-3.5" />
                  Open song
                </DropdownMenuItem>
                {isTauri() && (
                  <DropdownMenuItem onClick={onOpenRecentSongs}>
                    <HistoryIcon className="size-3.5" />
                    Recent Songs
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onSave}>
                  <SaveIcon className="size-3.5" />
                  Save
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onExportPdf}>
                  <FileTextIcon className="size-3.5" />
                  Export PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onExportHtml}>
                  <FileCodeIcon className="size-3.5" />
                  Export HTML
                </DropdownMenuItem>
                {isDevMode && (
                  <DropdownMenuItem onClick={onExportJson}>
                    <FileJsonIcon className="size-3.5" />
                    Export JSON
                  </DropdownMenuItem>
                )}
                {isDevMode && (
                  <DropdownMenuItem onClick={onMigrateLegacySongs}>
                    <RefreshCwIcon className="size-3.5" />
                    Migrate Legacy Songs…
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onSharePdf}>
                  <Share2Icon className="size-3.5" />
                  Share PDF…
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onShareHtml}>
                  <Share2Icon className="size-3.5" />
                  Share HTML…
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onCopyText}>
                  <ClipboardCopyIcon className="size-3.5" />
                  Copy text
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onGetApp}>
                  <DownloadIcon className="size-3.5" />
                  Get the App
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onFeedback}>
                  <MessageSquareIcon className="size-3.5" />
                  Feedback
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onSupport}>
                  <HandCoinsIcon className="size-3.5" />
                  Support
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onAbout}>
                  <InfoIcon className="size-3.5" />
                  About
                </DropdownMenuItem>
              </DropdownMenuPortal>
            </DropdownMenu>
          </div>
        </div>

        {/* Row 2: key + time selectors. Hidden as a whole while collapsed —
            its Key control has a stand-in in Row 1 for that state (above),
            so this entire row would otherwise be redundant, not just its
            Time/Style children. */}
        <div className={cn("flex flex-wrap items-center gap-3 text-sm", collapsed && "hidden")}>
          <KeyControl musicKey={musicKey} onKeyChange={onKeyChange} onTranspose={onTranspose} onPreviewKey={onPreviewKey} />

          <div className="flex items-center gap-1.5">
            <span className="rack-label text-[0.6875rem] text-muted-foreground">Time</span>
            <select
              value={`${defaultTimeSig[0]}/${defaultTimeSig[1]}`}
              onChange={(e) => {
                const [n, d] = e.target.value.split("/").map(Number);
                onDefaultTimeSigChange([n, d] as [number, number]);
              }}
              className="rack-inset px-2 py-1 font-chart text-sm"
            >
              {TIME_SIGNATURES.map(([n, d]) => (
                <option key={`${n}/${d}`} value={`${n}/${d}`}>{n}/{d}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto sm:flex-1 min-w-0">
            <span className="rack-label text-[0.6875rem] text-muted-foreground">Style</span>
            <DraftInput
              value={style}
              onCommit={onStyleChange}
              placeholder="e.g. Pop, Rock"
              className="rack-inset flex-1 min-w-0 sm:max-w-[14rem] px-2 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            />
          </div>
        </div>

        {/* Transport row: tempo entry, play/stop, beat LEDs, tap, mute. It is
            hidden via CSS — never conditionally unmounted — when the narrow
            toolbar is collapsed and the metronome is stopped, because the BPM
            field is a `DraftInput` holding an uncommitted draft. While playing
            it stays visible so the stop key and beat LEDs remain reachable. */}
        <MetronomeBar {...metronome} collapsed={collapsed} />

        {/* Row 3: full-width Edit / Preview tab toggle. Hidden entirely in
            the split layout — Preview is always visible there alongside the
            editor, so this toggle isn't needed. Chord vs Lyrics is a
            sub-choice within Edit, made via the folder-tab strip in the
            structure column (see `structureTab`), not here. Stays visible
            while `collapsed`, unlike Row 1's title/menu and Row 2 — it's the
            only way to switch panes in the narrow layout, so hiding it while
            scrolled would strand the user on whichever pane they were on. */}
        {showTabBar && (
          <div className="rack-segment text-sm">
            <button onClick={() => onTabChange("edit")} aria-pressed={tab === "edit"} className="py-1.5">
              Edit
            </button>
            <button onClick={() => onTabChange("preview")} aria-pressed={tab === "preview"} className="py-1.5">
              Preview
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
