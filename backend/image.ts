import { allowsFixtureStorage } from "./portal-environment";
import { PhotonImage } from "@cf-wasm/photon/workerd";
import { defaultPhotoBytes, type PhotoType } from "../src/services/profile/contracts";
import type { WorkerEnv } from "./auth";
import { ApiError, readBytes } from "./http";

export const photoMaxDimension = 2400;
export const photoMaxPixels = 3_000_000;
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
const pngPixelChunks = new Set(["IHDR", "PLTE", "tRNS", "IDAT", "IEND"]);

export function photoUploadLimit(env: WorkerEnv): number | null {
  if (!allowsFixtureStorage(env)) return null;
  const bytes = Number(env.PHOTO_MAX_BYTES ?? defaultPhotoBytes);
  if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > defaultPhotoBytes) throw new ApiError("SERVICE_UNAVAILABLE");
  return bytes;
}

function invalid(): never { throw new ApiError("INVALID_PHOTO"); }

function dimensions(width: number, height: number) {
  if (width < 1 || height < 1 || width > photoMaxDimension || height > photoMaxDimension || width * height > photoMaxPixels) invalid();
  return { width, height };
}

function pngPixels(bytes: Uint8Array) {
  if (!pngSignature.every((value, i) => bytes[i] === value) || bytes.length < 45) invalid();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13 || asciiChunk(bytes, 12) !== "IHDR") invalid();
  const size = dimensions(view.getUint32(16), view.getUint32(20));
  const cleaned = new Uint8Array(bytes.length);
  cleaned.set(pngSignature);
  let offset = 8;
  let written = 8;
  let idat = false;
  let chunks = 0;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const end = offset + length + 12;
    const kind = asciiChunk(bytes, offset + 4);
    if (end > bytes.length || !/^[A-Za-z]{4}$/.test(kind) || ++chunks > 4096) invalid();
    if (kind === "IHDR" && offset !== 8 || ["acTL", "fcTL", "fdAT"].includes(kind)) invalid();
    if (pngPixelChunks.has(kind)) {
      cleaned.set(bytes.subarray(offset, end), written);
      written += end - offset;
    } else if ((bytes[offset + 4] & 32) === 0) {
      invalid(); // Unknown critical chunk.
    }
    if (kind === "IDAT") idat = true;
    if (kind === "IEND") {
      if (!idat || length !== 0 || end !== bytes.length) invalid();
      return { ...size, input: cleaned.subarray(0, written) };
    }
    offset = end;
  }
  return invalid();
}

function asciiChunk(bytes: Uint8Array, start: number) {
  return String.fromCharCode(bytes[start], bytes[start + 1], bytes[start + 2], bytes[start + 3]);
}

function jpegPixels(bytes: Uint8Array) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) invalid();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (offset + 2 > bytes.length || marker === 0xda || marker === 0xd9) invalid();
    const length = view.getUint16(offset);
    if (length < 2 || offset + length > bytes.length) invalid();
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (length < 8 || bytes[offset + 2] !== 8) invalid();
      return { ...dimensions(view.getUint16(offset + 5), view.getUint16(offset + 3)), input: bytes };
    }
    offset += length;
  }
  return invalid();
}

export interface NormalizedPhoto {
  bytes: Uint8Array;
  mediaType: PhotoType;
  width: number;
  height: number;
}

export async function normalizePhoto(request: Request, limit: number): Promise<NormalizedPhoto> {
  const mediaType = request.headers.get("content-type")?.trim().toLowerCase();
  if (mediaType !== "image/png" && mediaType !== "image/jpeg") invalid();
  const extension = request.headers.get("x-photo-extension")?.toLowerCase();
  if (extension && (mediaType === "image/png" ? extension !== "png" : !["jpg", "jpeg"].includes(extension))) invalid();
  const bytes = await readBytes(request, limit, "PHOTO_TOO_LARGE");
  const { input, width, height } = mediaType === "image/png" ? pngPixels(bytes) : jpegPixels(bytes);
  let image: PhotonImage | undefined;
  try {
    image = PhotonImage.new_from_byteslice(input);
    if (image.get_width() !== width || image.get_height() !== height) invalid();
    // Only re-encoded pixels leave this process. Source EXIF, comments, and ancillary text are discarded.
    const normalized = mediaType === "image/png" ? image.get_bytes() : image.get_bytes_jpeg(88);
    if (!normalized.length) invalid();
    if (normalized.byteLength > limit) throw new ApiError("PHOTO_TOO_LARGE");
    return { bytes: normalized, mediaType, width, height };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    return invalid();
  } finally {
    image?.free();
  }
}
