import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { useEditorStore } from "@/store/editor-store";
import { useSongActions } from "@/hooks/use-song-actions";
import { useSongFileIo } from "@/hooks/use-song-file-io";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useExportFormatPrompt } from "@/hooks/use-export-format-prompt";
import { useExportTracking } from "@/hooks/use-export-tracking";
import { useEditorViewTracking } from "@/hooks/use-editor-view-tracking";
import { useMenuEvents } from "@/hooks/use-menu-events";
import { useEditorHistory } from "@/hooks/use-editor-history";
import { useNotationStyle } from "@/hooks/use-notation-style";
import { usePreviewFontSize } from "@/hooks/use-preview-font-size";
import { useChordTabDefault } from "@/hooks/use-chord-tab-default";
import { useScrollCollapse } from "@/hooks/use-scroll-collapse";
import { useIsSplitLayout } from "@/hooks/use-media-query";
import { useMetronomeSettings } from "@/hooks/use-metronome-settings";
import { useKeyPreview } from "@/hooks/use-key-preview";

import ArrangementStrip from "@/components/chord-builder/arrangement-strip";
import EditorToolbar, {
  type EditorTab,
  type StructureTab,
} from "@/components/chord-builder/editor-toolbar";
import ExportFormatDialog from "@/components/chord-builder/export-format-dialog";
import LyricsList from "@/components/chord-builder/lyrics-list";
import PreviewPanel from "@/components/chord-builder/preview-panel";
import SectionList from "@/components/chord-builder/section-list";
import UnsavedChangesDialog from "@/components/chord-builder/unsaved-changes-dialog";
import { SupportPromptDialog } from "@/components/support-prompt-dialog";
import { EDITOR_SHELL } from "@/lib/constants";
import { type PreviewMode } from "@/lib/music";
import { cn } from "@/lib/utils";

export function EditorPage({
  registerShareHtmlHandler,
}: {
  /** Registers this page's one-tap header Share HTML handler with `App`
   *  (which passes it to `SiteHeader`) while mounted, and clears it on
   *  unmount. The header key needs this page's preview mode/format
   *  tracking/file-IO state, which no component outside the page may reach. */
  registerShareHtmlHandler: (handler: (() => void) | null) => void;
}) {
  const title = useEditorStore((s) => s.title);
  const setTitle = useEditorStore((s) => s.setTitle);
  const style = useEditorStore((s) => s.style);
  const setStyle = useEditorStore((s) => s.setStyle);
  const tempo = useEditorStore((s) => s.tempo);
  const setTempo = useEditorStore((s) => s.setTempo);
  const structure = useEditorStore((s) => s.structure);

  const [tab, setTab] = useState<EditorTab>("preview");
  const [structureTab, setStructureTab] = useState<StructureTab>("edit");
  const [previewMode, setPreviewMode] = useState<PreviewMode>("chords");
  const isSplit = useIsSplitLayout();

  const navigate = useNavigate();
  const location = useLocation();

  const song = useSongActions();
  const fileIo = useSongFileIo();
  const { notationStyle } = useNotationStyle();
  const { fontSize } = usePreviewFontSize();
  const { defaultChordTab } = useChordTabDefault();
  const { volume, muted, toggleMuted } = useMetronomeSettings();
  const previewKey = useKeyPreview();

  // The Key control's speaker key plays the current key's tonic chord on
  // demand; selecting a key or transposing stays silent. "Number" mode has no
  // named key, and the key is disabled there.
  function previewCurrentKey() {
    previewKey(song.key);
  }

  // Which sections are actually played. Feeds the status LED on each section
  // card, so a section that was written but never placed reads as unlit rather
  // than silently looking finished.
  const arrangedSectionIds = useMemo(
    () => new Set(song.arrangement),
    [song.arrangement]
  );
  const guard = useUnsavedChangesGuard({ isDirty: fileIo.isDirty, save: fileIo.saveSong });
  const formatPrompt = useExportFormatPrompt();
  const trackExport = useExportTracking();
  const { trackTabView, trackPreviewModeView } = useEditorViewTracking();

  // GA4 can't see either of these on its own — they're local state, not a
  // route change (see src/lib/analytics.ts's doc comment) — so every setter
  // call site below is paired with the matching tracking call.
  function changeStructureTab(next: StructureTab) {
    setStructureTab(next);
    trackTabView(next === "edit" ? "chord" : "lyrics");
  }

  function changePreviewMode(next: PreviewMode) {
    setPreviewMode(next);
    trackPreviewModeView(next);
  }

  // Recent Songs hands back a path to open via router state instead of
  // calling the guard directly — there's exactly one guard instance (this
  // one), so a page that wants a guarded load navigates here with the path
  // and this effect resolves it, then clears the state so it can't refire.
  useEffect(() => {
    const openPath = (location.state as { openPath?: string } | null)?.openPath;
    if (!openPath) return;
    navigate(".", { replace: true, state: null });
    guard.withGuard(() => fileIo.loadSongFromPath(openPath));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  // The keyboard shortcut listens on `window`, so it has to stand down while
  // any of these covers the editor — otherwise Ctrl+Z would rewrite the draft
  // sitting invisibly behind a dialog. Recent Songs no longer needs a term
  // here: it's a separate route, so this component (and its keydown
  // listener) is unmounted whenever Recent Songs is showing.
  const history = useEditorHistory({
    enabled:
      !guard.dialogOpen && !formatPrompt.dialogOpen && !fileIo.supportPromptOpen,
  });

  // Only the narrow layout collapses the toolbar on scroll — the desktop
  // split layout has room for it, and its preview column's sticky offset
  // assumes the toolbar's split-mode shape is fixed (see globals.css's
  // `--editor-chrome-h` note).
  const toolbarCollapsed = useScrollCollapse({ enabled: !isSplit });

  const guardedNew = () => guard.withGuard(fileIo.newSong);
  const guardedOpen = () => guard.withGuard(fileIo.openFile);
  const guardedLoadRecent = (path: string) =>
    guard.withGuard(() => fileIo.loadSongFromPath(path));

  // Tracked as soon as the format is picked, not gated on the subsequent
  // save/copy actually succeeding — the event is "which format did the user
  // choose," and a cancelled save dialog or an offline clipboard doesn't
  // change that answer. See use-export-tracking.ts for why this never
  // surfaces an error to the user.
  async function requestExportPdf() {
    const mode = await formatPrompt.promptFormat("pdf");
    if (!mode) return;
    trackExport({ exportType: "pdf", previewType: mode });
    await fileIo.savePdf(mode);
  }

  async function requestExportHtml() {
    const mode = await formatPrompt.promptFormat("html");
    if (!mode) return;
    trackExport({ exportType: "html", previewType: mode });
    await fileIo.saveHtml(mode);
  }

  async function requestSharePdf() {
    const mode = await formatPrompt.promptFormat("share-pdf");
    if (!mode) return;
    trackExport({ exportType: "share-pdf", previewType: mode });
    await fileIo.sharePdf(mode);
  }

  async function requestShareHtml() {
    const mode = await formatPrompt.promptFormat("share-html");
    if (!mode) return;
    trackExport({ exportType: "share-html", previewType: mode });
    await fileIo.shareHtml(mode);
  }

  // The header's standalone Share key (SiteHeader, before ThemeToggle):
  // one tap shares HTML directly, skipping the format dialog the menu's
  // "Share HTML…" opens — it uses the preview mode already selected here
  // and fires the same GA event, so the two entry points count alike.
  // Registered once through a ref (the use-menu-events.ts shape) because
  // `fileIo`'s functions aren't memoised: registering the closure itself
  // would churn `App`'s state on every render.
  async function shareHtmlNow() {
    trackExport({ exportType: "share-html", previewType: previewMode });
    await fileIo.shareHtml(previewMode);
  }
  const shareHtmlNowRef = useRef(shareHtmlNow);
  shareHtmlNowRef.current = shareHtmlNow;

  useEffect(() => {
    registerShareHtmlHandler(() => shareHtmlNowRef.current());
    return () => registerShareHtmlHandler(null);
  }, [registerShareHtmlHandler]);

  async function requestCopyText() {
    const mode = await formatPrompt.promptFormat("copy");
    if (!mode) return;
    trackExport({ exportType: "copy", previewType: mode });
    await fileIo.copyPreviewText(mode);
  }

  // Dismiss before navigating so the prompt can't linger over the Support
  // page if this component remounts mid-transition.
  function goToSupportFromPrompt() {
    fileIo.dismissSupportPrompt();
    navigate("/support");
  }

  useMenuEvents({
    onNew: guardedNew,
    onSave: fileIo.saveSong,
    onSaveAs: fileIo.saveSongAs,
    onOpen: guardedOpen,
    onExportPdf: requestExportPdf,
    onExportHtml: requestExportHtml,
    onSharePdf: requestSharePdf,
    onShareHtml: requestShareHtml,
    onExportJson: fileIo.exportJson,
    onMigrateLegacySongs: fileIo.migrateLegacySongs,
    onOpenRecent: guardedLoadRecent,
    onOpenRecentSongs: () => navigate("/recent-songs"),
    onUndo: history.undo,
    onRedo: history.redo,
    onAbout: () => navigate("/about"),
    onSupport: () => navigate("/support"),
    onFeedback: () => navigate("/feedback"),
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
      <SupportPromptDialog
        open={fileIo.supportPromptOpen}
        onDismiss={fileIo.dismissSupportPrompt}
        onGoToSupport={goToSupportFromPrompt}
      />

      <EditorToolbar
        title={title}
        onTitleChange={setTitle}
        tab={tab}
        onTabChange={setTab}
        showTabBar={!isSplit}
        musicKey={song.key}
        onKeyChange={song.setKey}
        onTranspose={song.transpose}
        onPreviewKey={previewCurrentKey}
        defaultTimeSig={song.defaultTimeSig}
        onDefaultTimeSigChange={song.setDefaultTimeSig}
        style={style}
        onStyleChange={setStyle}
        metronome={{
          bpm: tempo,
          beatsPerBar: song.defaultTimeSig[0],
          volume,
          muted,
          onBpmChange: setTempo,
          onToggleMute: toggleMuted,
        }}
        onSave={fileIo.saveSong}
        onNew={guardedNew}
        onOpen={guardedOpen}
        onOpenRecentSongs={() => navigate("/recent-songs")}
        onExportPdf={requestExportPdf}
        onExportHtml={requestExportHtml}
        onSharePdf={requestSharePdf}
        onShareHtml={requestShareHtml}
        onExportJson={fileIo.exportJson}
        onMigrateLegacySongs={fileIo.migrateLegacySongs}
        onCopyText={requestCopyText}
        onUndo={history.undo}
        onRedo={history.redo}
        onAbout={() => navigate("/about")}
        onSupport={() => navigate("/support")}
        onFeedback={() => navigate("/feedback")}
        onGetApp={() => navigate("/download")}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        isDevMode={fileIo.isDevMode}
        collapsed={toolbarCollapsed}
      />

      {/* SectionList and LyricsList stay mounted and are only hidden via CSS,
          so local component state (open pickers, collapsed sections,
          edit-in-progress fields) survives switching tabs instead of
          resetting on remount. `structureTab` (Chord vs Lyrics) is shown as a
          docked folder-tab strip (`.rack-tabs`, NOT the `.rack-segment` used by
          the Edit/Preview bar) in both layouts: always in the split layout,
          and only while the narrow-mode `tab` is "edit" otherwise — `tab`
          itself only toggles the narrow-mode Edit/Preview pane and has no
          split-layout meaning, since the preview column is always visible
          there. Tabs and lists share a tighter `space-y-3` group so the strip
          reads as docked to the list rather than floating between sections. */}
      <div className="flex-1 py-4">
        <div className={cn(EDITOR_SHELL, isSplit && "flex items-start gap-6")}>
          <div
            className={cn(
              isSplit && "min-w-0 flex-[2]",
              !isSplit && tab === "preview" && "hidden",
              "space-y-4"
            )}
          >
            <ArrangementStrip
              arrangement={song.arrangement}
              sections={song.sections}
              sectionById={song.sectionById}
              onAdd={song.addToArrangement}
              onRemove={song.removeFromArrangement}
              onReorder={song.reorderArrangement}
            />

            <div className="space-y-3">
              {(isSplit || tab === "edit") && (
                <div className="rack-tabs">
                  <button
                    onClick={() => changeStructureTab("edit")}
                    aria-pressed={structureTab === "edit"}
                    className="rack-label"
                  >
                    Chord
                  </button>
                  <button
                    onClick={() => changeStructureTab("lyrics")}
                    aria-pressed={structureTab === "lyrics"}
                    className="rack-label"
                  >
                    Lyrics
                  </button>
                </div>
              )}

              <div className={cn(structureTab !== "edit" && "hidden")}>
                <SectionList
                  sections={song.sections}
                  musicKey={song.key}
                  arrangedSectionIds={arrangedSectionIds}
                  onAddSection={song.addSection}
                  onDuplicateSection={song.duplicateSection}
                  onReorderSections={song.reorderSections}
                  defaultChordTab={defaultChordTab}
                  actions={song.sectionActions}
                />
              </div>

              <div className={cn(structureTab !== "lyrics" && "hidden")}>
                <LyricsList
                  sections={song.sections}
                  musicKey={song.key}
                  arrangedSectionIds={arrangedSectionIds}
                  actions={song.sectionActions}
                  onAddSection={song.addSection}
                  onReorderSections={song.reorderSections}
                  onGoToEdit={() => changeStructureTab("edit")}
                />
              </div>
            </div>
          </div>

          <div
            className={cn(
              !isSplit && tab !== "preview" && "hidden",
              isSplit &&
                "min-w-0 flex-[3] sticky top-[var(--editor-chrome-h)] max-h-[calc(100dvh-var(--editor-chrome-h)-1rem)] overflow-y-auto"
            )}
          >
            {song.arrangement.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
                <p className="text-muted-foreground">Nothing to preview yet.</p>
                {!isSplit && (
                  <button
                    onClick={() => setTab("edit")}
                    className="text-sm px-4 py-2 rounded-md border border-border hover:bg-muted transition-colors"
                  >
                    Go to Edit
                  </button>
                )}
              </div>
            ) : (
              <PreviewPanel
                structure={structure}
                mode={previewMode}
                onModeChange={changePreviewMode}
                notationStyle={notationStyle}
                fontSize={fontSize}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
