import { ArrowUpRight, Home, Info, Mail } from "lucide-react";
import Link from "next/link";
import { PageIntro } from "@/components/ui/page-intro";
import { competition } from "@/content/competition";
import { resolvePublicPortalUrl } from "@/lib/application-mode";
import { portalPublicCopy } from "@/content/site-copy";

/**
 * Pre-launch portal state for the public site. An intentional availability message, not a placeholder.
 * It renders no sign-in form, upload control, or account data.
 */
export function PortalUnavailable() {
  const portalUrl = resolvePublicPortalUrl(process.env);
  return (
    <>
      <PageIntro eyebrow="Participants and organizers" title={portalPublicCopy.heading} description={portalPublicCopy.lead} />
      <div className="tone-navy py-12 md:py-16">
        <div className="container-page grid gap-10 lg:grid-cols-12 lg:gap-14">
          <section aria-labelledby="portal-status-heading" className="lg:col-span-7">
            <h2 id="portal-status-heading" className="text-2xl font-semibold">Submission availability</h2>
            <p className="notice mt-5">
              <Info size={18} aria-hidden="true" />
              <span>
                <strong className="block font-semibold text-(--strong)">{portalUrl ? "Participant accounts are available" : portalPublicCopy.status}</strong>
                {portalUrl ? "Sign in with the account your organizer provided." : portalPublicCopy.access}
              </span>
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {portalUrl && <a className="btn btn-primary" href={portalUrl}>Sign in to the hosted portal</a>}
              <Link href="/" className="btn btn-primary">
                <Home size={16} aria-hidden="true" />
                Return to the public site
              </Link>
              <Link href="/resources" className="btn btn-quiet">Competition resources</Link>
            </div>
          </section>

          <section aria-labelledby="portal-contact-heading" className="border-t border-(--line) pt-8 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
            <h2 id="portal-contact-heading" className="text-2xl font-semibold">Questions</h2>
            <p className="mt-4 text-[15px] leading-7 text-(--body)">{portalPublicCopy.contact}</p>
            <ul className="mt-5 space-y-1">
              <li>
                <a href={`mailto:${competition.contact}`} className="link inline-flex min-h-11 items-center gap-2 wrap-anywhere">
                  <Mail size={16} aria-hidden="true" className="shrink-0" />
                  {competition.contact}
                </a>
              </li>
              <li>
                <a href={competition.officialLinks[0].url} target="_blank" rel="noreferrer" className="link inline-flex min-h-11 items-center gap-2">
                  Official competition page
                  <ArrowUpRight size={14} aria-hidden="true" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
