import { useEffect, useMemo, useRef, useState } from "react";
import { DownloadIcon, FilePlusIcon, FileTextIcon, FolderOpenIcon, EllipsisVertical, ClipboardCopyIcon, SaveIcon } from "lucide-react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { toast } from "sonner";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";

import {
  type Chord,
  type MusicStructure,
  KEY_OPTIONS,
  KEYS,
  TIME_SIGNATURES,
  emptySection,
  emptyBar,
  cloneSection,
  buildPreviewText,
} from "@/lib/music";
import { useEditorStore } from "@/store/editor-store";
import { buildSongPdf } from "@/lib/pdf-export";
import { nextIdFor, parseSongFile, serializeSongFile } from "@/lib/song-file";

import ArrangementStrip from "@/components/chord-builder/arrangement-strip";
import PreviewPanel from "@/components/chord-builder/preview-panel";
import SectionCard from "@/components/chord-builder/section-card";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogDescription,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type DiscardChoice = "save" | "discard" | "cancel";

export function ChordBuilderEditor() {
  // Draft state lives in the Zustand store (persisted to localStorage).
  const title = useEditorStore((s) => s.title);
  const tempo = useEditorStore((s) => s.tempo);
  const structure = useEditorStore((s) => s.structure);
  const nextSectionId = useEditorStore((s) => s.nextSectionId);
  const currentFilePath = useEditorStore((s) => s.currentFilePath);
  const savedSnapshot = useEditorStore((s) => s.savedSnapshot);
  const setTitle = useEditorStore((s) => s.setTitle);
  const setTempo = useEditorStore((s) => s.setTempo);
  const setStructure = useEditorStore((s) => s.setStructure);
  const setNextSectionId = useEditorStore((s) => s.setNextSectionId);
  const setCurrentFilePath = useEditorStore((s) => s.setCurrentFilePath);
  const setSavedSnapshot = useEditorStore((s) => s.setSavedSnapshot);
  const resetDraft = useEditorStore((s) => s.resetDraft);

  const [tab, setTab] = useState<"edit" | "preview">("preview");
  const [collapsedSections, setCollapsedSections] = useState<Set<number>>(new Set());
  const sectionSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  function handleSectionDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    reorderSections(Number(active.id), Number(over.id));
  }

  function toggleSectionCollapsed(id: number) {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function expandAllSections() {
    setCollapsedSections(new Set());
  }

  function collapseAllSections() {
    setCollapsedSections(new Set(sections.map((s) => s.id)));
  }

  const { key, defaultTimeSig, arrangement, sections } = structure.data;
  const sectionById = Object.fromEntries(sections.map((s) => [s.id, s]));

  // ── structure helpers ──────────────────────────────────────────────────────

  function updateData(patch: Partial<MusicStructure["data"]>) {
    setStructure({ ...structure, data: { ...structure.data, ...patch } });
  }

  function setKey(k: string) { updateData({ key: k }); }

  function transpose(direction: 1 | -1) {
    const realKeys = KEYS as readonly string[];
    const currentIndex = realKeys.indexOf(key);
    if (currentIndex === -1) {
      // "Number" mode — jump to C on +, B on -
      setKey(direction === 1 ? "C" : "B");
      return;
    }
    const next = (currentIndex + direction + realKeys.length) % realKeys.length;
    setKey(realKeys[next]);
  }

  function setDefaultTimeSig(ts: [number, number]) { updateData({ defaultTimeSig: ts }); }

  function addSection() {
    const id = nextSectionId;
    setNextSectionId(nextSectionId + 1);
    updateData({ sections: [...sections, emptySection(id)] });
  }

  function removeSection(id: number) {
    updateData({
      sections: sections.filter((s) => s.id !== id),
      arrangement: arrangement.filter((a) => a !== id),
    });
  }

  function duplicateSection(id: number) {
    const source = sections.find((s) => s.id === id);
    if (!source) return;
    const newId = nextSectionId;
    setNextSectionId(nextSectionId + 1);
    const copy = cloneSection(source, newId);
    const index = sections.findIndex((s) => s.id === id);
    const next = [...sections];
    next.splice(index + 1, 0, copy);
    updateData({ sections: next });
  }

  function renameSection(id: number, name: string) {
    updateData({ sections: sections.map((s) => (s.id === id ? { ...s, name } : s)) });
  }

  function addBar(sectionId: number) {
    updateData({
      sections: sections.map((s) => {
        if (s.id !== sectionId) return s;
        const beats = s.bars.at(-1)?.timeSignature[0] ?? 4;
        return { ...s, bars: [...s.bars, emptyBar(beats)] };
      }),
    });
  }

  function removeBar(sectionId: number, barIndex: number) {
    updateData({
      sections: sections.map((s) =>
        s.id === sectionId ? { ...s, bars: s.bars.filter((_, i) => i !== barIndex) } : s
      ),
    });
  }

  function duplicateBar(sectionId: number, barIndex: number) {
    updateData({
      sections: sections.map((s) => {
        if (s.id !== sectionId) return s;
        const source = s.bars[barIndex];
        if (!source) return s;
        const copy = {
          timeSignature: source.timeSignature,
          notes: source.notes.map((noteWrap) => ({ chord: { ...noteWrap.chord } })),
        };
        return { ...s, bars: [...s.bars, copy] };
      }),
    });
  }

  function updateTimeSig(sectionId: number, barIndex: number, ts: [number, number]) {
    updateData({
      sections: sections.map((s) => {
        if (s.id !== sectionId) return s;
        return {
          ...s,
          bars: s.bars.map((bar, bi) => {
            if (bi !== barIndex) return bar;
            const beats = ts[0];
            const notes = bar.notes.slice(0, beats);
            while (notes.length < beats) notes.push({ chord: { note: "-" as const } });
            return { ...bar, timeSignature: ts, notes };
          }),
        };
      }),
    });
  }

  function updateBeat(sectionId: number, barIndex: number, beatIndex: number, chord: Chord) {
    updateData({
      sections: sections.map((s) => {
        if (s.id !== sectionId) return s;
        return {
          ...s,
          bars: s.bars.map((bar, bi) => {
            if (bi !== barIndex) return bar;
            return { ...bar, notes: bar.notes.map((n, ni) => (ni === beatIndex ? { chord } : n)) };
          }),
        };
      }),
    });
  }

  function addToArrangement(sectionId: number) {
    updateData({ arrangement: [...arrangement, sectionId] });
  }

  function removeFromArrangement(index: number) {
    updateData({ arrangement: arrangement.filter((_, i) => i !== index) });
  }

  function reorderArrangement(from: number, to: number) {
    const next = [...arrangement];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    updateData({ arrangement: next });
  }

  function reorderSections(fromId: number, toId: number) {
    const fromIndex = sections.findIndex((s) => s.id === fromId);
    const toIndex = sections.findIndex((s) => s.id === toId);
    if (fromIndex === -1 || toIndex === -1) return;
    const next = [...sections];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    updateData({ sections: next });
  }

  // ── save / open (native local files) ────────────────────────────────────────

  const baseName = title.trim() || "song";
  const isDirty = useMemo(
    () => serializeSongFile(title, tempo, structure) !== savedSnapshot,
    [title, tempo, structure, savedSnapshot]
  );

  function rememberRecent(path: string) {
    invoke("add_recent_file", { path }).catch(() => {});
  }

  async function writeSongTo(path: string) {
    const snapshot = serializeSongFile(title, tempo, structure);
    await writeTextFile(path, snapshot);
    setCurrentFilePath(path);
    setSavedSnapshot(snapshot);
    rememberRecent(path);
    toast.success("Song saved");
  }

  /** Smart save: writes silently once a path is known. Returns whether it's
   *  now safe to proceed with a destructive action (false = cancelled/failed). */
  async function saveJson(): Promise<boolean> {
    try {
      if (currentFilePath) {
        try {
          await writeSongTo(currentFilePath);
          return true;
        } catch {
          // The remembered path may no longer be writable (e.g. an Android
          // content:// URI whose grant expired) — fall back to Save As.
          setCurrentFilePath(null);
          toast.info("Couldn't save to the previous location — choose where to save.");
        }
      }
      const path = await save({
        defaultPath: `${baseName}.json`,
        filters: [{ name: "Song", extensions: ["json"] }],
      });
      if (!path) return false; // user cancelled
      await writeSongTo(path);
      return true;
    } catch (err) {
      toast.error(`Could not save song: ${String(err)}`);
      return false;
    }
  }

  async function saveJsonAs(): Promise<boolean> {
    try {
      const path = await save({
        defaultPath: `${baseName}.json`,
        filters: [{ name: "Song", extensions: ["json"] }],
      });
      if (!path) return false; // user cancelled
      await writeSongTo(path);
      return true;
    } catch (err) {
      toast.error(`Could not save song: ${String(err)}`);
      return false;
    }
  }

  async function savePdf() {
    try {
      const path = await save({
        defaultPath: `${baseName}.pdf`,
        filters: [{ name: "PDF", extensions: ["pdf"] }],
      });
      if (!path) return; // user cancelled
      await writeFile(path, buildSongPdf(title, structure));
      toast.success("PDF exported");
    } catch (err) {
      toast.error(`Could not export PDF: ${String(err)}`);
    }
  }

  async function copyPreviewText() {
    const text = buildPreviewText(structure);
    if (!text) {
      toast.error("Nothing to copy yet");
      return;
    }
    try {
      await writeText(text);
      toast.success("Preview copied");
    } catch (err) {
      toast.error(`Could not copy: ${String(err)}`);
    }
  }

  async function loadSongFromPath(path: string) {
    try {
      const text = await readTextFile(path);
      const parsed = parseSongFile(text);
      setTitle(parsed.title);
      setTempo(parsed.tempo);
      setStructure(parsed.structure);
      setNextSectionId(nextIdFor(parsed.structure));
      setCurrentFilePath(path);
      setSavedSnapshot(serializeSongFile(parsed.title, parsed.tempo, parsed.structure));
      rememberRecent(path);
      toast.success("Song opened");
    } catch (err) {
      toast.error(`Could not open song: ${String(err)}`);
    }
  }

  async function openFile() {
    const selected = await open({
      multiple: false,
      filters: [{ name: "Song", extensions: ["json"] }],
    });
    if (!selected) return; // user cancelled
    await loadSongFromPath(selected as string);
  }

  function doNew() {
    resetDraft();
    toast.success("New song created");
  }

  // ── unsaved-changes guard ────────────────────────────────────────────────

  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const discardResolveRef = useRef<((choice: DiscardChoice) => void) | null>(null);

  function confirmDiscardIfDirty(): Promise<DiscardChoice> {
    if (!isDirty) return Promise.resolve("discard");
    return new Promise((resolve) => {
      discardResolveRef.current = resolve;
      setDiscardDialogOpen(true);
    });
  }

  function resolveDiscardDialog(choice: DiscardChoice) {
    setDiscardDialogOpen(false);
    discardResolveRef.current?.(choice);
    discardResolveRef.current = null;
  }

  /** Runs `action` only after confirming it's safe to discard unsaved changes
   *  (prompting to save first if there are any). */
  async function withDiscardGuard(action: () => void | Promise<void>) {
    const choice = await confirmDiscardIfDirty();
    if (choice === "cancel") return;
    if (choice === "save") {
      const saved = await saveJson();
      if (!saved) return; // user backed out of the save dialog too
    }
    await action();
  }

  const guardedNew = () => withDiscardGuard(doNew);
  const guardedOpen = () => withDiscardGuard(openFile);
  const guardedLoadRecent = (path: string) => withDiscardGuard(() => loadSongFromPath(path));

  // ── native "File" menu wiring ────────────────────────────────────────────

  useEffect(() => {
    const unlistens = [
      listen("menu-new", () => guardedNew()),
      listen("menu-save", () => saveJson()),
      listen("menu-save-as", () => saveJsonAs()),
      listen("menu-open", () => guardedOpen()),
      listen("menu-export-pdf", () => savePdf()),
      listen<string>("menu-open-recent", (event) => guardedLoadRecent(event.payload)),
    ];
    return () => {
      unlistens.forEach((p) => p.then((unlisten) => unlisten()));
    };
  }, [title, tempo, structure, currentFilePath, savedSnapshot, isDirty]);

  // ── render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col">
      <AlertDialog open={discardDialogOpen} onOpenChange={(open) => { if (!open) resolveDiscardDialog("cancel"); }}>
        <AlertDialogPortal>
          <AlertDialogPopup>
            <AlertDialogTitle>Unsaved changes</AlertDialogTitle>
            <AlertDialogDescription>
              Do you want to save changes to “{title.trim() || "Untitled song"}” before continuing?
            </AlertDialogDescription>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => resolveDiscardDialog("cancel")}>
                Cancel
              </Button>
              <Button variant="outline" size="sm" onClick={() => resolveDiscardDialog("discard")}>
                Don't Save
              </Button>
              <Button size="sm" onClick={() => resolveDiscardDialog("save")}>
                Save
              </Button>
            </div>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>

      {/* Toolbar — sticks just below the SiteHeader (h-14) */}
      <div className="sticky top-14 z-30 border-b bg-background">
        <div className="mx-auto max-w-lg px-4 py-2 space-y-1.5">
          {/* Row 1: title + actions */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Untitled song"
              className="flex-1 min-w-0 bg-transparent text-base font-semibold placeholder:text-muted-foreground outline-none"
            />
            {tab === "edit" && (
              <button
                onClick={saveJson}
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
                <DropdownMenuItem onClick={guardedNew}>
                  <FilePlusIcon className="size-3.5" />
                  New song
                </DropdownMenuItem>
                <DropdownMenuItem onClick={guardedOpen}>
                  <FolderOpenIcon className="size-3.5" />
                  Open song
                </DropdownMenuItem>
                <DropdownMenuItem onClick={savePdf}>
                  <FileTextIcon className="size-3.5" />
                  Export PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={copyPreviewText}>
                  <ClipboardCopyIcon className="size-3.5" />
                  Copy text
                </DropdownMenuItem>
                {tab === "edit" && (
                  <DropdownMenuItem onClick={saveJson}>
                    <DownloadIcon className="size-3.5" />
                    Save
                  </DropdownMenuItem>
                )}
              </DropdownMenuPortal>
            </DropdownMenu>
          </div>

          {/* Row 2: key + time selectors */}
          <div className="flex items-center gap-3 text-sm">
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground mr-0.5">Key</span>
              <button
                onClick={() => transpose(-1)}
                className="w-6 h-6 flex items-center justify-center rounded border border-border hover:bg-muted transition-colors font-mono leading-none"
                title="Transpose down"
              >
                −
              </button>
              <select
                value={key}
                onChange={(e) => setKey(e.target.value)}
                className="border border-input rounded-md px-2 py-1 bg-background text-sm"
              >
                {KEY_OPTIONS.map((k) => (
                  <option key={k} value={k}>{k}</option>
                ))}
              </select>
              <button
                onClick={() => transpose(1)}
                className="w-6 h-6 flex items-center justify-center rounded border border-border hover:bg-muted transition-colors font-mono leading-none"
                title="Transpose up"
              >
                +
              </button>
            </div>

            {tab === "edit" && (
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Time</span>
                <select
                  value={`${defaultTimeSig[0]}/${defaultTimeSig[1]}`}
                  onChange={(e) => {
                    const [n, d] = e.target.value.split("/").map(Number);
                    setDefaultTimeSig([n, d] as [number, number]);
                  }}
                  className="border border-input rounded-md px-2 py-1 bg-background text-sm"
                >
                  {TIME_SIGNATURES.map(([n, d]) => (
                    <option key={`${n}/${d}`} value={`${n}/${d}`}>{n}/{d}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Row 3: full-width Edit / Preview tab toggle */}
          <div className="flex rounded-md border border-border overflow-hidden text-sm">
            <button
              onClick={() => setTab("edit")}
              className={cn(
                "flex-1 py-1.5 transition-colors",
                tab === "edit"
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              )}
            >
              Edit
            </button>
            <button
              onClick={() => setTab("preview")}
              className={cn(
                "flex-1 py-1.5 transition-colors",
                tab === "preview"
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              )}
            >
              Preview
            </button>
          </div>
        </div>
      </div>

      {tab === "edit" ? (
        <div className="flex-1 py-4">
          <div className="mx-auto max-w-lg px-4 space-y-4">
            <ArrangementStrip
              arrangement={arrangement}
              sections={sections}
              sectionById={sectionById}
              onAdd={addToArrangement}
              onRemove={removeFromArrangement}
              onReorder={reorderArrangement}
            />
            {sections.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
                  <p className="text-muted-foreground">No sections yet.</p>
                  <button
                    onClick={addSection}
                    className="text-sm px-4 py-2 rounded-md border border-border hover:bg-muted transition-colors"
                  >
                    + Add first section
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      onClick={expandAllSections}
                      className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted transition-colors text-muted-foreground"
                    >
                      Expand all
                    </button>
                    <button
                      onClick={collapseAllSections}
                      className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted transition-colors text-muted-foreground"
                    >
                      Collapse all
                    </button>
                  </div>
                  <DndContext
                    sensors={sectionSensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleSectionDragEnd}
                  >
                  <SortableContext
                    items={sections.map((s) => String(s.id))}
                    strategy={verticalListSortingStrategy}
                  >
                  {sections.map((section) => (
                    <SectionCard
                      key={section.id}
                      section={section}
                      musicKey={key}
                      collapsed={collapsedSections.has(section.id)}
                      onToggleCollapsed={() => toggleSectionCollapsed(section.id)}
                      onRename={(name) => renameSection(section.id, name)}
                      onRemove={() => removeSection(section.id)}
                      onAddBar={() => addBar(section.id)}
                      onRemoveBar={(i) => removeBar(section.id, i)}
                      onDuplicateBar={(i) => duplicateBar(section.id, i)}
                      onUpdateBeat={(barIndex, beatIndex, chord) =>
                        updateBeat(section.id, barIndex, beatIndex, chord)
                      }
                      onUpdateTimeSig={(barIndex, ts) =>
                        updateTimeSig(section.id, barIndex, ts)
                      }
                    />
                  ))}
                  </SortableContext>
                  </DndContext>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={addSection}
                      className="flex-1 text-sm px-4 py-2 rounded-md border border-dashed border-border hover:bg-muted transition-colors text-muted-foreground"
                    >
                      + Add section
                    </button>
                    <select
                      value=""
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value) duplicateSection(Number(value));
                        e.target.value = "";
                      }}
                      className="text-sm px-2 py-2 rounded-md border border-dashed border-border hover:bg-muted transition-colors text-muted-foreground bg-transparent max-w-[9rem]"
                    >
                      <option value="" disabled>
                        Duplicate section
                      </option>
                      {sections.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
          </div>
        </div>
      ) : (
        <div className="flex-1 py-4">
          <div className="mx-auto max-w-lg px-4">
            {arrangement.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
                <p className="text-muted-foreground">Nothing to preview yet.</p>
                <button
                  onClick={() => setTab("edit")}
                  className="text-sm px-4 py-2 rounded-md border border-border hover:bg-muted transition-colors"
                >
                  Go to Edit
                </button>
              </div>
            ) : (
              <PreviewPanel structure={structure} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
