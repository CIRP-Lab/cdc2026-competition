import type { JsonContent } from "../../types/portal";
import type { FileIssueCode } from "../../services/portal/contracts";

type FileProblem = { readonly code: FileIssueCode; readonly message: string };

export function checkJsonFile(file: File, maxFileBytes: number): FileProblem | undefined {
  if (!/\.json$/i.test(file.name)) return { code: "invalid-format", message: "Choose a file with a .json extension." };
  if (file.size === 0) return { code: "missing-file-content", message: "This file is empty. Add a JSON object or array." };
  if (file.size > maxFileBytes) return { code: "file-too-large", message: `This file exceeds the demo limit of ${maxFileBytes.toLocaleString("en-US")} bytes.` };
}

type ParsedFile =
  | { readonly ok: true; readonly content: JsonContent; readonly jsonText: string }
  | ({ readonly ok: false } & FileProblem);

// PLACEHOLDER[PH-VALIDATION-001]: Use approved validation in the future service adapter.
export async function parseJsonFile(file: File): Promise<ParsedFile> {
  let jsonText: string;
  try {
    jsonText = (await file.text()).replace(/^\uFEFF/, "");
  } catch {
    return { ok: false, code: "read-failure", message: "This file could not be read. Select it again." };
  }

  let content: unknown;
  try {
    content = JSON.parse(jsonText);
  } catch {
    return { ok: false, code: "invalid-json", message: "This file is not valid JSON. Check its syntax and select the corrected file." };
  }

  if (content === null || typeof content !== "object") {
    return { ok: false, code: "invalid-format", message: "Use a JSON object or array at the top level." };
  }

  return { ok: true, content: content as JsonContent, jsonText };
}
