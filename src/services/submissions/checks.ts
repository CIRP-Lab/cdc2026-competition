export const checksPath = "/api/admin/format-checks";
export const sampleLimit = 8 * 1024 * 1024;
export const feedback = {
  passed: "Passed",
  incomplete: "Valid prediction format with omitted windows. Compare coverage against the configured validation split.",
  review: "Readable archive. Review invalid boxes or repeated track IDs for the same image before evaluation.",
  reference: "Local reference manifest or split is unavailable. Check the runner settings.",
  reference_window: "Unknown window for this reference. Check the split, chunk ID and observed frame sequence.",
  image: "A tracking record references an image outside its named chunk.",
  unavailable: "Verification unavailable. Check the runner, local reference package and settings, then retry.",
  zip: "Use an intact ZIP with only JSON files, safe unique paths and no links. Check the expansion limits.",
  layout: "Detection needs chunk/image_stem.json. Tracking needs chunk.json. One enclosing folder is allowed.",
  inventory: "Detection needs 340 JSON files across six chunks with counts 75, 72, 43, 46, 31 and 73. Tracking needs six JSON files.",
  filenames: "Match JSON filenames and chunk IDs to the authorized reference manifest. Check for missing or unexpected names.",
  json: "Use valid UTF-8 JSON without duplicate keys or nonfinite numbers.",
  list: "Each ZIP member must contain a JSON array of records.",
  box: "Use a box with finite x, y, width and height. Origins must be nonnegative and dimensions positive.",
  tracking: "Each record needs an image name, integer track_id and bbox object.",
  prediction: "Check the prediction envelope, required fields, chunk ID and list structure.",
  window: "Check observed and future frame sequences, stride and duplicate prediction windows.",
  track: "Check track IDs, frame10_bbox, trajectory length and predicted center pairs.",
};
export type CheckCode = keyof typeof feedback;
export interface Sample {
  id: string; teamId?: string | null; task: string; filename: string; created: number; sha256: string;
  status: "pending" | "processing" | "passed" | "failed" | "unavailable";
  result: CheckCode | null;
}
