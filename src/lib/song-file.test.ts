import { describe, expect, it } from "vitest";
import { decodeSongFile, encodeSongFile, nextIdFor, parseSongFile, serializeSongFile } from "@/lib/song-file";
import { emptyStructure, type MusicStructure, type Section } from "@/lib/music";
import {
  DEFAULT_TEMPO,
  MAX_SONG_FILE_BYTES,
  MAX_STYLE_LENGTH,
  MAX_TITLE_LENGTH,
  TEMPO_MAX,
  TEMPO_MIN,
} from "@/lib/constants";

function sampleStructure(): MusicStructure {
  const section: Section = {
    id: 1,
    name: "Verse",
    lyrics: [],
    bars: [
      {
        id: 1,
        timeSignature: [4, 4],
        notes: [
          { chord: { note: "1" } },
          { chord: { note: "6", quality: "min" } },
          { chord: { note: "-" } },
          { chord: { note: "5", quality: "dom7" } },
        ],
      },
    ],
  };
  return {
    version: 0.2,
    data: { key: "C", defaultTimeSig: [4, 4], arrangement: [1], sections: [section] },
  };
}

function wrapped(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: "number-notation-song",
    version: 1,
    title: "Test Song",
    tempo: 120,
    style: "Pop",
    structure: sampleStructure(),
    ...overrides,
  });
}

describe("parseSongFile", () => {
  it("round-trips serializeSongFile output", () => {
    const structure = sampleStructure();
    const parsed = parseSongFile(serializeSongFile("My Song", 90, "Rock", structure));
    expect(parsed.title).toBe("My Song");
    expect(parsed.tempo).toBe(90);
    expect(parsed.style).toBe("Rock");
    expect(parsed.structure).toEqual(structure);
  });

  it("accepts a bare MusicStructure with defaults", () => {
    const parsed = parseSongFile(JSON.stringify(sampleStructure()));
    expect(parsed.title).toBe("");
    expect(parsed.tempo).toBe(DEFAULT_TEMPO);
    expect(parsed.style).toBe("");
    expect(parsed.structure.data.sections).toHaveLength(1);
  });

  it("throws clear errors for malformed input", () => {
    expect(() => parseSongFile("not json")).toThrow("File is not valid JSON.");
    expect(() => parseSongFile('{"foo": 1}')).toThrow("Unrecognized song file format.");
    expect(() => parseSongFile(wrapped({ structure: { data: {} } }))).toThrow(
      "Song file is missing a valid structure."
    );
  });

  it("rejects oversized files", () => {
    const huge = " ".repeat(MAX_SONG_FILE_BYTES + 1);
    expect(() => parseSongFile(huge)).toThrow("Song file is too large.");
  });

  it("normalizes bad tempo values", () => {
    expect(parseSongFile(wrapped({ tempo: "abc" })).tempo).toBe(DEFAULT_TEMPO);
    expect(parseSongFile(wrapped({ tempo: Infinity })).tempo).toBe(DEFAULT_TEMPO);
    expect(parseSongFile(wrapped({ tempo: 5 })).tempo).toBe(TEMPO_MIN);
    expect(parseSongFile(wrapped({ tempo: 9999 })).tempo).toBe(TEMPO_MAX);
  });

  it("truncates overlong titles", () => {
    const parsed = parseSongFile(wrapped({ title: "x".repeat(MAX_TITLE_LENGTH + 50) }));
    expect(parsed.title).toHaveLength(MAX_TITLE_LENGTH);
  });

  it("truncates overlong styles", () => {
    const parsed = parseSongFile(wrapped({ style: "x".repeat(MAX_STYLE_LENGTH + 50) }));
    expect(parsed.style).toHaveLength(MAX_STYLE_LENGTH);
  });

  it("falls back to C for unknown keys and keeps valid ones", () => {
    const bad = sampleStructure();
    bad.data.key = "H#";
    expect(parseSongFile(wrapped({ structure: bad })).structure.data.key).toBe("C");

    const number = sampleStructure();
    number.data.key = "Number";
    expect(parseSongFile(wrapped({ structure: number })).structure.data.key).toBe("Number");
  });

  it("drops arrangement ids without a matching section", () => {
    const s = sampleStructure();
    s.data.arrangement = [1, 99, 1];
    const parsed = parseSongFile(wrapped({ structure: s }));
    expect(parsed.structure.data.arrangement).toEqual([1, 1]);
  });

  it("rejects sections with a broken shape", () => {
    const s = sampleStructure() as unknown as { data: { sections: unknown[] } };
    s.data.sections = [{ id: "one", name: 5, bars: "nope" }];
    expect(() => parseSongFile(wrapped({ structure: s }))).toThrow(
      "Song file is missing a valid structure."
    );
  });

  it("sanitizes unknown chord fields instead of rendering garbage", () => {
    const s = sampleStructure();
    s.data.sections[0].bars[0].notes[0] = {
      chord: { note: "9", quality: 123, accidental: "x" },
    } as never;
    const parsed = parseSongFile(wrapped({ structure: s }));
    const chord = parsed.structure.data.sections[0].bars[0].notes[0].chord;
    expect(chord).toEqual({ note: "-" });
  });

  it("keeps a custom (non-preset) quality string, truncated to the length limit", () => {
    const s = sampleStructure();
    s.data.sections[0].bars[0].notes[0] = {
      chord: { note: "1", quality: "  sus2#11  " },
    } as never;
    const parsed = parseSongFile(wrapped({ structure: s }));
    expect(parsed.structure.data.sections[0].bars[0].notes[0].chord.quality).toBe("sus2#11");

    const s2 = sampleStructure();
    s2.data.sections[0].bars[0].notes[0] = {
      chord: { note: "1", quality: "x".repeat(50) },
    } as never;
    const parsed2 = parseSongFile(wrapped({ structure: s2 }));
    expect(parsed2.structure.data.sections[0].bars[0].notes[0].chord.quality).toHaveLength(16);
  });

  it("round-trips baseDegree and baseAccidental", () => {
    const s = sampleStructure();
    s.data.sections[0].bars[0].notes[0] = {
      chord: { note: "1", baseDegree: "3", baseAccidental: "b" },
    };
    const parsed = parseSongFile(wrapped({ structure: s }));
    const chord = parsed.structure.data.sections[0].bars[0].notes[0].chord;
    expect(chord).toEqual({ note: "1", baseDegree: "3", baseAccidental: "b" });
  });

  it("drops invalid baseDegree/baseAccidental values", () => {
    const s = sampleStructure();
    s.data.sections[0].bars[0].notes[0] = {
      chord: { note: "1", baseDegree: "9", baseAccidental: "x" },
    } as never;
    const parsed = parseSongFile(wrapped({ structure: s }));
    const chord = parsed.structure.data.sections[0].bars[0].notes[0].chord;
    expect(chord).toEqual({ note: "1" });
  });

  it("loads older files without baseDegree/baseAccidental unchanged", () => {
    const s = sampleStructure();
    s.data.sections[0].bars[0].notes[0] = { chord: { note: "1" } };
    const parsed = parseSongFile(wrapped({ structure: s }));
    const chord = parsed.structure.data.sections[0].bars[0].notes[0].chord;
    expect(chord).toEqual({ note: "1" });
  });

  it("normalizes invalid default time signatures", () => {
    const s = sampleStructure();
    s.data.defaultTimeSig = [0, -1] as never;
    const parsed = parseSongFile(wrapped({ structure: s }));
    expect(parsed.structure.data.defaultTimeSig).toEqual([4, 4]);
  });

  it("backfills bar ids and defaults lyrics for pre-lyrics files", () => {
    const legacy = {
      version: 0.1,
      data: {
        key: "C",
        defaultTimeSig: [4, 4],
        arrangement: [1],
        sections: [
          {
            id: 1,
            name: "Verse",
            bars: [
              { timeSignature: [4, 4], notes: [{ chord: { note: "1" } }] },
              { timeSignature: [4, 4], notes: [{ chord: { note: "5" } }] },
            ],
          },
        ],
      },
    };
    const parsed = parseSongFile(JSON.stringify(legacy));
    const section = parsed.structure.data.sections[0];
    expect(section.bars.map((b) => b.id)).toEqual([1, 2]);
    expect(section.lyrics).toEqual([]);
  });

  it("keeps a lyric link only to bar ids that exist, dropping the rest", () => {
    const s = sampleStructure();
    s.data.sections[0].bars.push({
      id: 2,
      timeSignature: [4, 4],
      notes: [{ chord: { note: "4" } }],
    });
    (s.data.sections[0] as unknown as { lyrics: unknown[] }).lyrics = [
      { id: 1, text: "Give thanks", link: [1, 2, 99], chordWordIndices: { 0: 0, 1: 2 } },
    ];
    const parsed = parseSongFile(wrapped({ structure: s }));
    expect(parsed.structure.data.sections[0].lyrics).toEqual([
      { id: 1, text: "Give thanks", link: [1, 2], chordWordIndices: { 0: 0, 1: 2 } },
    ]);
  });

  it("drops malformed chordWordIndices entries but keeps valid ones", () => {
    const s = sampleStructure();
    (s.data.sections[0] as unknown as { lyrics: unknown[] }).lyrics = [
      {
        id: 1,
        text: "Give thanks",
        link: [1],
        chordWordIndices: { 0: 2, "-1": 5, abc: 3, 2: -1, 3: "nope", 4: -2 },
      },
    ];
    const parsed = parseSongFile(wrapped({ structure: s }));
    expect(parsed.structure.data.sections[0].lyrics).toEqual([
      // chord 2's word index of -1 is the UNLINKED_WORD_INDEX sentinel (an
      // explicitly hidden chord), so it survives sanitization too.
      { id: 1, text: "Give thanks", link: [1], chordWordIndices: { 0: 2, 2: -1 } },
    ]);
  });

  it("unlinks a lyric line whose bars no longer exist", () => {
    const s = sampleStructure();
    (s.data.sections[0] as unknown as { lyrics: unknown[] }).lyrics = [
      { id: 1, text: "Give thanks", link: [99] },
    ];
    const parsed = parseSongFile(wrapped({ structure: s }));
    expect(parsed.structure.data.sections[0].lyrics).toEqual([{ id: 1, text: "Give thanks" }]);
  });
});

describe(".sn container (encodeSongFile / decodeSongFile)", () => {
  it("round-trips through encode/decode", async () => {
    const structure = sampleStructure();
    const bytes = await encodeSongFile("My Song", 90, "Rock", structure);
    const parsed = await decodeSongFile(bytes);
    expect(parsed.title).toBe("My Song");
    expect(parsed.tempo).toBe(90);
    expect(parsed.style).toBe("Rock");
    expect(parsed.structure).toEqual(structure);
  });

  it("starts with the custom magic and hides the plaintext", async () => {
    const bytes = await encodeSongFile("My Song", 90, "Rock", sampleStructure());
    expect(Array.from(bytes.subarray(0, 4))).toEqual([0x53, 0x4e, 0x31, 0x00]);
    // Not gzip/zip's own magic — a generic archive tool won't recognize it.
    expect(Array.from(bytes.subarray(0, 2))).not.toEqual([0x1f, 0x8b]);
    expect(new TextDecoder().decode(bytes.subarray(0, 2))).not.toBe("PK");
    // The compressed bytes must not contain the plaintext title.
    const asLatin1 = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
    expect(asLatin1).not.toContain("My Song");
  });

  it("reads the earlier plain-gzip .sn format", async () => {
    const json = wrapped({ title: "Old Song" });
    const gzBytes = new Uint8Array(
      await new Response(
        new Blob([new TextEncoder().encode(json)]).stream().pipeThrough(new CompressionStream("gzip"))
      ).arrayBuffer()
    );
    const parsed = await decodeSongFile(gzBytes);
    expect(parsed.title).toBe("Old Song");
  });

  it("reads legacy plain-text .json", async () => {
    const json = wrapped({ title: "Legacy" });
    const parsed = await decodeSongFile(new TextEncoder().encode(json));
    expect(parsed.title).toBe("Legacy");
  });

  it("rejects oversized input before decompressing", async () => {
    const tooBig = new Uint8Array(MAX_SONG_FILE_BYTES + 1);
    await expect(decodeSongFile(tooBig)).rejects.toThrow("Song file is too large.");
  });
});

describe("nextIdFor", () => {
  it("returns 1 for an empty structure", () => {
    expect(nextIdFor(emptyStructure())).toBe(1);
  });

  it("returns max id + 1", () => {
    const s = sampleStructure();
    s.data.sections.push({ ...s.data.sections[0], id: 7 });
    expect(nextIdFor(s)).toBe(8);
  });
});
