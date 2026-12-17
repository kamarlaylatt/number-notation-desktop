import {
  Chord,
  DEGREE_SEMITONE,
  FLAT_KEYS,
  KEYS,
  KEY_SEMITONE,
  NOTE_NAMES_FLAT,
  NOTE_NAMES_SHARP,
  MusicStructure,
  NotationStyle,
  PreviewFontSize,
  PreviewMode,
  formatKeyLabel,
  getSectionLyricLine,
  qualitySuffix,
  renderArrangement,
  renderCleanLyricLine,
  renderLyricsOnly,
  withNotationStyle,
} from "@/lib/music";
import { beatsPerBar, clampBpm } from "@/lib/metronome";

/** Mirrors `preview-panel.tsx`'s `FONT_SIZE_CLASSES` (base = 16px text, etc.)
 *  in pixels instead of Tailwind classes — the exported page has no Tailwind.
 *  Keep this table in step with that one and `PDF_SIZING` in `pdf-export.ts`
 *  when adding a PreviewFontSize. */
const HTML_SIZING: Record<
  PreviewFontSize,
  { main: number; secondary: number; tagHeight: number; lineGap: number; rowGap: number }
> = {
  base: { main: 16, secondary: 14, tagHeight: 16, lineGap: 4, rowGap: 4 },
  lg: { main: 18, secondary: 16, tagHeight: 20, lineGap: 6, rowGap: 6 },
  xl: { main: 20, secondary: 18, tagHeight: 24, lineGap: 8, rowGap: 8 },
  "2xl": { main: 24, secondary: 20, tagHeight: 28, lineGap: 10, rowGap: 10 },
};

const CHART_FONT =
  'ui-monospace, "SFMono-Regular", "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';
const UI_FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function separator(variant: "single" | "double"): string {
  return `<span class="bar-sep ${variant}" aria-hidden="true"></span>`;
}

/** Compact JSON shape the inline key-change runtime reads back off each chord
 *  token's `data-chord` attribute. `q` is the already-rendered quality suffix
 *  (preset or custom text), so the runtime never needs the QUALITY tables. */
function chordMeta(chord: Chord): string {
  return JSON.stringify({
    n: chord.note,
    a: chord.accidental ?? "",
    q: qualitySuffix(chord.quality),
    b: chord.baseDegree && chord.baseDegree !== "-" ? chord.baseDegree : "",
    ba: chord.baseAccidental ?? "",
  });
}

function renderChordSpan(
  display: string,
  raw: Chord | undefined,
  key: string,
  isRest: boolean,
): string {
  const className = isRest ? "token rest" : "token chord";
  if (!isRest && raw && key !== "Number") {
    return `<span class="${className}" data-chord="${escapeHtml(chordMeta(raw))}">${escapeHtml(display)}</span>`;
  }
  return `<span class="${className}">${escapeHtml(display)}</span>`;
}

function renderTokens(
  renderedChords: string[],
  rawChords: Chord[] | undefined,
  key: string,
  notationStyle: NotationStyle,
): string {
  const display = withNotationStyle(renderedChords, notationStyle);
  return display
    .map((token, i) =>
      renderChordSpan(token, rawChords?.[i], key, renderedChords[i] === "-"),
    )
    .join("");
}

function renderSection(name: string, body: string): string {
  return `<section class="section"><p class="section-name">${escapeHtml(name)}</p><div class="section-body">${body}</div></section>`;
}

function rawSectionById(structure: MusicStructure, sectionId: number) {
  return structure.data.sections.find((s) => s.id === sectionId);
}

function rawChordsForLink(section: { bars: { id: number; notes: { chord: Chord }[] }[] }, link?: number[]): Chord[][] {
  if (!link || link.length === 0) return [];
  const linkSet = new Set(link);
  return section.bars
    .filter((bar) => linkSet.has(bar.id))
    .map((bar) => bar.notes.map((n) => n.chord));
}

function renderChordsMode(
  structure: MusicStructure,
  key: string,
  notationStyle: NotationStyle,
): string {
  return renderArrangement(structure)
    .map((section) => {
      const rawSection = rawSectionById(structure, section.sectionId);
      const barsHtml = section.bars
        .map((bar, i) => {
          const rawBar = rawSection?.bars[i];
          const rawChords = rawBar?.notes.map((n) => n.chord);
          const ts = bar.tsLabel
            ? `<span class="token rest">${escapeHtml(bar.tsLabel)}</span>`
            : "";
          const tokens = renderTokens(bar.chords, rawChords, key, notationStyle);
          const leading = i === 0 ? separator("double") : "";
          const trailing = separator(i === section.bars.length - 1 ? "double" : "single");
          return `<span class="bar">${leading}<span class="tokens">${ts}${tokens}</span>${trailing}</span>`;
        })
        .join("");
      return renderSection(section.name, `<div class="bar-row">${barsHtml}</div>`);
    })
    .join("");
}

function renderChordsAndLyricsMode(
  structure: MusicStructure,
  key: string,
  notationStyle: NotationStyle,
): string {
  return renderArrangement(structure)
    .map((section) => {
      const rawSection = rawSectionById(structure, section.sectionId);
      const linesHtml = section.lyricLines
        .map((line, lineIndex) => {
          if (!line.linked) {
            return `<div class="cl-line"><p class="lyric-line">${escapeHtml(line.text)}</p></div>`;
          }
          const source = rawSection ? getSectionLyricLine(structure, section.sectionId, lineIndex) : undefined;
          const rawBars = rawSection ? rawChordsForLink(rawSection, source?.link) : [];
          const chordBars = line.chords
            .map((barChords, barIndex) => {
              const tokens = renderTokens(
                barChords,
                rawBars[barIndex],
                key,
                notationStyle,
              );
              return `<span class="bar"><span class="tokens">${tokens}</span>${separator("single")}</span>`;
            })
            .join("");
          return (
            `<div class="cl-line">` +
            `<div class="bar-row cl-chords">${chordBars}</div>` +
            `<p class="lyric-line">${escapeHtml(line.text)}</p>` +
            `</div>`
          );
        })
        .join("");
      return renderSection(section.name, linesHtml);
    })
    .join("");
}

function renderCleanCell(
  text: string,
  chords: string[],
  chordIndices: number[],
  rawChords: Chord[],
  key: string,
  trailing = false,
): string {
  const tags = chords
    .map((chord, i) => renderChordSpan(chord, rawChords[chordIndices[i]], key, false))
    .join(" ");
  return (
    `<span class="clean-word${trailing ? " trailing" : ""}">` +
    `<span class="chord-tag">${tags}</span>` +
    (trailing ? "" : `<span class="word">${escapeHtml(text)}</span>`) +
    `</span>`
  );
}

function renderCleanLyricsMode(structure: MusicStructure, key: string): string {
  return renderArrangement(structure)
    .map((section) => {
      const rawSection = rawSectionById(structure, section.sectionId);
      const linesHtml = section.lyricLines
        .map((_line, lineIndex) => {
          const source = getSectionLyricLine(structure, section.sectionId, lineIndex);
          if (!source) return "";
          const clean = renderCleanLyricLine(source, section.bars);
          const rawChords = rawSection
            ? rawChordsForLink(rawSection, source.link)
                .flat()
                .filter((c) => c.note !== "-")
            : [];
          const words = clean.words
            .map((word, i) =>
              renderCleanCell(
                word.word,
                word.chordsAbove,
                clean.wordChordIndices[i],
                rawChords,
                key,
              ),
            )
            .join("");
          const trailing = clean.trailingChords.length
            ? renderCleanCell(
                "",
                clean.trailingChords,
                clean.trailingChordIndices,
                rawChords,
                key,
                true,
              )
            : "";
          return `<p class="clean-line">${words}${trailing}</p>`;
        })
        .join("");
      return renderSection(section.name, linesHtml);
    })
    .join("");
}

function renderLyricsOnlyMode(structure: MusicStructure): string {
  return renderLyricsOnly(structure)
    .map((section) => {
      const lines = section.lines
        .map((line) => `<p class="lyric-line">${escapeHtml(line)}</p>`)
        .join("");
      return renderSection(section.sectionName, lines);
    })
    .join("");
}

function buildStyles(fontSize: PreviewFontSize): string {
  const sizing = HTML_SIZING[fontSize];
  return `
:root {
  --fs-main: ${sizing.main}px;
  --fs-secondary: ${sizing.secondary}px;
  --tag-h: ${sizing.tagHeight}px;
  --line-gap: ${sizing.lineGap}px;
  --row-gap: ${sizing.rowGap}px;
  --ink: #1c1917;
  --muted: #78716c;
  --chord: #a15200;
  --rule: #0f766e;
  --paper: #ffffff;
  --chrome: #fafaf9;
  --border: #e7e5e4;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: ${UI_FONT};
  line-height: 1.5;
}
.sheet {
  max-width: 54rem;
  margin: 0 auto;
  padding: 2rem 1.25rem calc(6rem + env(safe-area-inset-bottom, 0px));
}
.masthead h1 {
  margin: 0;
  font-size: clamp(1.5rem, 4vw, 2rem);
  line-height: 1.2;
  font-weight: 700;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}
.meta {
  margin: 0.5rem 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.25rem;
  color: var(--muted);
  font-size: 0.875rem;
}
.toolbar {
  margin-top: 1rem;
  padding: 0.625rem 0.75rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  border: 1px solid var(--border);
  border-radius: 0.75rem;
  background: var(--chrome);
  font-size: 0.875rem;
}
.toolbar-field {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--muted);
}
.toolbar-key {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}
.toolbar select {
  font: inherit;
  color: var(--ink);
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  padding: 0.25rem 0.5rem;
}
.toolbar-actions {
  margin-left: auto;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.meta-tempo {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}
.meta-play,
.key-play {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 9999px;
  background: var(--paper);
  color: var(--ink);
  cursor: pointer;
}
.meta-play:hover,
.key-play:hover { background: #f5f5f4; }
.meta-play:focus-visible,
.key-play:focus-visible { outline: 2px solid var(--rule); outline-offset: 2px; }
.meta-play svg,
.key-play svg { display: block; width: 0.75rem; height: 0.75rem; }
.meta-play .icon-stop { display: none; }
.meta-play[aria-pressed="true"] {
  background: var(--ink);
  border-color: var(--ink);
  color: #fff;
}
.meta-play[aria-pressed="true"] .icon-play { display: none; }
.meta-play[aria-pressed="true"] .icon-stop { display: block; }
.beat-dots {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}
.beat-dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 9999px;
  border: 1px solid var(--rule);
  background: transparent;
}
.beat-dot.accent { border-color: var(--chord); }
.beat-dot.active { background: var(--rule); }
.beat-dot.accent.active { background: var(--chord); }
.toolbar-button {
  font: inherit;
  color: var(--ink);
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  padding: 0.375rem 0.75rem;
  cursor: pointer;
}
.toolbar-button:hover { background: #f5f5f4; }
.toolbar-button:focus-visible,
.toolbar select:focus-visible { outline: 2px solid var(--rule); outline-offset: 2px; }
.content {
  margin-top: 1.5rem;
  font-family: ${CHART_FONT};
  overflow-x: auto;
}
.section + .section { margin-top: 1rem; }
.mode-chords .section + .section { margin-top: 0.75rem; }
.section-name {
  margin: 0 0 var(--line-gap);
  font-family: ${UI_FONT};
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}
.section-body > * + * { margin-top: var(--line-gap); }
.bar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  row-gap: var(--row-gap);
  font-size: var(--fs-main);
  line-height: 1.5;
}
.cl-chords {
  font-size: var(--fs-secondary);
  font-weight: 500;
}
.bar { display: inline-flex; align-items: stretch; white-space: nowrap; }
.tokens { display: inline-flex; align-items: baseline; gap: 0.5rem; }
.token.chord { color: var(--chord); }
.token.rest { color: var(--muted); }
.bar-sep {
  display: inline-flex;
  align-items: stretch;
  margin: 0 0.375rem;
}
.bar-sep::before,
.bar-sep.double::after {
  content: "";
  display: block;
  width: 1.5px;
  align-self: stretch;
  background: var(--rule);
  opacity: 0.55;
}
.bar-sep.double { gap: 3px; }
.lyric-line {
  margin: 0;
  font-family: ${CHART_FONT};
  font-size: var(--fs-main);
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.cl-line + .cl-line { margin-top: var(--line-gap); }
.cl-chords + .lyric-line { margin-top: var(--line-gap); }
.clean-line {
  margin: 0;
  white-space: nowrap;
  font-size: var(--fs-main);
  line-height: 1.25;
}
.clean-word {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  vertical-align: top;
  margin-right: 0.5rem;
}
.chord-tag {
  height: var(--tag-h);
  font-size: var(--fs-secondary);
  font-weight: 600;
  line-height: 1;
  color: var(--chord);
  white-space: nowrap;
}
.word { line-height: 1.25; }
.empty { margin: 0; color: var(--muted); font-style: italic; }
.notice {
  margin: 1rem 0 0;
  padding: 0.75rem 0.875rem;
  border: 1px solid #e7c48b;
  border-radius: 0.75rem;
  background: #fff8eb;
  color: #78350f;
  font-size: 0.875rem;
  line-height: 1.5;
}
.help {
  margin-top: 0.5rem;
  font-size: 0.8125rem;
  color: var(--muted);
}
.help summary {
  cursor: pointer;
  width: fit-content;
  padding: 0.25rem 0;
  color: var(--ink);
  font-weight: 500;
}
.help summary:focus-visible { outline: 2px solid var(--rule); outline-offset: 2px; }
.help ul { margin: 0.25rem 0 0; padding-left: 1.25rem; }
.help li + li { margin-top: 0.25rem; }
.scroll-controls {
  position: fixed;
  right: 1.5rem;
  bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.scroll-controls[hidden] { display: none; }
.scroll-key {
  display: flex;
  width: 5.5rem;
  height: 5.5rem;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 9999px;
  border: 1px solid rgba(28, 25, 23, 0.2);
  background: rgba(255, 255, 255, 0.75);
  color: var(--ink);
  touch-action: none;
  user-select: none;
  cursor: pointer;
  opacity: 0.1;
  transition: opacity 0.15s;
}
.scroll-key:enabled:hover { opacity: 0.6; }
.scroll-key:enabled:active { opacity: 1; }
.scroll-key:focus-visible { opacity: 1; }
.scroll-key:disabled { opacity: 0.05; cursor: default; }
@media (max-width: 639px) {
  .tokens { gap: 0.25rem; }
}
@media print {
  @page { margin: 14mm; }
  body { background: #fff; }
  .no-print { display: none !important; }
  .sheet {
    max-width: none;
    padding: 0;
  }
  .content { overflow-x: visible; }
  .section { break-inside: avoid; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;
}

function buildRuntimeScript(bpm: number, beatsCount: number): string {
  const tables = JSON.stringify({
    keys: KEY_SEMITONE,
    deg: DEGREE_SEMITONE,
    sharp: NOTE_NAMES_SHARP,
    flat: NOTE_NAMES_FLAT,
    flatKeys: Object.fromEntries(Array.from(FLAT_KEYS).map((k) => [k, true])),
  }).replace(/</g, "\\u003c");

  return `(function () {
  var TABLES = ${tables};
  var KEYS = TABLES.keys, DEG = TABLES.deg, SHARP = TABLES.sharp, FLAT = TABLES.flat;
  var FLAT_KEYS = TABLES.flatKeys;

  function noteName(degree, accidental, key) {
    var keyIndex = KEYS[key];
    if (keyIndex === undefined) return '?';
    var noteIndex = (keyIndex + DEG[degree]) % 12;
    if (accidental === '#') noteIndex = (noteIndex + 1) % 12;
    if (accidental === 'b') noteIndex = (noteIndex + 11) % 12;
    var useFlat = accidental === 'b' ? true : accidental === '#' ? false : !!FLAT_KEYS[key];
    var raw = useFlat ? FLAT[noteIndex] : SHARP[noteIndex];
    return raw.replace(/#/g, '\\u266f').replace(/b/g, '\\u266d');
  }

  function chordLabel(meta, key) {
    var root = noteName(meta.n, meta.a, key);
    var base = meta.b ? '/' + noteName(meta.b, meta.ba, key) : '';
    return root + (meta.q || '') + base;
  }

  var keySelect = document.getElementById('key-select');
  var keyChordBtn = document.getElementById('key-chord-button');
  function keyDisplayLabel() {
    var opt = keySelect && keySelect.options && keySelect.options[keySelect.selectedIndex];
    var text = opt && (opt.textContent || opt.text);
    return text || (keySelect ? keySelect.value : '');
  }
  function syncKeyChordLabel() {
    if (!keyChordBtn) return;
    var label = keyDisplayLabel();
    var title = 'Play root chord in ' + label;
    keyChordBtn.title = title;
    keyChordBtn.setAttribute('aria-label', title);
  }
  if (keySelect) {
    keySelect.addEventListener('change', function () {
      var key = keySelect.value;
      var els = document.querySelectorAll('[data-chord]');
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        try {
          el.textContent = chordLabel(JSON.parse(el.getAttribute('data-chord') || '{}'), key);
        } catch (err) {}
      }
      syncKeyChordLabel();
    });
  }

  if (keyChordBtn && keySelect) {
    var chordCtx = null;
    var chordMaster = null;
    var chordBuses = [];
    var PREVIEW_ROOT_MIDI = 60;
    var TRIAD_INTERVALS = [0, 4, 7];
    var PREVIEW_PARTIALS = [
      { ratio: 1, level: 0.14, decay: 3.2 },
      { ratio: 2, level: 0.035, decay: 1.8 },
      { ratio: 3, level: 0.012, decay: 1.1 }
    ];
    function getChordContext() {
      if (!chordCtx) {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        try {
          chordCtx = new Ctor();
          chordMaster = chordCtx.createGain();
          chordMaster.gain.value = 0.8;
          chordMaster.connect(chordCtx.destination);
        } catch (err) {
          chordCtx = null;
          chordMaster = null;
          return null;
        }
      }
      if (chordCtx.state === 'suspended' && chordCtx.resume) {
        try {
          var resumed = chordCtx.resume();
          if (resumed && resumed.catch) resumed.catch(function () {});
        } catch (err) {}
      }
      return chordCtx;
    }
    function scheduleChordNote(frequency, time, destination) {
      for (var i = 0; i < PREVIEW_PARTIALS.length; i++) {
        var partial = PREVIEW_PARTIALS[i];
        var osc = chordCtx.createOscillator();
        var gain = chordCtx.createGain();
        osc.type = partial.ratio === 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(frequency * partial.ratio, time);
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.exponentialRampToValueAtTime(partial.level, time + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + partial.decay);
        osc.connect(gain);
        gain.connect(destination);
        osc.start(time);
        osc.stop(time + partial.decay + 0.1);
      }
    }
    keyChordBtn.addEventListener('click', function () {
      var semitone = keySelect.value === 'Number' ? undefined : KEYS[keySelect.value];
      if (semitone === undefined) return;
      var ctx = getChordContext();
      if (!ctx) return;
      var now = ctx.currentTime;
      for (var i = 0; i < chordBuses.length; i++) {
        var oldBus = chordBuses[i];
        try {
          oldBus.gain.cancelScheduledValues(now);
          oldBus.gain.setTargetAtTime(0.0001, now, 0.015);
        } catch (err) {}
        setTimeout((function (bus) {
          return function () { try { bus.disconnect(); } catch (err) {} };
        })(oldBus), 200);
      }
      chordBuses = [];
      var bus = ctx.createGain();
      bus.connect(chordMaster);
      chordBuses.push(bus);
      var start = now + 0.02;
      for (var j = 0; j < TRIAD_INTERVALS.length; j++) {
        var midi = PREVIEW_ROOT_MIDI + semitone + TRIAD_INTERVALS[j];
        var frequency = 440 * Math.pow(2, (midi - 69) / 12);
        scheduleChordNote(frequency, start, bus);
      }
    });
    syncKeyChordLabel();
  }

  var printBtn = document.getElementById('print-button');
  if (printBtn) printBtn.addEventListener('click', function () { window.print(); });

  (function () {
    var btn = document.getElementById('metronome-button');
    var beatWrap = document.getElementById('metronome-beats');
    if (!btn) return;

    var BPM = ${bpm};
    var BEATS_PER_BAR = ${beatsCount};
    var SCHEDULER_INTERVAL_MS = 25;
    var SCHEDULE_AHEAD_S = 0.12;
    var START_DELAY_S = 0.06;
    var DOWNBEAT_FREQ_HZ = 1000;
    var BEAT_FREQ_HZ = 700;
    var CLICK_LEVEL = 0.5;
    var CLICK_ATTACK_S = 0.002;
    var CLICK_DECAY_S = 0.06;
    var CLICK_STOP_S = 0.07;
    var secondsPerBeat = 60 / BPM;

    var ctx = null;
    var master = null;
    var playing = false;
    var starting = false;
    var generation = 0;
    var intervalId = null;
    var rafId = null;
    var nextBeatTime = 0;
    var nextBeatIndex = 0;
    var visualQueue = [];
    var sources = [];
    var dots = beatWrap ? beatWrap.querySelectorAll('.beat-dot') : [];

    function setDots(beat) {
      for (var i = 0; i < dots.length; i++) {
        if (i === beat) dots[i].classList.add('active');
        else dots[i].classList.remove('active');
      }
    }
    function syncButton() {
      btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      btn.setAttribute('aria-label', playing ? 'Stop metronome' : 'Play metronome');
      btn.title = playing ? 'Stop metronome' : 'Play a metronome click at ' + BPM + ' BPM';
    }
    function stop() {
      generation += 1;
      playing = false;
      starting = false;
      if (intervalId !== null) { clearInterval(intervalId); intervalId = null; }
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      visualQueue = [];
      for (var i = 0; i < sources.length; i++) {
        try { sources[i].stop(); } catch (err) {}
      }
      sources = [];
      syncButton();
      setDots(-1);
    }
    function scheduleClick(time, accent) {
      var osc = ctx.createOscillator();
      var env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(accent ? DOWNBEAT_FREQ_HZ : BEAT_FREQ_HZ, time);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.exponentialRampToValueAtTime(CLICK_LEVEL, time + CLICK_ATTACK_S);
      env.gain.exponentialRampToValueAtTime(0.0001, time + CLICK_DECAY_S);
      osc.connect(env);
      env.connect(master);
      osc.start(time);
      osc.stop(time + CLICK_STOP_S);
      sources.push(osc);
      osc.onended = function () {
        var idx = sources.indexOf(osc);
        if (idx >= 0) sources.splice(idx, 1);
      };
    }
    function scheduleDue() {
      if (!ctx || !playing) return;
      var now = ctx.currentTime;
      if (nextBeatTime < now) {
        nextBeatTime = now + START_DELAY_S;
        visualQueue = [];
      }
      while (nextBeatTime < now + SCHEDULE_AHEAD_S) {
        var beat = nextBeatIndex % BEATS_PER_BAR;
        var time = nextBeatTime;
        scheduleClick(time, beat === 0);
        visualQueue.push({ time: time, beat: beat });
        nextBeatTime += secondsPerBeat;
        nextBeatIndex = (nextBeatIndex + 1) % BEATS_PER_BAR;
      }
    }
    function pumpVisual() {
      var step = function () {
        if (!ctx || !playing) return;
        var now = ctx.currentTime;
        var latest = -1;
        while (visualQueue.length > 0 && visualQueue[0].time <= now) {
          latest = visualQueue.shift().beat;
        }
        if (latest >= 0) setDots(latest);
        rafId = requestAnimationFrame(step);
      };
      step();
    }
    function start() {
      if (playing || starting) return;
      var g = ++generation;
      starting = true;
      try {
        if (!ctx) {
          var Ctor = window.AudioContext || window.webkitAudioContext;
          if (!Ctor) throw new Error('Web Audio is not available');
          ctx = new Ctor();
          master = ctx.createGain();
          master.gain.value = 1;
          master.connect(ctx.destination);
        }
        var begin = function () {
          if (g !== generation) return;
          starting = false;
          playing = true;
          nextBeatTime = ctx.currentTime + START_DELAY_S;
          nextBeatIndex = 0;
          visualQueue = [];
          syncButton();
          scheduleDue();
          intervalId = setInterval(scheduleDue, SCHEDULER_INTERVAL_MS);
          rafId = requestAnimationFrame(pumpVisual);
        };
        if (ctx.state === 'suspended' && ctx.resume) {
          ctx.resume().then(begin, function () { starting = false; });
        } else {
          begin();
        }
      } catch (err) {
        starting = false;
        stop();
      }
    }
    btn.addEventListener('click', function () {
      if (playing) stop();
      else start();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') stop();
    });
    window.addEventListener('pagehide', stop);
  })();

  (function () {
    var up = document.getElementById('scroll-up');
    var down = document.getElementById('scroll-down');
    var wrap = document.getElementById('scroll-controls');
    if (!up || !down || !wrap) return;

    var TAP_STEP_RATIO = 0.6;
    var TAP_ANIMATION_MS = 2000;
    var HOLD_DELAY_MS = 240;
    var HOLD_SPEED_PX_PER_S = 24;
    var EDGE_EPSILON_PX = 1;
    var reducedQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var animationId = null;
    var holdTimer = null;
    var holding = false;
    var pressed = false;

    function prefersReducedMotion() { return !!(reducedQuery && reducedQuery.matches); }
    function maxScroll() {
      var doc = document.documentElement;
      return Math.max(0, doc.scrollHeight - doc.clientHeight);
    }
    function currentY() {
      return window.scrollY || document.documentElement.scrollTop || 0;
    }
    function setY(y) { window.scrollTo(0, y); }
    function stopAnimation() {
      if (animationId !== null) { cancelAnimationFrame(animationId); animationId = null; }
    }
    function clearHoldTimer() {
      if (holdTimer !== null) { clearTimeout(holdTimer); holdTimer = null; }
    }
    function update() {
      var max = maxScroll();
      var y = currentY();
      var scrollable = max > EDGE_EPSILON_PX;
      wrap.hidden = !scrollable;
      up.disabled = !scrollable || y <= EDGE_EPSILON_PX;
      down.disabled = !scrollable || y >= max - EDGE_EPSILON_PX;
    }
    function step(dir) {
      stopAnimation();
      var start = currentY();
      var max = maxScroll();
      var viewport = document.documentElement.clientHeight;
      var target = Math.max(0, Math.min(max, start + dir * viewport * TAP_STEP_RATIO));
      if (prefersReducedMotion() || Math.abs(target - start) < EDGE_EPSILON_PX) {
        setY(target);
        update();
        return;
      }
      var startedAt = performance.now();
      function tick(now) {
        var progress = Math.min(1, (now - startedAt) / TAP_ANIMATION_MS);
        var eased = progress * progress * (3 - 2 * progress);
        setY(start + (target - start) * eased);
        animationId = progress < 1 ? requestAnimationFrame(tick) : null;
      }
      animationId = requestAnimationFrame(tick);
    }
    function startHold(dir) {
      stopAnimation();
      holding = true;
      var last = performance.now();
      function tick(now) {
        var dt = Math.min(now - last, 50) / 1000;
        last = now;
        var before = currentY();
        var max = maxScroll();
        var next = Math.max(0, Math.min(max, before + dir * HOLD_SPEED_PX_PER_S * dt));
        setY(next);
        if (next === before) { animationId = null; holding = false; return; }
        animationId = requestAnimationFrame(tick);
      }
      animationId = requestAnimationFrame(tick);
    }
    function onPointerDown(dir, event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      pressed = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch (err) {}
      stopAnimation();
      clearHoldTimer();
      holdTimer = setTimeout(function () {
        holdTimer = null;
        startHold(dir);
      }, HOLD_DELAY_MS);
    }
    function onPointerUp(dir) {
      if (!pressed) return;
      pressed = false;
      clearHoldTimer();
      if (holding) { holding = false; stopAnimation(); return; }
      step(dir);
    }
    function onPointerEnd() {
      pressed = false;
      clearHoldTimer();
      if (holding) { holding = false; stopAnimation(); }
    }
    function onClick(dir, event) {
      if (event.detail === 0) step(dir);
    }
    function wire(button, dir) {
      button.addEventListener('pointerdown', function (e) { onPointerDown(dir, e); });
      button.addEventListener('pointerup', function () { onPointerUp(dir); });
      button.addEventListener('pointercancel', onPointerEnd);
      button.addEventListener('lostpointercapture', onPointerEnd);
      button.addEventListener('click', function (e) { onClick(dir, e); });
      button.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }

    wire(up, -1);
    wire(down, 1);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(update).observe(document.body);
    }
    update();
  })();
})();`;
}

const CHEVRON_UP =
  '<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';
const CHEVRON_DOWN =
  '<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const PLAY_ICON =
  '<svg class="icon-play" viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
const STOP_ICON =
  '<svg class="icon-stop" viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1"/></svg>';

export function buildSongHtml(
  title: string,
  tempo: number,
  style: string,
  structure: MusicStructure,
  mode: PreviewMode = "chords",
  notationStyle: NotationStyle = "dash",
  fontSize: PreviewFontSize = "base",
): string {
  const { key, arrangement } = structure.data;
  const defaultTimeSig: [number, number] = structure.data.defaultTimeSig ?? [4, 4];
  const displayTitle = title.trim() || "Untitled song";
  const bpm = clampBpm(tempo);
  const beats = beatsPerBar(defaultTimeSig);
  const beatDots = Array.from(
    { length: beats },
    (_, i) => `<span class="beat-dot${i === 0 ? " accent" : ""}"></span>`,
  ).join("");
  const metronomeControl =
    `<button id="metronome-button" type="button" class="meta-play no-print" aria-pressed="false" aria-label="Play metronome" title="Play a metronome click at ${bpm} BPM">${PLAY_ICON}${STOP_ICON}</button>` +
    `<span id="metronome-beats" class="beat-dots no-print" aria-hidden="true" title="Beat indicator, ${beats} beats per bar">${beatDots}</span>`;

  const metaParts = [
    `Key: <span id="key-label">${escapeHtml(formatKeyLabel(key))}</span>`,
    `Time: ${defaultTimeSig[0]}/${defaultTimeSig[1]}`,
    `<span class="meta-tempo">Tempo: ${bpm} BPM${metronomeControl}</span>`,
  ];
  if (style.trim()) metaParts.push(`Style: ${escapeHtml(style.trim())}`);

  let bodyHtml: string;
  let modeClass: string;
  if (arrangement.length === 0) {
    modeClass = "mode-chords";
    bodyHtml = `<p class="empty">(no arrangement yet)</p>`;
  } else if (mode === "cl") {
    modeClass = "mode-cl";
    bodyHtml = renderChordsAndLyricsMode(structure, key, notationStyle);
  } else if (mode === "clean") {
    modeClass = "mode-clean";
    bodyHtml = renderCleanLyricsMode(structure, key);
  } else if (mode === "lyrics") {
    modeClass = "mode-lyrics";
    bodyHtml = renderLyricsOnlyMode(structure);
  } else {
    modeClass = "mode-chords";
    bodyHtml = renderChordsMode(structure, key, notationStyle);
  }

  const showKeySelector =
    arrangement.length > 0 && mode !== "lyrics" && key !== "Number";
  const keyOptions = KEYS.map(
    (k) =>
      `<option value="${escapeHtml(k)}"${k === key ? " selected" : ""}>${escapeHtml(formatKeyLabel(k))}</option>`,
  ).join("");

  const keyTitle = `Play root chord in ${formatKeyLabel(key)}`;
  const toolbar = `<div class="toolbar no-print">${
    showKeySelector
      ? `<span class="toolbar-key"><label class="toolbar-field" for="key-select" title="Transposes this chart only — the header keeps the song's original key">Key <select id="key-select" aria-label="Change key for this chart">${keyOptions}</select></label>` +
        `<button id="key-chord-button" type="button" class="key-play no-print" aria-label="${escapeHtml(keyTitle)}" title="${escapeHtml(keyTitle)}">${PLAY_ICON}</button></span>`
      : ""
  }<div class="toolbar-actions"><button id="print-button" type="button" class="toolbar-button">Print / Save PDF</button></div></div>`;

  const help = `<details class="help no-print">
<summary>Trouble viewing? Tips for opening &amp; printing</summary>
<ul>
<li>Open this file with a browser such as Chrome, Safari, Edge, or Firefox. It works offline — no internet connection is needed.</li>
<li>On a phone or tablet: if this opens as raw text or in the wrong app, tap <strong>Share / Open with</strong> and choose a browser. If one app can't open it, try another browser.</li>
<li>To save as PDF, use the <strong>Print / Save PDF</strong> button above, or your browser's menu (<strong>Print</strong>, often <strong>Ctrl+P</strong> / <strong>⌘P</strong>).</li>
<li>The <strong>Play</strong> button next to <strong>Key</strong> plays the selected key's root chord (major tonic triad) on a short piano-like tone; it follows whichever key you pick in the selector.</li>
<li>The <strong>Play</strong> button next to <strong>Tempo</strong> at the top sounds a click at ${bpm} BPM with the downbeat accented on beat 1 — turn your device volume up if you don't hear it.</li>
<li>Changing the <strong>Key</strong> only transposes the chords in this chart; the header keeps the song's original key.</li>
</ul>
</details>`;

  const noscriptNotice = `<noscript><div class="notice no-print">Interactive features (changing key, metronome, scroll buttons, print button) need JavaScript. This chart is still readable as-is — for the full experience, open this file in Chrome, Safari, Edge, or Firefox.</div></noscript>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(displayTitle)}</title>
<style>${buildStyles(fontSize)}</style>
</head>
<body>
<main class="sheet">
<header class="masthead">
<h1>${escapeHtml(displayTitle)}</h1>
<p class="meta">${metaParts.map((part) => `<span>${part}</span>`).join("")}</p>
</header>
${noscriptNotice}
${toolbar}
${help}
<article class="content ${modeClass}">
${bodyHtml}
</article>
</main>
<div id="scroll-controls" class="scroll-controls no-print" hidden>
<button id="scroll-up" class="scroll-key" type="button" aria-label="Scroll up" title="Scroll up">${CHEVRON_UP}</button>
<button id="scroll-down" class="scroll-key" type="button" aria-label="Scroll down" title="Scroll down">${CHEVRON_DOWN}</button>
</div>
<script>${buildRuntimeScript(bpm, beats)}</script>
</body>
</html>
`;
}
