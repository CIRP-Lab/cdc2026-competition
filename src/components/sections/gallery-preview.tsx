import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ImageCredit, MediaFrame } from "@/components/ui/media-frame";
import { Section, SectionHeading } from "@/components/ui/section";
import { galleryCopy } from "@/content/site-copy";
import { getImageAsset } from "@/lib/data/assets";
import type { GalleryItem } from "@/types/competition";

export function GalleryPreview({ items }: { items: readonly GalleryItem[] }) {
  const preview = items.slice(0, 6);

  return (
    <Section id="gallery" labelledBy="gallery-preview-heading">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHeading id="gallery-preview-heading" eyebrow={galleryCopy.eyebrow} title={galleryCopy.heading} lead={galleryCopy.previewLead} />
        <Link href="/gallery" className="btn btn-secondary">
          View full gallery
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {preview.map((item) => {
          const asset = getImageAsset(item.assetId);
          return (
            <li key={item.id}>
              <figure>
                <MediaFrame
                  asset={asset}
                  placeholderId={item.assetId}
                  sizes="(min-width: 1024px) 368px, (min-width: 640px) 50vw, calc(100vw - 40px)"
                />
                <figcaption className="mt-3">
                  <p className="font-medium text-cloud">{item.title}</p>
                  <ImageCredit asset={asset} className="mt-0.5" />
                </figcaption>
              </figure>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
