import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";

function inflateOrOriginal(bytes: Buffer, inflate: (value: Buffer) => Buffer): Buffer {
  try {
    return Buffer.from(inflate(bytes));
  } catch {
    return bytes;
  }
}

function isGzip(bytes: Buffer): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

/** Undo a compressed upstream body. Plain JSON is returned unchanged. */
export function decodeProxyBody(bytes: Buffer, contentEncoding: string | null): Buffer {
  const encoding = contentEncoding?.toLowerCase() ?? "";
  if (encoding.includes("br")) return inflateOrOriginal(bytes, brotliDecompressSync);
  if (encoding.includes("gzip") || isGzip(bytes)) return inflateOrOriginal(bytes, gunzipSync);
  if (encoding.includes("deflate")) return inflateOrOriginal(bytes, inflateSync);
  return bytes;
}
