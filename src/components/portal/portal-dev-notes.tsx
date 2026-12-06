import { PlaceholderBadge, showPlaceholderBadges } from "@/components/ui/placeholder-badge";
import { placeholders } from "@/content/placeholders";
import type { PlaceholderId } from "@/types/placeholders";

/**
 * Developer-facing map from mock behavior to the registry IDs that replace it.
 * Renders only when placeholder badges are enabled (development or review builds).
 * Rendered by server pages so server and client markup always agree.
 */
export function PortalDevNotes({ ids }: { ids: readonly (keyof typeof placeholders)[] }) {
  if (!showPlaceholderBadges) return null;
  return (
    <aside aria-label="Developer notes" className="mt-10 rounded-card border border-dashed border-sand/40 p-4 text-sm text-(--muted)">
      <p className="font-semibold text-sand">Developer notes: mock behavior replaced by these placeholders</p>
      <ul className="mt-3 space-y-2">
        {ids.map((id) => (
          <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <PlaceholderBadge id={id as PlaceholderId} />
            <span>{placeholders[id].description}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
