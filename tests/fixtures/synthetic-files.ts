import { Buffer } from "node:buffer";

export const syntheticPayloadMarker = "SYNTHETIC-PORTAL-CANARY-4219";

export function syntheticJson(name: string, label: string = syntheticPayloadMarker) {
  return { name, mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ synthetic: true, label })) };
}

export const syntheticInvalidFiles = {
  malformed: { name: "synthetic-malformed.json", mimeType: "application/json", buffer: Buffer.from('{"synthetic":true,') },
  empty: { name: "synthetic-empty.json", mimeType: "application/json", buffer: Buffer.alloc(0) },
  primitive: { name: "synthetic-unsupported-root.json", mimeType: "application/json", buffer: Buffer.from('"synthetic primitive"') },
  wrongExtension: { ...syntheticJson("synthetic-wrong-extension.txt"), mimeType: "text/plain" },
} as const;

export function syntheticOversizedJson(byteLimit: number) {
  const frame = '{"synthetic":true,"padding":"';
  const suffix = '"}';
  return {
    name: "synthetic-oversized.json",
    mimeType: "application/json",
    buffer: Buffer.concat([Buffer.from(frame), Buffer.alloc(byteLimit + 1 - frame.length - suffix.length, "x"), Buffer.from(suffix)]),
  };
}
