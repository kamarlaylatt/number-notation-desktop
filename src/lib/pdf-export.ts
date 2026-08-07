import { jsPDF } from "jspdf";
import {
  MusicStructure,
  NotationStyle,
  PreviewMode,
  barText,
  getSectionLyricLine,
  renderArrangement,
  renderCleanLyricLine,
  withNotationStyle,
} from "@/lib/music";

const PAGE_MARGIN = 40;
const LINE_HEIGHT = 18;
const SECTION_GAP = 10;
const BODY_FONT_SIZE = 11;

/** jsPDF's built-in fonts (Courier/Helvetica) use WinAnsiEncoding, which has no
 *  glyph for the ♯/♭ that `renderChord` emits in Number-mode key. A character
 *  outside that encoding doesn't just drop or tofu-box — jsPDF falls back to
 *  emitting the *entire* string as raw UTF-16BE code units, which every PDF
 *  viewer then renders as garbage. Transliterate here, in the PDF path only —
 *  the Unicode symbols are correct everywhere else (on-screen, clipboard). */
function pdfSafe(text: string): string {
  return text.replace(/♯/g, "#").replace(/♭/g, "b");
}

export function buildSongPdf(
  title: string,
  style: string,
  structure: MusicStructure,
  mode: PreviewMode = "chords",
  notationStyle: NotationStyle = "dash",
): Uint8Array {
  const { key, arrangement } = structure.data;
  const defaultTimeSig: [number, number] = structure.data.defaultTimeSig ?? [4, 4];

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN * 2;

  let y = PAGE_MARGIN;

  function ensureSpace(height: number) {
    if (y + height > pageHeight - PAGE_MARGIN) {
      doc.addPage();
      y = PAGE_MARGIN;
    }
  }

  function bodyLine(text: string, font: "courier" | "helvetica" = "courier") {
    doc.setFont(font, "normal");
    doc.setTextColor(20, 20, 20);
    ensureSpace(LINE_HEIGHT);
    doc.text(pdfSafe(text), PAGE_MARGIN, y);
    y += LINE_HEIGHT;
  }

  function italicLine(text: string) {
    doc.setFont("helvetica", "italic");
    doc.setTextColor(150, 150, 150);
    ensureSpace(LINE_HEIGHT);
    doc.text(pdfSafe(text), PAGE_MARGIN, y);
    y += LINE_HEIGHT;
  }

  // ── header ──────────────────────────────────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  ensureSpace(LINE_HEIGHT + 6);
  doc.text(pdfSafe(title.trim() || "Untitled song"), PAGE_MARGIN, y);
  y += LINE_HEIGHT + 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  ensureSpace(LINE_HEIGHT);
  const headerParts = [`Key: ${key}`, `Time: ${defaultTimeSig[0]}/${defaultTimeSig[1]}`];
  if (style.trim()) headerParts.push(`Style: ${style.trim()}`);
  doc.text(pdfSafe(headerParts.join("    ")), PAGE_MARGIN, y);
  y += LINE_HEIGHT + SECTION_GAP;

  if (arrangement.length === 0) {
    doc.setFont("helvetica", "italic");
    ensureSpace(LINE_HEIGHT);
    doc.text("(no arrangement yet)", PAGE_MARGIN, y);
    return new Uint8Array(doc.output("arraybuffer"));
  }

  // ── body ────────────────────────────────────────────────────────────────
  doc.setFontSize(BODY_FONT_SIZE);

  for (const section of renderArrangement(structure)) {
    // section name
    doc.setFont("helvetica", "normal");
    doc.setTextColor(120, 120, 120);
    ensureSpace(LINE_HEIGHT);
    doc.text(pdfSafe(section.name), PAGE_MARGIN, y);
    y += LINE_HEIGHT;

    if (mode === "chords") {
      // bars, wrapped at bar boundaries to fit the page width
      const barParts = section.bars.map((b) => barText(b, notationStyle));
      let lineText = "";
      for (let i = 0; i < barParts.length; i++) {
        const prefix = i === 0 ? "|| " : "";
        const suffix = i < barParts.length - 1 ? " | " : " ||";
        const piece = `${prefix}${barParts[i]}${suffix}`;

        doc.setFont("courier", "normal");
        const candidate = lineText + piece;
        if (lineText && doc.getTextWidth(candidate) > contentWidth) {
          bodyLine(lineText);
          lineText = piece;
        } else {
          lineText = candidate;
        }
      }
      if (lineText) bodyLine(lineText);
    } else if (mode === "cl") {
      if (section.lyricLines.length === 0) italicLine("(no lines yet)");
      for (const line of section.lyricLines) {
        if (line.linked) {
          bodyLine(
            line.chords.map((bar) => withNotationStyle(bar, notationStyle).join(" ")).join(" | ") + " |",
            "courier",
          );
        }
        bodyLine(line.text, "helvetica");
      }
    } else if (mode === "clean") {
      if (section.lyricLines.length === 0) italicLine("(no lines yet)");
      section.lyricLines.forEach((_line, i) => {
        const source = getSectionLyricLine(structure, section.sectionId, i);
        if (!source) return;
        const clean = renderCleanLyricLine(source, section.bars);
        const cells = [
          ...clean.words.map((w) => ({ top: w.chordsAbove.join(" "), bottom: w.word })),
          ...(clean.trailingChords.length ? [{ top: clean.trailingChords.join(" "), bottom: "" }] : []),
        ];
        const widths = cells.map((c) => Math.max(c.top.length, c.bottom.length));
        const chordLine = cells.map((c, i) => c.top.padEnd(widths[i])).join(" ");
        const wordLine = cells.map((c, i) => c.bottom.padEnd(widths[i])).join(" ");
        bodyLine(chordLine, "courier");
        bodyLine(wordLine, "courier");
      });
    } else {
      if (section.lyricLines.length === 0) italicLine("(no lines yet)");
      for (const line of section.lyricLines) {
        bodyLine(line.text, "helvetica");
      }
    }

    y += SECTION_GAP;
  }

  return new Uint8Array(doc.output("arraybuffer"));
}
