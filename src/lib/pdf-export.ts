import { jsPDF } from "jspdf";
import {
  MusicStructure,
  NotationStyle,
  PreviewFontSize,
  PreviewMode,
  RenderedBar,
  formatKeyLabel,
  getSectionLyricLine,
  renderArrangement,
  renderCleanLyricLine,
  withNotationStyle,
} from "@/lib/music";
import { clampBpm } from "@/lib/metronome";

const PAGE_MARGIN = 40;

interface PdfSizing {
  bodyFontSize: number;
  lineHeight: number;
  sectionGap: number;
  tokenGap: number;
  sepMargin: number;
  sepLineWidth: number;
  doubleGap: number;
}

/** Mirrors the on-screen `FONT_SIZE_CLASSES` table in `preview-panel.tsx` —
 *  same preference, same escalation, just expressed in points instead of
 *  Tailwind classes. `base` is exactly today's previous fixed values (11pt
 *  body / 18pt line height / etc.), so a caller that omits `fontSize`
 *  entirely gets byte-identical output to before this table existed. Every
 *  other field scales roughly in step with `bodyFontSize`, for the same
 *  reason the on-screen `lineGap`/`rowGap`/`tagHeight` scale with it: a fixed
 *  gap or stroke width reads as increasingly cramped/thin as the text around
 *  it grows. Add a new size by extending this one table, matching
 *  `preview-panel.tsx`'s `FONT_SIZE_CLASSES` and `PreviewFontSize`
 *  (`@/lib/music`) — not by threading more parameters through this file. */
const PDF_SIZING: Record<PreviewFontSize, PdfSizing> = {
  base: { bodyFontSize: 11, lineHeight: 18, sectionGap: 10, tokenGap: 5, sepMargin: 4, sepLineWidth: 1, doubleGap: 2 },
  lg: { bodyFontSize: 13, lineHeight: 21, sectionGap: 11, tokenGap: 6, sepMargin: 4.5, sepLineWidth: 1, doubleGap: 2 },
  xl: {
    bodyFontSize: 15,
    lineHeight: 24,
    sectionGap: 13,
    tokenGap: 7,
    sepMargin: 5,
    sepLineWidth: 1.25,
    doubleGap: 2.5,
  },
  "2xl": {
    bodyFontSize: 18,
    lineHeight: 29,
    sectionGap: 15,
    tokenGap: 8,
    sepMargin: 6,
    sepLineWidth: 1.5,
    doubleGap: 3,
  },
};

/** ASCII stand-ins for ♯/♭ used only to *measure* width, never to draw. Every
 *  call site that draws a string containing an accidental goes through
 *  `drawText()` below instead, which never hands jsPDF a ♯/♭ character — see
 *  its docstring for why. This proxy exists because `tokenWidth()`'s bar-wrap
 *  math (`buildBarItems`) needs a single width number per token, and Courier
 *  is monospaced, so a '#'/'b' occupies exactly the same cell `drawText`'s
 *  vector glyph is sized to fill. */
function widthProxyText(text: string): string {
  return text.replace(/♯/g, "#").replace(/♭/g, "b");
}

const ACCIDENTAL_WIDTH_PROXY = { "♯": "#", "♭": "b" } as const;

function isAccidental(ch: string): ch is keyof typeof ACCIDENTAL_WIDTH_PROXY {
  return ch === "♯" || ch === "♭";
}

/** Vector-drawn ♯, shaped after how a text font (rather than an engraver)
 *  draws one — see `drawText`. Two *straight* verticals, vertically staggered
 *  so the left one hangs lower and the right one rises higher, crossed by two
 *  upward-slanting crossbars drawn slightly heavier than the verticals. Sits
 *  on the baseline at roughly the surrounding text's cap height so it doesn't
 *  tower over the letters next to it in a chord like "F♯m". */
function drawSharpGlyph(doc: jsPDF, x: number, y: number, width: number, fontSize: number) {
  const h = fontSize * 0.58;
  const bottom = y + fontSize * 0.015;
  const top = bottom - h;
  const stagger = h * 0.18;
  const v1x = x + width * 0.28;
  const v2x = x + width * 0.7;
  doc.setLineWidth(Math.max(0.4, fontSize * 0.07));
  doc.line(v1x, top + stagger, v1x, bottom);
  doc.line(v2x, top, v2x, bottom - stagger);

  doc.setLineWidth(Math.max(0.45, fontSize * 0.082));
  const by1 = bottom - h * 0.7;
  const by2 = bottom - h * 0.26;
  const rise = h * 0.115;
  doc.line(x + width * 0.04, by1 + rise, x + width * 0.96, by1 - rise);
  doc.line(x + width * 0.04, by2 + rise, x + width * 0.96, by2 - rise);
}

/** Vector-drawn ♭ — see `drawText`. An ascender-height stem plus a *stroked*
 *  (not filled) bowl, so it keeps an open hole in the middle like the real
 *  glyph and a lowercase "b". The bowl is two bezier segments rather than one
 *  closed curve: the second brings the outline back to the foot of the stem,
 *  which is what gives the bowl its pointed bottom-left junction instead of
 *  the blunt teardrop a single closed curve produced. Deliberately taller
 *  than `drawSharpGlyph`'s output, matching how the two glyphs are
 *  proportioned in a text font. */
function drawFlatGlyph(doc: jsPDF, x: number, y: number, width: number, fontSize: number) {
  const ascent = fontSize * 0.68;
  const stemX = x + width * 0.22;
  const top = y - ascent;
  const bottom = y + fontSize * 0.015;
  doc.setLineWidth(Math.max(0.4, fontSize * 0.075));
  doc.line(stemX, top, stemX, bottom);

  const bowlTop = bottom - ascent * 0.44;
  const bh = bottom - bowlTop;
  const bulge = width * 0.66;
  doc.lines(
    [
      [bulge * 1.12, bh * 0.05, bulge * 1.05, bh * 0.55, bulge * 0.4, bh * 0.85],
      [-bulge * 0.05, bh * 0.09, -bulge * 0.25, bh * 0.15, -bulge * 0.4, bh * 0.15],
    ],
    stemX,
    bowlTop,
    [1, 1],
    "S",
    false,
  );
}

/** Draws `text` at (x, y) in `color`, in place of `doc.text()` for any string
 *  that might contain a rendered accidental. jsPDF's built-in fonts (Courier/
 *  Helvetica) use WinAnsiEncoding, which has no glyph for the ♯/♭ that
 *  `renderChord`/`formatKeyLabel` emit — a character outside that encoding
 *  doesn't just drop, it makes jsPDF emit the *entire* string as raw UTF-16BE
 *  code units, which every PDF viewer then renders as garbage. So ♯/♭ are
 *  never handed to `doc.text()` at all: this splits `text` into ASCII-only
 *  runs (drawn as ordinary text) and accidental characters (drawn as stroked
 *  vector shapes via `drawSharpGlyph`/`drawFlatGlyph`), advancing the cursor
 *  by each piece's own measured width so both styles sit on one baseline. */
function drawText(doc: jsPDF, text: string, x: number, y: number, color: [number, number, number]) {
  let cursor = x;
  let run = "";
  const flushRun = () => {
    if (!run) return;
    doc.setTextColor(...color);
    doc.text(run, cursor, y);
    cursor += doc.getTextWidth(run);
    run = "";
  };
  for (const ch of text) {
    if (isAccidental(ch)) {
      flushRun();
      const glyphWidth = doc.getTextWidth(ACCIDENTAL_WIDTH_PROXY[ch]);
      doc.setDrawColor(...color);
      if (ch === "♯") drawSharpGlyph(doc, cursor, y, glyphWidth, doc.getFontSize());
      else drawFlatGlyph(doc, cursor, y, glyphWidth, doc.getFontSize());
      cursor += glyphWidth;
    } else {
      run += ch;
    }
  }
  flushRun();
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

const SEP_HEIGHT_RATIO = 0.85; // fraction of sizing.lineHeight a separator rect spans
const SEP_TOP_RATIO = 0.72; // fraction of sizing.lineHeight above the text baseline
// a separator rect starts at — both tuned by eye against a body font size;
// there's no visual PDF renderer in this environment, so these are
// print-safe estimates rather than a measured value like the on-screen
// `self-stretch` (which needs no equivalent tuning at all). Ratios of
// lineHeight rather than absolute points, so they stay correct at every
// PreviewFontSize without their own PDF_SIZING entry.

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
  return doc.getTextWidth(widthProxyText(text));
}

function separatorWidth(double: boolean, sizing: PdfSizing): number {
  return sizing.sepMargin * 2 + sizing.sepLineWidth * (double ? 2 : 1) + (double ? sizing.doubleGap : 0);
}

/** A bar boundary drawn as filled rectangles rather than `|`/`||` characters —
 *  the PDF analogue of the on-screen `BarSeparator` component's background-
 *  color box. A filled rect (rather than `doc.line()`, which strokes centered
 *  on a path) gives direct, unambiguous control over both width and height. */
function drawSeparator(doc: jsPDF, x: number, y: number, height: number, double: boolean, sizing: PdfSizing) {
  doc.setFillColor(...BAR_RGB);
  let cursor = x + sizing.sepMargin;
  doc.rect(cursor, y, sizing.sepLineWidth, height, "F");
  cursor += sizing.sepLineWidth;
  if (double) {
    cursor += sizing.doubleGap;
    doc.rect(cursor, y, sizing.sepLineWidth, height, "F");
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
  sizing: PdfSizing,
): DrawItem[] {
  const items: DrawItem[] = [];
  if (leadingDouble) items.push({ type: "sep", double: true, width: separatorWidth(true, sizing) });
  tokens.forEach((token, i) => {
    if (i > 0) items.push({ type: "gap", width: sizing.tokenGap });
    items.push({ type: "token", token, width: tokenWidth(doc, token.text) });
  });
  items.push({ type: "sep", double: trailingDouble, width: separatorWidth(trailingDouble, sizing) });
  return items;
}

function drawItems(doc: jsPDF, items: DrawItem[], x0: number, y: number, sizing: PdfSizing) {
  let x = x0;
  for (const item of items) {
    if (item.type === "token") {
      doc.setFont("courier", "normal");
      drawText(doc, item.token.text, x, y, item.token.dim ? DIM_RGB : CHORD_RGB);
    } else if (item.type === "sep") {
      drawSeparator(
        doc,
        x,
        y - sizing.lineHeight * SEP_TOP_RATIO,
        sizing.lineHeight * SEP_HEIGHT_RATIO,
        item.double,
        sizing,
      );
    }
    x += item.width;
  }
}

export function buildSongPdf(
  title: string,
  tempo: number,
  style: string,
  structure: MusicStructure,
  mode: PreviewMode = "chords",
  notationStyle: NotationStyle = "dash",
  fontSize: PreviewFontSize = "base",
): Uint8Array {
  const { key, arrangement } = structure.data;
  const defaultTimeSig: [number, number] = structure.data.defaultTimeSig ?? [4, 4];
  const sizing = PDF_SIZING[fontSize];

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
    ensureSpace(sizing.lineHeight);
    drawText(doc, text, PAGE_MARGIN, y, [20, 20, 20]);
    y += sizing.lineHeight;
  }

  function italicLine(text: string) {
    doc.setFont("helvetica", "italic");
    ensureSpace(sizing.lineHeight);
    drawText(doc, text, PAGE_MARGIN, y, [150, 150, 150]);
    y += sizing.lineHeight;
  }

  // ── header ──────────────────────────────────────────────────────────────
  // The title/key/time/tempo/style header is deliberately NOT scaled by
  // `fontSize` — that preference is about the body's chord/lyric content
  // specifically (matching the on-screen preview it's named after), not the
  // document's own fixed-size masthead.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  ensureSpace(sizing.lineHeight + 6);
  drawText(doc, title.trim() || "Untitled song", PAGE_MARGIN, y, [0, 0, 0]);
  y += sizing.lineHeight + 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  ensureSpace(sizing.lineHeight);
  const headerParts = [
    `Key: ${formatKeyLabel(key)}`,
    `Time: ${defaultTimeSig[0]}/${defaultTimeSig[1]}`,
    `Tempo: ${clampBpm(tempo)} BPM`,
  ];
  if (style.trim()) headerParts.push(`Style: ${style.trim()}`);
  drawText(doc, headerParts.join("    "), PAGE_MARGIN, y, [0, 0, 0]);
  y += sizing.lineHeight + sizing.sectionGap;

  if (arrangement.length === 0) {
    doc.setFont("helvetica", "italic");
    ensureSpace(sizing.lineHeight);
    doc.text("(no arrangement yet)", PAGE_MARGIN, y);
    return new Uint8Array(doc.output("arraybuffer"));
  }

  // ── body ────────────────────────────────────────────────────────────────
  doc.setFontSize(sizing.bodyFontSize);

  for (const section of renderArrangement(structure)) {
    // section name
    doc.setFont("helvetica", "normal");
    ensureSpace(sizing.lineHeight);
    drawText(doc, section.name, PAGE_MARGIN, y, [120, 120, 120]);
    y += sizing.lineHeight;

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
          sizing,
        );
        const barWidth = barItems.reduce((sum, item) => sum + item.width, 0);

        if (lineItems.length && lineWidth + barWidth > contentWidth) {
          ensureSpace(sizing.lineHeight);
          drawItems(doc, lineItems, PAGE_MARGIN, y, sizing);
          y += sizing.lineHeight;
          lineItems = [];
          lineWidth = 0;
        }
        lineItems.push(...barItems);
        lineWidth += barWidth;
      }
      if (lineItems.length) {
        ensureSpace(sizing.lineHeight);
        drawItems(doc, lineItems, PAGE_MARGIN, y, sizing);
        y += sizing.lineHeight;
      }
    } else if (mode === "cl") {
      if (section.lyricLines.length === 0) italicLine("(no lines yet)");
      for (const line of section.lyricLines) {
        if (line.linked) {
          // No wrapping here (pre-existing behavior, unchanged) and no
          // leading/double bar (mirrors ChordsAndLyricsView on screen) — every
          // bar gets a single trailing separator, including the last.
          const items = line.chords.flatMap((chords) =>
            buildBarItems(doc, tokensForChords(chords, notationStyle), false, false, sizing),
          );
          ensureSpace(sizing.lineHeight);
          drawItems(doc, items, PAGE_MARGIN, y, sizing);
          y += sizing.lineHeight;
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

    y += sizing.sectionGap;
  }

  return new Uint8Array(doc.output("arraybuffer"));
}
