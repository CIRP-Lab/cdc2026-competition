export type PlaceholderId = `PH-${string}`;
export type PlaceholderStatus = "placeholder" | "awaiting-approval" | "verified" | "replaced" | "removed";

export interface ImageAsset {
  readonly src: `/assets/${string}`;
  readonly alt: string;
  readonly credit: string;
  readonly width: number;
  readonly height: number;
  readonly role: "illustrative" | "competition";
}

interface PlaceholderDetails {
  readonly id: PlaceholderId;
  readonly description: string;
  readonly replaceWith: string;
  readonly status: PlaceholderStatus;
  readonly priority: "required-before-launch" | "preferred" | "optional";
  readonly source?: string;
  readonly license?: string;
  readonly usedBy: readonly string[];
}

export type PlaceholderRecord = PlaceholderDetails & (
  | { readonly kind: "image" | "logo"; readonly currentValue: ImageAsset | null }
  | { readonly kind: "video" | "text" | "link" | "dataset" | "feature"; readonly currentValue: string | null }
);

export type AssetPlaceholderId = {
  [Id in keyof typeof import("../content/placeholders").placeholders]:
    (typeof import("../content/placeholders").placeholders)[Id]["kind"] extends "image" | "logo" ? Id : never;
}[keyof typeof import("../content/placeholders").placeholders];
