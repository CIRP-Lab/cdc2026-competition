import { AssetImage } from "@/components/ui/asset-image";
import { PlaceholderBadge } from "@/components/ui/placeholder-badge";
import type { ImageAsset, PlaceholderId } from "@/types/placeholders";

interface MediaFrameProps {
  asset: ImageAsset | null;
  placeholderId: PlaceholderId;
  sizes: string;
  /** Tailwind aspect utility. A fixed ratio keeps layout stable when the file is replaced. */
  aspect?: string;
  preload?: boolean;
  className?: string;
}

/** Cropped, rounded image slot with the placeholder ID badge (review builds only). */
export function MediaFrame({ asset, placeholderId, sizes, aspect = "aspect-[3/2]", preload, className = "" }: MediaFrameProps) {
  return (
    <div className={`relative isolate overflow-hidden rounded-card bg-ocean ring-1 ring-cloud/10 ${aspect} ${className}`}>
      <AssetImage asset={asset} sizes={sizes} preload={preload} fit="cover" />
      <PlaceholderBadge id={placeholderId} className="absolute top-2 left-2 z-10" />
    </div>
  );
}

/** One-line credit. Illustrative photographs always say so. */
export function ImageCredit({ asset, className = "" }: { asset: ImageAsset | null; className?: string }) {
  if (!asset) return null;
  return (
    <p className={`text-xs leading-5 text-(--muted) ${className}`}>
      {asset.role === "illustrative" && "Illustrative photograph · "}
      {asset.credit}
    </p>
  );
}
