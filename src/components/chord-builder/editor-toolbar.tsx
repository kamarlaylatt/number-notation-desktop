import {
  DownloadIcon,
  FileJsonIcon,
  FilePlusIcon,
  FileTextIcon,
  FolderOpenIcon,
  EllipsisVertical,
  ClipboardCopyIcon,
  HistoryIcon,
  SaveIcon,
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

export type EditorTab = "edit" | "preview";
export type StructureTab = "edit" | "lyrics";

interface Props {
  title: string;
  onTitleChange: (title: string) => void;
  tab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  /** Which of Chord/Lyrics is active — used identically in narrow and split
   *  layouts (only the Time-selector visibility here reads it directly; the
   *  Chord/Lyrics buttons themselves live in the local segmented control in
   *  `chord-builder-editor.tsx`, not in this toolbar). */
  structureTab: StructureTab;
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
  structureTab,
  onSave,
  onNew,
  onOpen,
  onOpenRecentSongs,
  onExportPdf,
  onExportJson,
  onCopyText,
  isDevMode,
  showTabBar,
}: Props) {
  return (
    <div className="sticky top-14 z-30 border-b bg-background">
      <div className={cn(EDITOR_SHELL, "py-2 space-y-1.5")}>
        {/* Row 1: title + actions */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="Untitled song"
            className="flex-1 min-w-0 bg-transparent text-base font-semibold placeholder:text-muted-foreground outline-none"
          />
          {isTauri() && (
            <button
              onClick={onSave}
              title="Save"
              className="text-sm p-1.5 rounded-md border border-border hover:bg-muted transition-colors shrink-0"
            >
              <SaveIcon className="size-3.5" />
            </button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger
              title="Menu"
              className="text-sm p-1.5 rounded-md border border-border hover:bg-muted transition-colors shrink-0"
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
            <span className="text-muted-foreground mr-0.5">Key</span>
            <button
              onClick={() => onTranspose(-1)}
              className="w-6 h-6 flex items-center justify-center rounded border border-border hover:bg-muted transition-colors font-mono leading-none"
              title="Transpose down"
            >
              −
            </button>
            <select
              value={musicKey}
              onChange={(e) => onKeyChange(e.target.value)}
              className="border border-input rounded-md px-2 py-1 bg-background text-sm"
            >
              {KEY_OPTIONS.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
            <button
              onClick={() => onTranspose(1)}
              className="w-6 h-6 flex items-center justify-center rounded border border-border hover:bg-muted transition-colors font-mono leading-none"
              title="Transpose up"
            >
              +
            </button>
          </div>

          {structureTab === "edit" && (
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Time</span>
              <select
                value={`${defaultTimeSig[0]}/${defaultTimeSig[1]}`}
                onChange={(e) => {
                  const [n, d] = e.target.value.split("/").map(Number);
                  onDefaultTimeSigChange([n, d] as [number, number]);
                }}
                className="border border-input rounded-md px-2 py-1 bg-background text-sm"
              >
                {TIME_SIGNATURES.map(([n, d]) => (
                  <option key={`${n}/${d}`} value={`${n}/${d}`}>{n}/{d}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-1.5 w-full sm:w-auto sm:flex-1 min-w-0">
            <span className="text-muted-foreground">Style</span>
            <input
              type="text"
              value={style}
              onChange={(e) => onStyleChange(e.target.value)}
              placeholder="e.g. Pop, Rock"
              className="flex-1 min-w-0 sm:max-w-[14rem] border border-input rounded-md px-2 py-1 bg-background text-sm"
            />
          </div>
        </div>

        {/* Row 3: full-width Edit / Preview tab toggle. Hidden entirely in
            the split layout — Preview is always visible there alongside the
            editor, so this toggle isn't needed. Chord vs Lyrics is a
            sub-choice within Edit, made via the local segmented control in
            the structure column (see `structureTab`), not here. */}
        {showTabBar && (
          <div className="flex rounded-md border border-border overflow-hidden text-sm">
            <button
              onClick={() => onTabChange("edit")}
              className={cn(
                "flex-1 py-1.5 transition-colors",
                tab === "edit" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
              )}
            >
              Edit
            </button>
            <button
              onClick={() => onTabChange("preview")}
              className={cn(
                "flex-1 py-1.5 transition-colors",
                tab === "preview" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
              )}
            >
              Preview
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
