"use client";

import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AssetImage } from "@/components/ui/asset-image";
import { PlaceholderBadge } from "@/components/ui/placeholder-badge";
import type { GalleryItem } from "@/types/competition";
import type { ImageAsset } from "@/types/placeholders";

export interface GalleryEntry {
  item: GalleryItem;
  asset: ImageAsset | null;
}

function Credit({ entry }: { entry: GalleryEntry }) {
  const { item, asset } = entry;
  if (!asset) return null;
  return (
    <p className="text-xs leading-5 text-(--muted)">
      {item.placeholderStatus === "illustrative" && "Illustrative photograph · "}
      {item.credit}
    </p>
  );
}

export function GalleryGrid({ entries }: { entries: readonly GalleryEntry[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const count = entries.length;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (openIndex !== null && !dialog.open) dialog.showModal();
    if (openIndex === null && dialog.open) dialog.close();
  }, [openIndex]);

  const step = useCallback((delta: number) => {
    setOpenIndex((index) => (index === null ? index : (index + delta + count) % count));
  }, [count]);

  const current = openIndex === null ? null : entries[openIndex];

  return (
    <>
      <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map((entry, index) => {
          const { item, asset } = entry;
          return (
            <li key={item.id} id={item.id} className="scroll-mt-24">
              <figure>
                <button
                  type="button"
                  disabled={!asset}
                  onClick={() => setOpenIndex(index)}
                  aria-label={`View larger: ${item.title}`}
                  className="group relative isolate block aspect-[3/2] w-full cursor-zoom-in overflow-hidden rounded-card bg-ocean ring-1 ring-cloud/10 disabled:cursor-default"
                >
                  <AssetImage
                    asset={asset}
                    fit="cover"
                    sizes="(min-width: 1024px) 368px, (min-width: 640px) 50vw, calc(100vw - 40px)"
                    preload={index < 3}
                  />
                  <PlaceholderBadge id={item.assetId} className="absolute top-2 left-2 z-10" />
                  {asset && (
                    <span
                      aria-hidden="true"
                      className="absolute right-3 bottom-3 z-10 flex size-9 items-center justify-center rounded-full bg-navy/80 text-cloud opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 max-md:opacity-100"
                    >
                      <Maximize2 size={16} />
                    </span>
                  )}
                </button>
                <figcaption className="mt-3 space-y-1">
                  <h2 className="text-lg leading-snug font-semibold">{item.title}</h2>
                  <p className="text-[15px] leading-6 text-(--body)">{item.description}</p>
                  <Credit entry={entry} />
                </figcaption>
              </figure>
            </li>
          );
        })}
      </ul>

      <dialog
        ref={dialogRef}
        aria-label={current ? `Image viewer: ${current.item.title}` : "Image viewer"}
        onClose={() => setOpenIndex(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpenIndex(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") step(-1);
          if (event.key === "ArrowRight") step(1);
        }}
        className="tone-navy m-auto max-h-[94svh] w-[min(68rem,calc(100vw-1rem))] overflow-y-auto rounded-2xl border border-(--line) bg-navy p-0 text-cloud backdrop:bg-(--overlay) backdrop:backdrop-blur-sm"
      >
        {current && (
          <div className="p-3 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm text-(--muted)" aria-live="polite">
                Image <span className="tabular-nums">{(openIndex ?? 0) + 1}</span> of <span className="tabular-nums">{count}</span>
              </p>
              <button
                type="button"
                onClick={() => setOpenIndex(null)}
                className="inline-flex min-h-11 items-center gap-2 rounded-control border border-(--line) px-3 text-sm font-medium hover:border-teal hover:text-teal"
              >
                <X size={18} aria-hidden="true" />
                Close
              </button>
            </div>

            <div className="relative flex items-center justify-center rounded-card bg-abyss">
              <AssetImage
                asset={current.asset}
                sizes="(min-width: 1088px) 1056px, 100vw"
                className="h-auto max-h-[68svh] w-full rounded-card object-contain"
              />
              {count > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label="Previous image"
                    className="absolute top-1/2 left-2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-navy/80 text-cloud backdrop-blur-sm hover:text-teal"
                  >
                    <ChevronLeft size={22} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label="Next image"
                    className="absolute top-1/2 right-2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-navy/80 text-cloud backdrop-blur-sm hover:text-teal"
                  >
                    <ChevronRight size={22} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            <div className="mt-4 space-y-1 px-1">
              <h2 className="text-xl font-semibold">{current.item.title}</h2>
              <p className="text-[15px] leading-6 text-(--body)">{current.item.description}</p>
              <Credit entry={current} />
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
