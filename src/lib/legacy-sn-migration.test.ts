import { describe, expect, it } from "vitest";
import { decodeLegacyXorSongFile } from "@/lib/legacy-sn-migration";
import { emptyStructure } from "@/lib/music";

const MAGIC = new Uint8Array([0x53, 0x4e, 0x31, 0x00]);
const DEFAULT_KEY = "number-notation-default-obfuscation-key";

function xor(bytes: Uint8Array, key: string): Uint8Array {
  const keyBytes = new TextEncoder().encode(key);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ keyBytes[i % keyBytes.length];
  return out;
}

async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function sampleJson(title: string): string {
  return JSON.stringify({
    format: "number-notation-song",
    version: 1,
    title,
    tempo: 100,
    style: "",
    structure: emptyStructure(),
  });
}

/** Reproduces the pre-migration Rust encoder: magic + XOR(raw deflate). */
async function legacyEncode(json: string, key: string): Promise<Uint8Array> {
  const scrambled = xor(await deflateRaw(new TextEncoder().encode(json)), key);
  const out = new Uint8Array(MAGIC.length + scrambled.length);
  out.set(MAGIC, 0);
  out.set(scrambled, MAGIC.length);
  return out;
}

describe("decodeLegacyXorSongFile", () => {
  it("decodes a file XOR'd with the historical default fallback key", async () => {
    const bytes = await legacyEncode(sampleJson("Old Song"), DEFAULT_KEY);
    const parsed = await decodeLegacyXorSongFile(bytes);
    expect(parsed?.title).toBe("Old Song");
  });

  it("returns null for bytes with no SN1 magic", async () => {
    const bytes = new TextEncoder().encode("not a song file at all");
    expect(await decodeLegacyXorSongFile(bytes)).toBeNull();
  });

  it("returns null for a current-format (no-XOR) file", async () => {
    const compressed = await deflateRaw(new TextEncoder().encode(sampleJson("New Song")));
    const out = new Uint8Array(MAGIC.length + compressed.length);
    out.set(MAGIC, 0);
    out.set(compressed, MAGIC.length);
    expect(await decodeLegacyXorSongFile(out)).toBeNull();
  });

  it("returns null when the file was XOR'd with an unrecognized key", async () => {
    const bytes = await legacyEncode(sampleJson("Old Song"), "some-key-nobody-knows-about");
    expect(await decodeLegacyXorSongFile(bytes)).toBeNull();
  });
});
