import {
  DownloadIcon,
  FileJsonIcon,
  FilePlusIcon,
  FileTextIcon,
  FolderOpenIcon,
  EllipsisVertical,
  ClipboardCopyIcon,
  HistoryIcon,
  Redo2Icon,
  SaveIcon,
  Undo2Icon,
} from "lucide-react";
import { EDITOR_SHELL } from "@/lib/constants";
import { KEY_OPTIONS, TIME_SIGNATURES } from "@/lib/music";
import { isTauri } from "@/lib/platform";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import DraftInput from "@/components/chord-builder/draft-input";

export type EditorTab = "edit" | "preview";
export type StructureTab = "edit" | "lyrics";

interface Props {
  title: string;
  onTitleChange: (title: string) => void;
  tab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  musicKey: string;
  onKeyChange: (key: string) => void;
  onTranspose: (direction: 1 | -1) => void;
  defaultTimeSig: [number, number];
  onDefaultTimeSigChange: (ts: [number, number]) => void;
  style: string;
  onStyleChange: (style: string) => void;
  onSave: () => void;
  onNew: () => void;
  onOpen: () => void;
  onOpenRecentSongs: () => void;
  onExportPdf: () => void;
  onExportJson: () => void;
  onCopyText: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Build-time developer flag (APP_MODE=development) — gates the
   *  "Export JSON" action, which dumps the raw song data for debugging. */
  isDevMode: boolean;
  /** False in the desktop split layout, where Preview is always visible
   *  alongside the editor and Chord/Lyrics live in a local control in the
   *  structure column instead — neither of these two tabs is needed there. */
  showTabBar: boolean;
}

/** Sticky toolbar under the SiteHeader: title, file actions, key/time, tabs. */
export default function EditorToolbar({
  title,
  onTitleChange,
  tab,
  onTabChange,
  musicKey,
  onKeyChange,
  onTranspose,
  defaultTimeSig,
  onDefaultTimeSigChange,
  style,
  onStyleChange,
  onSave,
  onNew,
  onOpen,
  onOpenRecentSongs,
  onExportPdf,
  onExportJson,
  onCopyText,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  isDevMode,
  showTabBar,
}: Props) {
  return (
    // Continues the header's faceplate rather than sitting on the rails — the
    // two together read as one piece of chrome. `top-14` tracks SiteHeader's
    // `h-14`; keep them in step (src/components/CLAUDE.md).
    <div className="sticky top-14 z-30 border-b bg-card/95 backdrop-blur-sm">
      <div className={cn(EDITOR_SHELL, "py-2 space-y-1.5")}>
        {/* Row 1: title + actions */}
        <div className="flex items-center gap-2">
          <DraftInput
            value={title}
            onCommit={onTitleChange}
            aria-label="Song title"
            placeholder="Untitled song"
            className="flex-1 min-w-0 bg-transparent font-display text-base font-semibold tracking-tight placeholder:font-normal placeholder:text-muted-foreground outline-none"
          />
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
          {isTauri() && (
            <button
              onClick={onSave}
              title="Save"
              className="rack-key text-sm p-1.5 shrink-0"
            >
              <SaveIcon className="size-3.5" />
            </button>
          )}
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
              <DropdownMenuItem onClick={onOpenRecentSongs}>
                <HistoryIcon className="size-3.5" />
                Recent Songs
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onExportPdf}>
                <FileTextIcon className="size-3.5" />
                Export PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onCopyText}>
                <ClipboardCopyIcon className="size-3.5" />
                Copy text
              </DropdownMenuItem>
              {isDevMode && (
                <DropdownMenuItem onClick={onExportJson}>
                  <FileJsonIcon className="size-3.5" />
                  Export JSON
                </DropdownMenuItem>
              )}
              {isTauri() && (
                <DropdownMenuItem onClick={onSave}>
                  <DownloadIcon className="size-3.5" />
                  Save
                </DropdownMenuItem>
              )}
            </DropdownMenuPortal>
          </DropdownMenu>
        </div>

        {/* Row 2: key + time selectors */}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <div className="flex items-center gap-1">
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
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
            <button
              onClick={() => onTranspose(1)}
              className="rack-key w-6 h-6 flex items-center justify-center font-chart leading-none"
              title="Transpose up"
            >
              +
            </button>
          </div>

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

        {/* Row 3: full-width Edit / Preview tab toggle. Hidden entirely in
            the split layout — Preview is always visible there alongside the
            editor, so this toggle isn't needed. Chord vs Lyrics is a
            sub-choice within Edit, made via the local segmented control in
            the structure column (see `structureTab`), not here. */}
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
