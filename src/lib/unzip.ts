// LinkedIn sends its export as a .zip. This finds one file inside and returns its bytes, so nobody has to unpack it first.

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

export const isZip = (b: Uint8Array) => b.length > 22 && u32(b, 0) === 0x04034b50;

/** The first file in the archive whose name passes `want`, unpacked; null if there is none. */
export async function unzipOne(b: Uint8Array, want: (name: string) => boolean): Promise<Uint8Array | null> {
  let end = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (u32(b, i) === 0x06054b50) { end = i; break; }
  if (end < 0) return null;
  let at = u32(b, end + 16); const count = u16(b, end + 10);
  for (let f = 0; f < count && u32(b, at) === 0x02014b50; f++) {
    const method = u16(b, at + 10), size = u32(b, at + 20), nameLen = u16(b, at + 28), extra = u16(b, at + 30), note = u16(b, at + 32), local = u32(b, at + 42);
    const name = new TextDecoder().decode(b.subarray(at + 46, at + 46 + nameLen));
    if (want(name)) {
      const start = local + 30 + u16(b, local + 26) + u16(b, local + 28); const data = b.subarray(start, start + size);
      if (method === 0) return data;
      if (method !== 8) return null;
      const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    at += 46 + nameLen + extra + note;
  }
  return null;
}
