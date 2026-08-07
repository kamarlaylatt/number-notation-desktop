import { jsPDF } from "jspdf";
import {
  MusicStructure,
  NotationStyle,
  PreviewMode,
  RenderedBar,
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

/** RGB triples mirroring the on-screen "Chords"/"C & L" preview's colored
 *  tokens (`ChordTokens`/`BarSeparator` in `chord-builder/preview-panel.tsx`
 *  and `bar-separator.tsx`) — PDF is always print (white page, no dark mode),
 *  so there's no CSS to read at render time; these are the light-mode
 *  computed RGB values of `.text-primary`, `.text-readout-dim`, and
 *  `.bg-signal` (read via a canvas 2D context, which resolves an OKLCh CSS
 *  color to concrete sRGB bytes) as of the current `globals.css` tokens.
 *  Re-sample these if those tokens change. */
const CHORD_RGB: [number, number, number] = [173, 67, 0]; // --primary, light
const DIM_RGB: [number, number, number] = [89, 94, 100]; // --readout-dim, light
// --signal, light, blended 40% toward white — softened the same way the
// on-screen BarSeparator is (`bg-signal/60`), since a PDF page can't use CSS
// opacity against a themed background and a flat full-saturation green read
// as too vivid next to the amber chords.
const BAR_RGB: [number, number, number] = [121, 198, 149];

const SEP_LINE_WIDTH = 1; // pt, a bar-separator stroke's width
const SEP_MARGIN = 4; // pt, gap on each side of a separator (its "outer" spacing)
const DOUBLE_SEP_GAP = 2; // pt, gap between a double bar's two strokes — always
// tight and fixed, independent of SEP_MARGIN, so it reads as one mark
const TOKEN_GAP = 5; // pt, gap between chord/rest tokens within a bar
const SEP_HEIGHT_RATIO = 0.85; // fraction of LINE_HEIGHT a separator rect spans
const SEP_TOP_RATIO = 0.72; // fraction of LINE_HEIGHT above the text baseline
// a separator rect starts at — both tuned by eye against BODY_FONT_SIZE/
// LINE_HEIGHT; there's no visual PDF renderer in this environment, so these
// are print-safe estimates rather than a measured value like the on-screen
// `self-stretch` (which needs no equivalent tuning at all).

interface ChordToken {
  text: string;
  /** Rendered in `DIM_RGB` rather than `CHORD_RGB` — true for a rest and for
   *  a bar's time-signature-change label, mirroring `text-readout-dim` vs
   *  `text-primary` on screen. */
  dim: boolean;
}

type DrawItem =
  | { type: "token"; token: ChordToken; width: number }
  | { type: "gap"; width: number }
  | { type: "sep"; double: boolean; width: number };

function tokenWidth(doc: jsPDF, text: string): number {
  doc.setFont("courier", "normal");
  return doc.getTextWidth(pdfSafe(text));
}

function separatorWidth(double: boolean): number {
  return SEP_MARGIN * 2 + SEP_LINE_WIDTH * (double ? 2 : 1) + (double ? DOUBLE_SEP_GAP : 0);
}

/** A bar boundary drawn as filled rectangles rather than `|`/`||` characters —
 *  the PDF analogue of the on-screen `BarSeparator` component's background-
 *  color box. A filled rect (rather than `doc.line()`, which strokes centered
 *  on a path) gives direct, unambiguous control over both width and height. */
function drawSeparator(doc: jsPDF, x: number, y: number, height: number, double: boolean) {
  doc.setFillColor(...BAR_RGB);
  let cursor = x + SEP_MARGIN;
  doc.rect(cursor, y, SEP_LINE_WIDTH, height, "F");
  cursor += SEP_LINE_WIDTH;
  if (double) {
    cursor += DOUBLE_SEP_GAP;
    doc.rect(cursor, y, SEP_LINE_WIDTH, height, "F");
  }
}

/** Every `bar.chords`/`chords` token plus (for a full bar) its `tsLabel`,
 *  flattened into draw-ready tokens with the raw `'-'` rest sentinel checked
 *  *before* `withNotationStyle` maps it to the display glyph — same ordering
 *  constraint as the on-screen `ChordTokens` component (see `src/lib/CLAUDE.md`
 *  on why the display-mapped value can't be checked by equality instead). */
function tokensForBar(bar: RenderedBar, notationStyle: NotationStyle): ChordToken[] {
  const display = withNotationStyle(bar.chords, notationStyle);
  const tokens: ChordToken[] = [];
  if (bar.tsLabel) tokens.push({ text: bar.tsLabel, dim: true });
  display.forEach((tok, i) => tokens.push({ text: tok, dim: bar.chords[i] === "-" }));
  return tokens;
}

function tokensForChords(chords: string[], notationStyle: NotationStyle): ChordToken[] {
  const display = withNotationStyle(chords, notationStyle);
  return display.map((tok, i) => ({ text: tok, dim: chords[i] === "-" }));
}

/** Lays out one bar's tokens plus its separator(s) into positioned draw items,
 *  mirroring exactly what `drawItems` below will draw — this is what lets the
 *  wrap-at-bar-boundary decision (a running width sum) stay accurate without
 *  re-measuring a concatenated string, the way the old string-based
 *  `doc.getTextWidth(candidate)` check did. */
function buildBarItems(
  doc: jsPDF,
  tokens: ChordToken[],
  leadingDouble: boolean,
  trailingDouble: boolean,
): DrawItem[] {
  const items: DrawItem[] = [];
  if (leadingDouble) items.push({ type: "sep", double: true, width: separatorWidth(true) });
  tokens.forEach((token, i) => {
    if (i > 0) items.push({ type: "gap", width: TOKEN_GAP });
    items.push({ type: "token", token, width: tokenWidth(doc, token.text) });
  });
  items.push({ type: "sep", double: trailingDouble, width: separatorWidth(trailingDouble) });
  return items;
}

function drawItems(doc: jsPDF, items: DrawItem[], x0: number, y: number) {
  let x = x0;
  for (const item of items) {
    if (item.type === "token") {
      doc.setFont("courier", "normal");
      doc.setTextColor(...(item.token.dim ? DIM_RGB : CHORD_RGB));
      doc.text(pdfSafe(item.token.text), x, y);
    } else if (item.type === "sep") {
      drawSeparator(doc, x, y - LINE_HEIGHT * SEP_TOP_RATIO, LINE_HEIGHT * SEP_HEIGHT_RATIO, item.double);
    }
    x += item.width;
  }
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
      // bars, wrapped at bar boundaries to fit the page width — the wrap
      // decision is a running sum of each bar's own item widths (tokens +
      // separators), mirroring exactly what drawItems() below will draw, in
      // place of the old single-string doc.getTextWidth(candidate) check.
      let lineItems: DrawItem[] = [];
      let lineWidth = 0;
      for (let i = 0; i < section.bars.length; i++) {
        const bar = section.bars[i];
        const barItems = buildBarItems(
          doc,
          tokensForBar(bar, notationStyle),
          i === 0,
          i === section.bars.length - 1,
        );
        const barWidth = barItems.reduce((sum, item) => sum + item.width, 0);

        if (lineItems.length && lineWidth + barWidth > contentWidth) {
          ensureSpace(LINE_HEIGHT);
          drawItems(doc, lineItems, PAGE_MARGIN, y);
          y += LINE_HEIGHT;
          lineItems = [];
          lineWidth = 0;
        }
        lineItems.push(...barItems);
        lineWidth += barWidth;
      }
      if (lineItems.length) {
        ensureSpace(LINE_HEIGHT);
        drawItems(doc, lineItems, PAGE_MARGIN, y);
        y += LINE_HEIGHT;
      }
    } else if (mode === "cl") {
      if (section.lyricLines.length === 0) italicLine("(no lines yet)");
      for (const line of section.lyricLines) {
        if (line.linked) {
          // No wrapping here (pre-existing behavior, unchanged) and no
          // leading/double bar (mirrors ChordsAndLyricsView on screen) — every
          // bar gets a single trailing separator, including the last.
          const items = line.chords.flatMap((chords) =>
            buildBarItems(doc, tokensForChords(chords, notationStyle), false, false),
          );
          ensureSpace(LINE_HEIGHT);
          drawItems(doc, items, PAGE_MARGIN, y);
          y += LINE_HEIGHT;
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
