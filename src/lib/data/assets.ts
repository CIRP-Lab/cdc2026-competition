import { existsSync } from "node:fs";
import path from "node:path";
import { placeholders } from "../../content/placeholders";
import type { AssetPlaceholderId, ImageAsset } from "../../types/placeholders";

export function getImageAsset(id: AssetPlaceholderId): ImageAsset | null {
  const asset: ImageAsset | null = placeholders[id].currentValue;
  if (!asset || !existsSync(path.join(process.cwd(), "public", asset.src))) {
    return null;
  }
  return asset;
}
