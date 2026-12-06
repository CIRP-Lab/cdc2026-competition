"use client";

import { ImageOff } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { publicAsset } from "@/lib/public-asset";
import type { ImageAsset } from "@/types/placeholders";

interface AssetImageProps {
  asset: ImageAsset | null;
  sizes: string;
  preload?: boolean;
  /**
   * "cover" fills a positioned parent (the parent sets the aspect ratio and crop).
   * "natural" keeps the image's own proportions and is used by the lightbox.
   */
  fit?: "cover" | "natural";
  /** Replaces the default classes in "natural" mode. */
  className?: string;
}

export function AssetImage({ asset, sizes, preload, fit = "natural", className }: AssetImageProps) {
  const [failedSource, setFailedSource] = useState<string>();
  const cover = fit === "cover";

  if (!asset || failedSource === asset.src) {
    return (
      <div
        className={`flex items-center justify-center gap-2 bg-ocean px-4 text-sm text-fog ${
          cover ? "absolute inset-0" : "min-h-40 rounded-card py-8"
        }`}
      >
        <ImageOff size={18} aria-hidden="true" />
        <span>Image unavailable</span>
      </div>
    );
  }

  return (
    <Image
      src={publicAsset(asset.src)}
      alt={asset.alt}
      {...(cover ? { fill: true } : { width: asset.width, height: asset.height })}
      sizes={sizes}
      preload={preload}
      onError={() => setFailedSource(asset.src)}
      className={cover ? "object-cover" : (className ?? "h-auto w-full rounded-card")}
    />
  );
}
