import { useState } from "react";

import { useEditorStore } from "@/store/editor-store";
import { useSongActions } from "@/hooks/use-song-actions";
import { useSongFileIo } from "@/hooks/use-song-file-io";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useExportFormatPrompt } from "@/hooks/use-export-format-prompt";
import { useMenuEvents } from "@/hooks/use-menu-events";

import ArrangementStrip from "@/components/chord-builder/arrangement-strip";
import EditorToolbar, { type EditorTab } from "@/components/chord-builder/editor-toolbar";
import ExportFormatDialog from "@/components/chord-builder/export-format-dialog";
import LyricsList from "@/components/chord-builder/lyrics-list";
import PreviewPanel from "@/components/chord-builder/preview-panel";
import SectionList from "@/components/chord-builder/section-list";
import UnsavedChangesDialog from "@/components/chord-builder/unsaved-changes-dialog";
import { type PreviewMode } from "@/lib/music";
import { cn } from "@/lib/utils";

export function ChordBuilderEditor() {
  const title = useEditorStore((s) => s.title);
  const setTitle = useEditorStore((s) => s.setTitle);
  const style = useEditorStore((s) => s.style);
  const setStyle = useEditorStore((s) => s.setStyle);
  const structure = useEditorStore((s) => s.structure);

  const [tab, setTab] = useState<EditorTab>("preview");
  const [previewMode, setPreviewMode] = useState<PreviewMode>("chords");

  const song = useSongActions();
  const fileIo = useSongFileIo();
  const guard = useUnsavedChangesGuard({ isDirty: fileIo.isDirty, save: fileIo.saveSong });
  const formatPrompt = useExportFormatPrompt();

  const guardedNew = () => guard.withGuard(fileIo.newSong);
  const guardedOpen = () => guard.withGuard(fileIo.openFile);
  const guardedLoadRecent = (path: string) =>
    guard.withGuard(() => fileIo.loadSongFromPath(path));

  async function requestExportPdf() {
    const mode = await formatPrompt.promptFormat("pdf");
    if (mode) await fileIo.savePdf(mode);
  }

  async function requestCopyText() {
    const mode = await formatPrompt.promptFormat("copy");
    if (mode) await fileIo.copyPreviewText(mode);
  }

  useMenuEvents({
    onNew: guardedNew,
    onSave: fileIo.saveSong,
    onSaveAs: fileIo.saveSongAs,
    onOpen: guardedOpen,
    onExportPdf: requestExportPdf,
    onOpenRecent: guardedLoadRecent,
  });

  return (
    <div className="flex flex-col">
      <UnsavedChangesDialog
        open={guard.dialogOpen}
        songTitle={title}
        onResolve={guard.resolveDialog}
      />
      <ExportFormatDialog
        open={formatPrompt.dialogOpen}
        action={formatPrompt.action}
        onResolve={formatPrompt.resolveDialog}
      />

      <EditorToolbar
        title={title}
        onTitleChange={setTitle}
        tab={tab}
        onTabChange={setTab}
        musicKey={song.key}
        onKeyChange={song.setKey}
        onTranspose={song.transpose}
        defaultTimeSig={song.defaultTimeSig}
        onDefaultTimeSigChange={song.setDefaultTimeSig}
        style={style}
        onStyleChange={setStyle}
        onSave={fileIo.saveSong}
        onNew={guardedNew}
        onOpen={guardedOpen}
        onExportPdf={requestExportPdf}
        onCopyText={requestCopyText}
      />

      {/* All three panes stay mounted and are only hidden via CSS, so local
          component state (open pickers, collapsed sections, edit-in-progress
          fields) survives switching tabs instead of resetting on remount. */}
      <div className={cn("flex-1 py-4", tab !== "edit" && "hidden")}>
        <div className="mx-auto max-w-lg px-4 space-y-4">
          <ArrangementStrip
            arrangement={song.arrangement}
            sections={song.sections}
            sectionById={song.sectionById}
            onAdd={song.addToArrangement}
            onRemove={song.removeFromArrangement}
            onReorder={song.reorderArrangement}
          />
          <SectionList
            sections={song.sections}
            musicKey={song.key}
            onAddSection={song.addSection}
            onDuplicateSection={song.duplicateSection}
            onReorderSections={song.reorderSections}
            actions={song.sectionActions}
          />
        </div>
      </div>

      <div className={cn("flex-1 py-4", tab !== "lyrics" && "hidden")}>
        <div className="mx-auto max-w-lg px-4 space-y-4">
          <ArrangementStrip
            arrangement={song.arrangement}
            sections={song.sections}
            sectionById={song.sectionById}
            onAdd={song.addToArrangement}
            onRemove={song.removeFromArrangement}
            onReorder={song.reorderArrangement}
          />
          <LyricsList
            sections={song.sections}
            musicKey={song.key}
            actions={song.sectionActions}
            onAddSection={song.addSection}
            onReorderSections={song.reorderSections}
            onGoToEdit={() => setTab("edit")}
          />
        </div>
      </div>

      <div className={cn("flex-1 py-4", tab !== "preview" && "hidden")}>
        <div className="mx-auto max-w-lg px-4">
          {song.arrangement.length === 0 ? (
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
            <PreviewPanel structure={structure} mode={previewMode} onModeChange={setPreviewMode} />
          )}
        </div>
      </div>
    </div>
  );
}
