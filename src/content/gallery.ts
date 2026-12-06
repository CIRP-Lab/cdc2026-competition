import type { GalleryItem } from "../types/competition";

/**
 * The Phase 2.1B gallery review kept one licensed contextual photograph, shown on the Challenge page.
 * The other two NOAA stills were repetitive and unrelated to the competition footage, so they were removed.
 */
export const gallery = [
  {
    id: "parrotfish-guam",
    title: "Parrotfish over a Guam reef",
    description: "A school of parrotfish swims above a coral reef in Guam.",
    // PLACEHOLDER[PH-HERO-001]: Contextual photograph on the Challenge page. Replace with a cleared photograph if supplied.
    assetId: "PH-HERO-001",
  },
  // PLACEHOLDER[PH-GALLERY-001]: Retired. The Baker Island still was removed with the gallery.
  // PLACEHOLDER[PH-GALLERY-002]: Retired. The Atlantic roughy still was removed with the gallery.
] as const satisfies readonly Pick<GalleryItem, "id" | "title" | "description" | "assetId">[];
