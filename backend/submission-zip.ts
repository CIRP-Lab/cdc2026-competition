import type { R2Bucket, R2Object } from "@cloudflare/workers-types";
import { ApiError } from "./http";

// Inspect single-disk ZIP framing only. Never inflate entries or use archive paths.
export const localHeaderBytes = 30;
const centralHeaderBytes = 46;
const endRecordBytes = 22;
const maxCommentBytes = 65535;

export function checkZipHeader(header: Buffer) {
  if (header.length < localHeaderBytes || header.readUInt32LE(0) !== 0x04034b50 || !header.readUInt16LE(26)) {
    throw new ApiError("INVALID_SUBMISSION_ZIP");
  }
}

async function readRange(bucket: R2Bucket, object: R2Object, offset: number, length: number) {
  const result = await bucket.get(object.key, { onlyIf: { etagMatches: object.etag }, range: { offset, length } });
  if (!result || !("body" in result)) throw new ApiError("SUBMISSION_UNAVAILABLE");
  if (!result.range || !("offset" in result.range) || result.range.offset !== offset || result.range.length !== length) {
    await result.body.cancel();
    throw new ApiError("SUBMISSION_UNAVAILABLE");
  }
  return Buffer.from(await result.arrayBuffer());
}

export async function checkZipDirectory(bucket: R2Bucket, object: R2Object) {
  // Only read the bounded trailer and, for a large directory, its first header.
  const offset = Math.max(0, object.size - endRecordBytes - maxCommentBytes);
  const tail = await readRange(bucket, object, offset, object.size - offset);
  for (let pos = tail.length - endRecordBytes; pos >= 0; pos--) {
    if (tail.readUInt32LE(pos) !== 0x06054b50 || pos + endRecordBytes + tail.readUInt16LE(pos + 20) !== tail.length) continue;
    const entries = tail.readUInt16LE(pos + 10);
    const size = tail.readUInt32LE(pos + 12);
    const start = tail.readUInt32LE(pos + 16);
    if (tail.readUInt32LE(pos + 4) !== 0 || !entries || tail.readUInt16LE(pos + 8) !== entries
      || start <= localHeaderBytes || size < entries * centralHeaderBytes || start + size !== offset + pos) continue;
    const header = start >= offset ? tail.subarray(start - offset) : await readRange(bucket, object, start, centralHeaderBytes);
    if (header.readUInt32LE(0) === 0x02014b50 && header.readUInt16LE(28) > 0) return;
    break;
  }
  throw new ApiError("INVALID_SUBMISSION_ZIP");
}
