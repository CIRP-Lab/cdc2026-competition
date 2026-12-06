import type { PlaceholderId } from "@/types/placeholders";

/**
 * Development and review aid. Shows the stable registry ID of temporary content.
 * Hidden in production builds unless SHOW_PLACEHOLDER_BADGES=true is set at build or
 * runtime, which lets organizers review a staging build with every placeholder labeled.
 */
export const showPlaceholderBadges =
  process.env.NODE_ENV !== "production" || process.env.SHOW_PLACEHOLDER_BADGES === "true";

export function PlaceholderBadge({ id, className = "" }: { id: PlaceholderId; className?: string }) {
  if (!showPlaceholderBadges) return null;
  return (
    <span
      data-placeholder-id={id}
      className={`pointer-events-none rounded bg-abyss/80 px-1.5 py-0.5 font-mono text-[10px] leading-4 tracking-wide text-sand ring-1 ring-sand/40 ${className}`}
    >
      {id}
    </span>
  );
}
