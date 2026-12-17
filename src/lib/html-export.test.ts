import { describe, expect, it } from "vitest";
import { buildSongHtml } from "@/lib/html-export";
import { KEYS, formatKeyLabel, renderChord, type Chord, type MusicStructure } from "@/lib/music";

function makeStructure(overrides?: Partial<MusicStructure["data"]>): MusicStructure {
  return {
    version: 0.2,
    data: {
      key: "C",
      defaultTimeSig: [4, 4],
      arrangement: [1],
      sections: [
        {
          id: 1,
          name: "Verse",
          bars: [
            {
              id: 1,
              timeSignature: [4, 4],
              notes: [
                { chord: { note: "1", quality: "maj" } },
                { chord: { note: "-" } },
                { chord: { note: "4", quality: "maj" } },
                { chord: { note: "-" } },
              ],
            },
          ],
          lyrics: [
            {
              id: 1,
              text: "Give thanks",
              link: [1],
              chordWordIndices: { 0: 0, 1: 1 },
            },
          ],
        },
      ],
      ...overrides,
    },
  };
}

function extractScript(html: string): string {
  const match = html.match(/<script>([\s\S]*)<\/script>/);
  if (!match) throw new Error("no inline script found");
  return match[1];
}

function decodeEntities(text: string): string {
  return text.replace(/&(quot|#39|lt|gt|amp);/g, (_m, code: string) => {
    switch (code) {
      case "quot":
        return '"';
      case "#39":
        return "'";
      case "lt":
        return "<";
      case "gt":
        return ">";
      default:
        return "&";
    }
  });
}

function runRuntime(html: string) {
  const script = extractScript(html);
  const chordEls = [...html.matchAll(/data-chord="([^"]*)"/g)].map((m) => {
    const raw = decodeEntities(m[1]);
    return { getAttribute: () => raw, textContent: "" };
  });
  const labelMatch = html.match(/<span id="key-label">([\s\S]*?)<\/span>/);
  const label = { textContent: decodeEntities(labelMatch?.[1] ?? "") };
  let changeHandler: (() => void) | null = null;
  const select = {
    value: "",
    addEventListener: (type: string, fn: () => void) => {
      if (type === "change") changeHandler = fn;
    },
  };
  const fakeDocument = {
    getElementById: (id: string) => {
      if (id === "key-select") return select;
      if (id === "key-label") return label;
      return null;
    },
    querySelectorAll: (selector: string) => (selector === "[data-chord]" ? chordEls : []),
  };
  new Function("document", "window", script)(fakeDocument, {});
  return {
    chordEls,
    label,
    changeTo: (key: string) => {
      select.value = key;
      changeHandler?.();
    },
  };
}

function runKeyChordRuntime(html: string) {
  const script = extractScript(html);
  const frequencies: number[] = [];
  class FakeAudioContext {
    state = "running";
    currentTime = 1;
    destination = {};
    resume() {
      return Promise.resolve();
    }
    createGain() {
      return {
        gain: {
          value: 0,
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
          cancelScheduledValues() {},
          setTargetAtTime() {},
        },
        connect() {},
        disconnect() {},
      };
    }
    createOscillator() {
      return {
        type: "sine",
        frequency: {
          setValueAtTime: (value: number) => frequencies.push(value),
        },
        connect() {},
        start() {},
        stop() {},
      };
    }
  }

  let changeHandler: (() => void) | null = null;
  let clickHandler: (() => void) | null = null;
  const select = {
    value: "C",
    selectedIndex: 0,
    options: [{ textContent: "C" }, { textContent: "D" }],
    addEventListener: (type: string, fn: () => void) => {
      if (type === "change") changeHandler = fn;
    },
  };
  const button = {
    title: "",
    attrs: {} as Record<string, string>,
    addEventListener: (type: string, fn: () => void) => {
      if (type === "click") clickHandler = fn;
    },
    setAttribute: (name: string, value: string) => {
      button.attrs[name] = value;
    },
  };
  const fakeDocument = {
    getElementById: (id: string) => {
      if (id === "key-select") return select;
      if (id === "key-chord-button") return button;
      return null;
    },
    querySelectorAll: () => [],
  };
  new Function("document", "window", script)(fakeDocument, { AudioContext: FakeAudioContext });
  return {
    frequencies,
    button,
    click: () => clickHandler?.(),
    changeTo: (key: string, selectedIndex: number) => {
      select.value = key;
      select.selectedIndex = selectedIndex;
      changeHandler?.();
    },
  };
}

describe("buildSongHtml", () => {
  it("produces a single self-contained document with inline CSS/JS and no external requests", () => {
    const html = buildSongHtml("Song", 120, "", makeStructure(), "chords");
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("<style>");
    expect(html).toContain("<script>");
    expect(html).not.toContain("<script src");
    expect(html).not.toContain("<link ");
    expect(html).not.toContain("http://");
    expect(html).not.toContain("https://");
  });

  it("escapes user content in markup, attributes and the runtime", () => {
    const structure = makeStructure();
    structure.data.sections[0].name = "<Verse>";
    structure.data.sections[0].lyrics[0].text = '<script>alert("x")</script>';
    const html = buildSongHtml(
      'My <Song> & "Friends"',
      120,
      "Rock <b>",
      structure,
      "lyrics",
    );
    expect(html).toContain("My &lt;Song&gt; &amp; &quot;Friends&quot;");
    expect(html).toContain("&lt;Verse&gt;");
    expect(html).toContain("Rock &lt;b&gt;");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(html).not.toContain('<script>alert("x")</script>');
    expect(html).not.toContain("<Verse>");
  });

  it("renders the header like the PDF export, including clamped tempo and optional style", () => {
    const html = buildSongHtml("My Song", 999, "  Pop  ", makeStructure(), "chords");
    expect(html).toContain("<h1>My Song</h1>");
    expect(html).toContain("Key: <span id=\"key-label\">C</span>");
    expect(html).toContain("Time: 4/4");
    expect(html).toContain("Tempo: 400 BPM");
    expect(html).toContain("Style: Pop");
    expect(buildSongHtml("Song", 120, "", makeStructure(), "chords")).not.toContain("Style:");
  });

  it("falls back to a placeholder title and an empty-arrangement message", () => {
    const structure = makeStructure({ arrangement: [] });
    const html = buildSongHtml("   ", 120, "", structure, "chords");
    expect(html).toContain("<title>Untitled song</title>");
    expect(html).toContain('<p class="empty">(no arrangement yet)</p>');
    expect(html).not.toContain('id="key-select"');
  });

  it("renders colored chord/rest tokens and double/single bar separators in Chords mode", () => {
    const structure = makeStructure();
    structure.data.sections[0].bars.push({
      id: 2,
      timeSignature: [3, 4],
      notes: [{ chord: { note: "5", quality: "dom7" } }],
    });
    const html = buildSongHtml("Song", 120, "", structure, "chords");
    expect(html).toContain('class="token chord"');
    expect(html).toContain('class="token rest"');
    expect(html).toContain("(3/4)");
    expect(html).toContain("bar-sep double");
    expect(html).toContain("bar-sep single");
  });

  it("applies the dash/slash notation style only to rests", () => {
    const dash = buildSongHtml("S", 120, "", makeStructure(), "chords", "dash");
    const slash = buildSongHtml("S", 120, "", makeStructure(), "chords", "slash");
    expect(dash).toMatch(/<span class="token rest">-<\/span>/);
    expect(slash).toMatch(/<span class="token rest">\/<\/span>/);
  });

  it("renders linked and unlinked lines in C & L mode", () => {
    const structure = makeStructure();
    structure.data.sections[0].lyrics.push({ id: 2, text: "unlinked line" });
    const html = buildSongHtml("Song", 120, "", structure, "cl");
    expect(html).toContain('class="bar-row cl-chords"');
    expect(html).toContain("Give thanks");
    expect(html).toContain("unlinked line");
    expect(html.match(/cl-line/g)?.length).toBeGreaterThanOrEqual(4); // class + bar-row, two lines
  });

  it("renders Clean L word/chord cells and trailing chords", () => {
    const structure = makeStructure();
    structure.data.sections[0].lyrics[0].chordWordIndices = { 0: 0, 1: 2 };
    const html = buildSongHtml("Song", 120, "", structure, "clean");
    expect(html).toContain('class="clean-line"');
    expect(html).toContain('class="clean-word trailing"');
    expect(html).toMatch(/class="token chord"[^>]*>C<\/span>/);
    expect(html).toMatch(/class="token chord"[^>]*>F<\/span>/);
    expect(html).toContain('<span class="word">Give</span>');
    expect(html).toContain('<span class="word">thanks</span>');
  });

  it("renders lyrics only with no chords and hides the key selector", () => {
    const html = buildSongHtml("Song", 120, "", makeStructure(), "lyrics");
    expect(html).toContain("Give thanks");
    expect(html).not.toContain('data-chord="');
    expect(html).not.toContain('id="key-select"');
  });

  it("shows the key selector only for named-key chart modes", () => {
    const named = buildSongHtml("Song", 120, "", makeStructure(), "chords");
    expect(named).toContain('id="key-select"');
    expect(named.match(/<option /g)).toHaveLength(12);
    expect(named).toContain('value="C" selected>C</option>');
    expect(named).toContain(">D♭</option>");

    const number = makeStructure({ key: "Number" });
    expect(buildSongHtml("Song", 120, "", number, "chords")).not.toContain('id="key-select"');
    expect(buildSongHtml("Song", 120, "", number, "chords")).not.toContain('id="key-chord-button"');
    expect(buildSongHtml("Song", 120, "", makeStructure(), "cl", "dash")).toContain('id="key-select"');
    expect(buildSongHtml("Song", 120, "", makeStructure(), "clean", "dash")).toContain('id="key-select"');
    expect(buildSongHtml("Song", 120, "", makeStructure(), "lyrics", "dash")).not.toContain(
      'id="key-select"',
    );
    expect(buildSongHtml("Song", 120, "", makeStructure(), "lyrics", "dash")).not.toContain(
      'id="key-chord-button"',
    );
    expect(buildSongHtml("Song", 120, "", makeStructure(), "chords")).toContain(
      'aria-label="Play root chord in C"',
    );
  });

  it("plays the selected key's major tonic triad from the root chord button", () => {
    const html = buildSongHtml("Song", 120, "", makeStructure(), "chords");
    expect(html).toContain('id="key-chord-button"');
    expect(html).toContain('title="Play root chord in C"');
    expect(html).toContain("PREVIEW_ROOT_MIDI = 60");
    expect(html).toContain("TRIAD_INTERVALS = [0, 4, 7]");

    const runtime = runKeyChordRuntime(html);
    runtime.click();
    expect(runtime.frequencies).toHaveLength(9);
    // Each note has a triangle fundamental + two sine partials; fundamentals
    // sit at indices 0, 3 and 6.
    expect(runtime.frequencies[0]).toBeCloseTo(261.6256, 3);
    expect(runtime.frequencies[3]).toBeCloseTo(329.6276, 3);
    expect(runtime.frequencies[6]).toBeCloseTo(391.9954, 3);
    expect(runtime.frequencies[1]).toBeCloseTo(runtime.frequencies[0] * 2, 5);

    runtime.changeTo("D", 1);
    expect(runtime.button.title).toBe("Play root chord in D");
    expect(runtime.button.attrs["aria-label"]).toBe("Play root chord in D");
    runtime.frequencies.length = 0;
    runtime.click();
    expect(runtime.frequencies[0]).toBeCloseTo(293.6648, 3);
    expect(runtime.frequencies[3]).toBeCloseTo(369.9944, 3);
    expect(runtime.frequencies[6]).toBeCloseTo(440, 3);
  });

  it("includes the preview-style scroll controls, print button and print CSS", () => {
    const html = buildSongHtml("Song", 120, "", makeStructure(), "chords");
    expect(html).toContain('id="scroll-controls"');
    expect(html).toContain('id="scroll-up"');
    expect(html).toContain('id="scroll-down"');
    expect(html).toContain('id="print-button"');
    expect(html).toContain("Print / Save PDF");
    expect(html).toContain("@media print");
    expect(html).toContain("prefers-reduced-motion");
    expect(html).toContain("HOLD_SPEED_PX_PER_S = 24");
  });

  it("embeds a Web Audio metronome at the song tempo and time signature", () => {
    const html = buildSongHtml("Song", 120, "", makeStructure(), "chords");
    expect(html).toContain('id="metronome-button"');
    expect(html).toContain('title="Play a metronome click at 120 BPM"');
    expect(html).toContain('class="icon-play"');
    expect(html).toContain('class="icon-stop"');
    expect(html).toMatch(/Tempo: 120 BPM<button id="metronome-button"[^>]*class="meta-play no-print"/);
    expect(html).not.toContain(">Play metronome</button>");
    expect(html).toContain("var BPM = 120;");
    expect(html).toContain("var BEATS_PER_BAR = 4;");
    expect(html.match(/class="beat-dot(?:\s|")/g)).toHaveLength(4);
    expect(html).toContain("AudioContext");
    expect(html).toContain("SCHEDULE_AHEAD_S = 0.12");
    expect(html).toContain("DOWNBEAT_FREQ_HZ = 1000");
    expect(html).toContain("BEAT_FREQ_HZ = 700");

    const threeFour = makeStructure({ defaultTimeSig: [3, 4] });
    const clamped = buildSongHtml("Song", 999, "", threeFour, "chords");
    expect(clamped.match(/class="beat-dot(?:\s|")/g)).toHaveLength(3);
    expect(clamped).toContain("var BPM = 400;");
    expect(clamped).toContain("var BEATS_PER_BAR = 3;");
    expect(clamped).toContain('title="Play a metronome click at 400 BPM"');
    expect(clamped).toContain("sounds a click at 400 BPM");
    expect(
      buildSongHtml("Song", 1, "", makeStructure(), "chords"),
    ).toContain("var BPM = 20;");
    expect(() => runRuntime(html)).not.toThrow();
  });

  it("includes an always-available opening/printing hint and a no-JavaScript fallback notice", () => {
    const html = buildSongHtml("Song", 120, "", makeStructure(), "chords");
    expect(html).toContain('<details class="help no-print">');
    expect(html).toContain("Chrome, Safari, Edge, or Firefox");
    expect(html).toContain("Open with");
    expect(html).toContain("Ctrl+P");
    expect(html).toContain("<noscript>");
    expect(html).toContain("Interactive features");
    expect(html).toContain("This chart is still readable as-is");
  });

  it("scales the body from the preview font size preference", () => {
    expect(buildSongHtml("S", 120, "", makeStructure(), "chords", "dash", "base")).toContain(
      "--fs-main: 16px",
    );
    expect(buildSongHtml("S", 120, "", makeStructure(), "chords", "dash", "lg")).toContain(
      "--fs-main: 18px",
    );
    expect(buildSongHtml("S", 120, "", makeStructure(), "chords", "dash", "2xl")).toContain(
      "--fs-main: 24px",
    );
  });

  it("changes every chord token's label to match renderChord across all keys", () => {
    const chords: Chord[] = [
      { note: "1", quality: "maj" },
      { note: "-" },
      { note: "3", accidental: "b", quality: "maj7" },
      { note: "4", quality: "min7" },
      { note: "6", accidental: "b", quality: "sus4" },
      { note: "7", accidental: "#", quality: "add9#11" },
      { note: "5", quality: "dom7", baseDegree: "1" },
      { note: "2", quality: "min", baseDegree: "4", baseAccidental: "b" },
    ];
    const structure: MusicStructure = {
      version: 0.2,
      data: {
        key: "Bb",
        defaultTimeSig: [4, 4],
        arrangement: [1],
        sections: [
          {
            id: 1,
            name: "Verse",
            bars: [
              {
                id: 1,
                timeSignature: [4, 4],
                notes: chords.map((chord) => ({ chord })),
              },
            ],
            lyrics: [],
          },
        ],
      },
    };
    const html = buildSongHtml("Song", 120, "", structure, "chords");
    const runtime = runRuntime(html);
    const sounding = chords.filter((c) => c.note !== "-");
    expect(runtime.chordEls).toHaveLength(sounding.length);
    expect(runtime.label.textContent).toBe(formatKeyLabel("Bb"));

    for (const key of KEYS) {
      runtime.changeTo(key);
      // Header key stays the song's original key; only the chart transposes.
      expect(runtime.label.textContent).toBe(formatKeyLabel("Bb"));
      expect(runtime.chordEls.map((el) => el.textContent)).toEqual(
        sounding.map((chord) => renderChord(chord, key)),
      );
    }
  });

  it("keeps the runtime's Clean L chord metadata working across a key change", () => {
    const html = buildSongHtml("Song", 120, "", makeStructure(), "clean");
    const runtime = runRuntime(html);
    runtime.changeTo("D");
    // In the new key, degree 1 renders D and degree 4 renders G.
    expect(runtime.chordEls.map((el) => el.textContent)).toEqual(["D", "G"]);
  });

  it("supports key changes in C & L mode", () => {
    const html = buildSongHtml("Song", 120, "", makeStructure(), "cl");
    const runtime = runRuntime(html);
    runtime.changeTo("G");
    expect(runtime.chordEls.map((el) => el.textContent)).toEqual(["G", "C"]);
  });
});
