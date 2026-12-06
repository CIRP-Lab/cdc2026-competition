import Link from "next/link";
import { PageIntro } from "@/components/ui/page-intro";

export default function NotFound() {
  return (
    <>
      <PageIntro eyebrow="404" title="Page not found" description="The page you requested is unavailable." />
      <div className="tone-navy py-12">
        <div className="container-page">
          <Link href="/" className="btn btn-primary">Back to the competition homepage</Link>
        </div>
      </div>
    </>
  );
}
