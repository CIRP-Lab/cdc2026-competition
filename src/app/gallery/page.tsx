import { Info } from "lucide-react";
import type { Metadata } from "next";
import { GalleryGrid } from "@/components/gallery/gallery-grid";
import { PageIntro } from "@/components/ui/page-intro";
import { galleryCopy } from "@/content/site-copy";
import { getImageAsset } from "@/lib/data/assets";
import { competitionData } from "@/lib/data/competition";

export const metadata: Metadata = { title: "Gallery" };

export default async function GalleryPage() {
  const gallery = await competitionData.getGallery();
  const entries = gallery.map((item) => ({ item, asset: getImageAsset(item.assetId) }));

  return (
    <>
      <PageIntro
        eyebrow="Photography"
        title="Gallery"
        description="Underwater photography from reef and deep-sea environments. Select an image to view it larger."
      />
      <div className="tone-navy py-14 md:py-20">
        <div className="container-page">
          {entries.some(({ asset }) => asset?.role === "illustrative") && <p className="card flex items-start gap-3 p-4 text-sm leading-6 text-(--body)">
            <Info size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-teal" />
            {galleryCopy.illustrativeNotice}
          </p>}
          {/* PLACEHOLDER[PH-GALLERY-SEQUENCE-001]: Add a frame viewer when cleared consecutive frames are available. */}
          {/* Category filters are intentionally omitted: every current image is an underwater scene, so filtering has nothing to separate. */}
          <div className="mt-10">
            <GalleryGrid entries={entries} />
          </div>
        </div>
      </div>
    </>
  );
}
