import { existsSync } from "node:fs";
import path from "node:path";
import { placeholders } from "../src/content/placeholders";
import type { PlaceholderRecord } from "../src/types/placeholders";

const records: readonly PlaceholderRecord[] = Object.values(placeholders);
const unresolved = records.filter(
  (record) => record.status === "placeholder" || record.status === "awaiting-approval",
);

const resolved = records.filter(({ status }) => status === "verified" || status === "replaced");
const removed = records.filter(({ status }) => status === "removed");
console.log(`${unresolved.length} unresolved, ${resolved.length} resolved, ${removed.length} removed.`);
for (const record of [...unresolved, ...resolved, ...removed]) {
  console.log(`\n${record.id} — ${record.status}, ${record.priority}`);
  console.log(`  Used by: ${record.usedBy.join(", ")}`);
  console.log(`  Next: ${record.replaceWith}`);
  if (typeof record.currentValue === "object" && record.currentValue) {
    const { src } = record.currentValue;
    const available = existsSync(path.join(process.cwd(), "public", src));
    console.log(`  Media: ${src}${available ? " (local file present)" : " (rendering fallback)"}`);
  }
}
