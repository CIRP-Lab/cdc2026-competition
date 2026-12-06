const timestamp = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "medium" });

/** Human-readable file size. Binary units, one decimal place. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes.toLocaleString("en-US")} bytes`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 ** 2).toFixed(2)} MiB`;
}

/** Local time for a demo ISO timestamp. */
export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : timestamp.format(date);
}

export function formatMetric(value: number | null | undefined, precision?: number): string {
  if (value == null || !Number.isFinite(value)) return "Unavailable";
  return precision !== undefined && Number.isInteger(precision) && precision >= 0 && precision <= 20
    ? value.toFixed(precision)
    : String(value);
}
