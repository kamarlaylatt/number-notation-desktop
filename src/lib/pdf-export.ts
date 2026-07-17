import { jsPDF } from "jspdf";
import { MusicStructure, renderChord, sameTimeSig } from "@/lib/music";

const PAGE_MARGIN = 40;
const LINE_HEIGHT = 18;
const SECTION_GAP = 10;
const BODY_FONT_SIZE = 11;

export function buildSongPdf(title: string, structure: MusicStructure): Uint8Array {
  const { key, arrangement, sections } = structure.data;
  const defaultTimeSig: [number, number] = structure.data.defaultTimeSig ?? [4, 4];
  const sectionById = Object.fromEntries(sections.map((s) => [s.id, s]));

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN * 2;

  let y = PAGE_MARGIN;

  function addLine(height: number) {
    if (y + height > pageHeight - PAGE_MARGIN) {
      doc.addPage();
      y = PAGE_MARGIN;
    }
  }

  // ── header ──────────────────────────────────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  addLine(LINE_HEIGHT + 6);
  doc.text(title.trim() || "Untitled song", PAGE_MARGIN, y);
  y += LINE_HEIGHT + 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  addLine(LINE_HEIGHT);
  doc.text(`Key: ${key}    Time: ${defaultTimeSig[0]}/${defaultTimeSig[1]}`, PAGE_MARGIN, y);
  y += LINE_HEIGHT + SECTION_GAP;

  if (arrangement.length === 0) {
    doc.setFont("helvetica", "italic");
    addLine(LINE_HEIGHT);
    doc.text("(no arrangement yet)", PAGE_MARGIN, y);
    return new Uint8Array(doc.output("arraybuffer"));
  }

  // ── body ────────────────────────────────────────────────────────────────
  doc.setFontSize(BODY_FONT_SIZE);

  for (const sectionId of arrangement) {
    const section = sectionById[sectionId];
    if (!section) continue;

    let prevTs: [number, number] = defaultTimeSig;
    const barParts: string[] = [];

    for (const bar of section.bars) {
      const ts = bar.timeSignature;
      const tsLabel = !sameTimeSig(prevTs, ts) ? `(${ts[0]}/${ts[1]}) ` : "";
      const chords = bar.notes.map((n) => renderChord(n.chord, key));
      barParts.push(`${tsLabel}${chords.join(" ")}`);
      prevTs = ts;
    }

    // section name
    doc.setFont("helvetica", "normal");
    doc.setTextColor(120, 120, 120);
    addLine(LINE_HEIGHT);
    doc.text(section.name, PAGE_MARGIN, y);
    y += LINE_HEIGHT;

    // bars, wrapped at bar boundaries to fit the page width
    doc.setFont("courier", "normal");
    doc.setTextColor(20, 20, 20);

    let lineText = "";
    for (let i = 0; i < barParts.length; i++) {
      const prefix = i === 0 ? "|| " : "";
      const suffix = i < barParts.length - 1 ? " | " : " ||";
      const piece = `${prefix}${barParts[i]}${suffix}`;

      const candidate = lineText + piece;
      if (lineText && doc.getTextWidth(candidate) > contentWidth) {
        addLine(LINE_HEIGHT);
        doc.text(lineText, PAGE_MARGIN, y);
        y += LINE_HEIGHT;
        lineText = piece;
      } else {
        lineText = candidate;
      }
    }
    if (lineText) {
      addLine(LINE_HEIGHT);
      doc.text(lineText, PAGE_MARGIN, y);
      y += LINE_HEIGHT;
    }

    y += SECTION_GAP;
  }

  return new Uint8Array(doc.output("arraybuffer"));
}
