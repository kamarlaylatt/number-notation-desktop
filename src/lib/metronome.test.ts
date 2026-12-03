import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPO } from "@/lib/constants";
import {
  beatsPerBar,
  bpmFromTapTimestamps,
  clampBpm,
  normalizeBeatsCount,
  parseBpmInput,
  secondsPerBeat,
} from "@/lib/metronome";

describe("clampBpm", () => {
  it("rounds and clamps to the shared tempo range", () => {
    expect(clampBpm(120)).toBe(120);
    expect(clampBpm(119.6)).toBe(120);
    expect(clampBpm(5)).toBe(20);
    expect(clampBpm(9999)).toBe(400);
  });

  it("falls back to the default for non-finite values", () => {
    expect(clampBpm(Number.NaN)).toBe(DEFAULT_TEMPO);
    expect(clampBpm(Number.POSITIVE_INFINITY)).toBe(DEFAULT_TEMPO);
  });
});

describe("parseBpmInput", () => {
  it("accepts numbers and trims surrounding whitespace", () => {
    expect(parseBpmInput("120")).toBe(120);
    expect(parseBpmInput(" 120 ")).toBe(120);
    expect(parseBpmInput("119.6")).toBe(120);
  });

  it("clamps out-of-range values", () => {
    expect(parseBpmInput("5")).toBe(20);
    expect(parseBpmInput("9999")).toBe(400);
  });

  it("returns null for empty or non-numeric text", () => {
    expect(parseBpmInput("")).toBeNull();
    expect(parseBpmInput("   ")).toBeNull();
    expect(parseBpmInput("abc")).toBeNull();
    expect(parseBpmInput("Infinity")).toBeNull();
  });
});

describe("secondsPerBeat", () => {
  it("converts BPM to seconds per beat", () => {
    expect(secondsPerBeat(60)).toBe(1);
    expect(secondsPerBeat(120)).toBe(0.5);
    expect(secondsPerBeat(400)).toBe(0.15);
    expect(secondsPerBeat(20)).toBe(3);
  });

  it("clamps before dividing, so 0 BPM cannot produce Infinity", () => {
    expect(secondsPerBeat(0)).toBe(3);
  });
});

describe("beatsPerBar / normalizeBeatsCount", () => {
  it("uses the time-signature numerator", () => {
    expect(beatsPerBar([4, 4])).toBe(4);
    expect(beatsPerBar([3, 4])).toBe(3);
    expect(beatsPerBar([6, 8])).toBe(6);
    expect(beatsPerBar([12, 8])).toBe(12);
  });

  it("always returns at least one beat", () => {
    expect(normalizeBeatsCount(0)).toBe(1);
    expect(normalizeBeatsCount(Number.NaN)).toBe(1);
    expect(normalizeBeatsCount(4.9)).toBe(4);
    expect(beatsPerBar([0, 4])).toBe(1);
  });
});

describe("bpmFromTapTimestamps", () => {
  it("returns null until there are two usable taps", () => {
    expect(bpmFromTapTimestamps([])).toBeNull();
    expect(bpmFromTapTimestamps([0])).toBeNull();
    expect(bpmFromTapTimestamps([0, 0])).toBeNull();
  });

  it("estimates a steady tempo", () => {
    expect(bpmFromTapTimestamps([0, 500, 1000])).toBe(120);
    expect(bpmFromTapTimestamps([0, 1000])).toBe(60);
  });

  it("uses the median so one bad tap does not dominate", () => {
    // Intervals: 500, 500, 600 -> median 500 -> 120.
    expect(bpmFromTapTimestamps([0, 500, 1000, 1600])).toBe(120);
  });

  it("clamps the estimate into the supported range", () => {
    expect(bpmFromTapTimestamps([0, 100])).toBe(400);
    expect(bpmFromTapTimestamps([0, 4000])).toBe(20);
  });
});
