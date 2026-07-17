import { useState } from "react";
import { DownloadIcon, FileTextIcon, FolderOpenIcon } from "lucide-react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { toast } from "sonner";

import {
  type Chord,
  type MusicStructure,
  KEY_OPTIONS,
  KEYS,
  TIME_SIGNATURES,
  emptySection,
  emptyBar,
} from "@/lib/music";
import { useEditorStore } from "@/store/editor-store";
import { buildSongPdf } from "@/lib/pdf-export";
import { nextIdFor, parseSongFile, serializeSongFile } from "@/lib/song-file";

import ArrangementStrip from "@/components/chord-builder/arrangement-strip";
import PreviewPanel from "@/components/chord-builder/preview-panel";
import SectionCard from "@/components/chord-builder/section-card";
import { cn } from "@/lib/utils";

export function ChordBuilderEditor() {
  // Draft state lives in the Zustand store (persisted to localStorage).
  const title = useEditorStore((s) => s.title);
  const tempo = useEditorStore((s) => s.tempo);
  const structure = useEditorStore((s) => s.structure);
  const nextSectionId = useEditorStore((s) => s.nextSectionId);
  const setTitle = useEditorStore((s) => s.setTitle);
  const setTempo = useEditorStore((s) => s.setTempo);
  const setStructure = useEditorStore((s) => s.setStructure);
  const setNextSectionId = useEditorStore((s) => s.setNextSectionId);

  const [tab, setTab] = useState<"edit" | "preview">("preview");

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

  // ── save / open (native local files) ────────────────────────────────────────

  const baseName = title.trim() || "song";

  async function saveJson() {
    try {
      const path = await save({
        defaultPath: `${baseName}.json`,
        filters: [{ name: "Song", extensions: ["json"] }],
      });
      if (!path) return; // user cancelled
      await writeTextFile(path, serializeSongFile(title, tempo, structure));
      toast.success("Song saved");
    } catch (err) {
      toast.error(`Could not save song: ${String(err)}`);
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

  async function openFile() {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "Song", extensions: ["json"] }],
      });
      if (!selected) return; // user cancelled
      const text = await readTextFile(selected as string);
      const parsed = parseSongFile(text);
      setTitle(parsed.title);
      setTempo(parsed.tempo);
      setStructure(parsed.structure);
      setNextSectionId(nextIdFor(parsed.structure));
      toast.success("Song opened");
    } catch (err) {
      toast.error(`Could not open song: ${String(err)}`);
    }
  }

  // ── render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col">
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
            <button
              onClick={openFile}
              title="Open song"
              className="text-sm p-1.5 rounded-md border border-border hover:bg-muted transition-colors shrink-0"
            >
              <FolderOpenIcon className="size-3.5" />
            </button>
            <button
              onClick={savePdf}
              title="Export PDF"
              className="text-sm p-1.5 rounded-md border border-border hover:bg-muted transition-colors shrink-0"
            >
              <FileTextIcon className="size-3.5" />
            </button>
            {tab === "edit" && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={addSection}
                  className="text-sm px-2.5 py-1.5 rounded-md border border-border hover:bg-muted transition-colors"
                >
                  + Section
                </button>
                <button
                  onClick={saveJson}
                  title="Save JSON"
                  className="text-sm p-1.5 rounded-md border border-border hover:bg-muted transition-colors"
                >
                  <DownloadIcon className="size-3.5" />
                </button>
              </div>
            )}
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
              sectionById={sectionById}
              onRemove={removeFromArrangement}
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
                sections.map((section) => (
                  <SectionCard
                    key={section.id}
                    section={section}
                    musicKey={key}
                    onRename={(name) => renameSection(section.id, name)}
                    onRemove={() => removeSection(section.id)}
                    onAddBar={() => addBar(section.id)}
                    onRemoveBar={(i) => removeBar(section.id, i)}
                    onUpdateBeat={(barIndex, beatIndex, chord) =>
                      updateBeat(section.id, barIndex, beatIndex, chord)
                    }
                    onUpdateTimeSig={(barIndex, ts) =>
                      updateTimeSig(section.id, barIndex, ts)
                    }
                    onAddToArrangement={() => addToArrangement(section.id)}
                  />
                ))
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
