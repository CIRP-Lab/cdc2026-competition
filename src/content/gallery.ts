import type { GalleryItem } from "../types/competition";

export const gallery = [
  {
    id: "parrotfish-guam",
    title: "Parrotfish over a Guam reef",
    description: "A school of parrotfish swims above a coral reef in Guam.",
    // PLACEHOLDER[PH-HERO-001]: Historical hero ID now used by the gallery and its homepage preview.
    assetId: "PH-HERO-001",
  },
  {
    id: "reef-anthias",
    title: "Anthias at Baker Island",
    description: "Small reef fish gather above the coral along Baker Island’s south coast.",
    // PLACEHOLDER[PH-GALLERY-001]: Replace the stock image and update this caption together.
    assetId: "PH-GALLERY-001",
  },
  {
    id: "atlantic-roughy",
    title: "Atlantic roughy in deep water",
    description: "A school of Atlantic roughy swims above a deep-water coral habitat.",
    // PLACEHOLDER[PH-GALLERY-002]: Replace the stock image and update this caption together.
    assetId: "PH-GALLERY-002",
  },
] as const satisfies readonly Pick<GalleryItem, "id" | "title" | "description" | "assetId">[];
