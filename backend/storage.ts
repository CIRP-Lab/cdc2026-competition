import type { R2Bucket } from "@cloudflare/workers-types";
import type { PhotoType, TeamPhoto } from "../src/services/profile/contracts";

export interface ObjectStorage {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<ReadableStream | null>;
  delete(key: string): Promise<void>;
}

export function r2Storage(bucket: R2Bucket): ObjectStorage {
  return {
    async put(key, bytes, contentType) { await bucket.put(key, bytes, { httpMetadata: { contentType } }); },
    async get(key) {
      const object = await bucket.get(key);
      return object ? object.body as ReadableStream : null;
    },
    delete: (key) => bucket.delete(key),
  };
}

export interface PhotoRow {
  object_key: string;
  media_type: PhotoType;
  byte_length: number;
  width: number;
  height: number;
  created_at: string;
}

export function photoMetadata(row: PhotoRow): TeamPhoto {
  return { mediaType: row.media_type, byteLength: row.byte_length, width: row.width, height: row.height, updatedAt: row.created_at };
}
