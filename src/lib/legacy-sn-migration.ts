import { parseSongFile } from "@/lib/song-file";
import { MAX_SONG_FILE_BYTES } from "@/lib/constants";

/**
 * Dev-only tool for migrating `.sn` files saved by the pre-migration format
 * (custom magic header + raw DEFLATE + XOR against a build-time key baked
 * into the Rust binary — see `docs/song-file-format.md`) into the current
 * key-less format (`song-file.ts`'s `encodeSongFile`). Not part of the
 * regular save/open path: `decodeSongFile` deliberately does not read this
 * old format any more (see root `CLAUDE.md`), so this is the one-time
 * recovery path for files saved before that change, exposed via the
 * "Migrate Legacy Songs" dev-mode action in `use-song-file-io.ts`.
 */

const MAGIC = new Uint8Array([0x53, 0x4e, 0x31, 0x00]);

/** Every key a real build could plausibly have had baked in: the custom key
 *  from a developer's `src-tauri/.env` (surfaced here via the repo-root
 *  `.env`'s `VITE_LEGACY_SN_XOR_KEY` — see that file), and the hardcoded
 *  fallback the old Rust code used when `.env` was missing. Neither was ever
 *  a real secret (both shipped inside every compiled binary), so trying them
 *  all rather than asking the user which one applies is safe and simpler. */
const LEGACY_XOR_KEYS: string[] = [
  import.meta.env.VITE_LEGACY_SN_XOR_KEY,
  "number-notation-default-obfuscation-key",
].filter((k): k is string => !!k);

function xorWithKey(bytes: Uint8Array, key: string): Uint8Array {
  const keyBytes = new TextEncoder().encode(key);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ keyBytes[i % keyBytes.length];
  return out;
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Tries to decode `bytes` as an old XOR'd `.sn` file, trying each key in
 * `LEGACY_XOR_KEYS` in turn. Returns `null` (never throws) when the bytes
 * don't carry the `SN1\0` magic at all, or when no candidate key produces a
 * valid `SongFile` — including when `bytes` is actually already in the
 * current key-less format, since XORing already-plain DEFLATE data with any
 * of these keys reliably corrupts it past decompressing.
 */
export async function decodeLegacyXorSongFile(
  bytes: Uint8Array
): Promise<ReturnType<typeof parseSongFile> | null> {
  if (bytes.length > MAX_SONG_FILE_BYTES || !MAGIC.every((b, i) => bytes[i] === b)) {
    return null;
  }
  const scrambled = bytes.subarray(MAGIC.length);
  for (const key of LEGACY_XOR_KEYS) {
    try {
      const inflated = await inflateRaw(xorWithKey(scrambled, key));
      const text = new TextDecoder("utf-8", { fatal: true }).decode(inflated);
      // A wrong key almost always fails to inflate at all (DEFLATE is very
      // sensitive to corrupted input); parseSongFile's own shape validation
      // catches the remaining sliver of cases where it doesn't.
      return parseSongFile(text);
    } catch {
      // Wrong key (or not this format at all) — try the next one.
    }
  }
  return null;
}
