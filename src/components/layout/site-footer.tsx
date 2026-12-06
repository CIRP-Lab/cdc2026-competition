import { ArrowUpRight, Mail } from "lucide-react";
import Link from "next/link";
import { navigation } from "@/content/site-copy";
import type { CompetitionInformation } from "@/types/competition";

export function SiteFooter({ competition }: { competition: CompetitionInformation }) {
  return (
    <footer className="tone-abyss border-t border-(--line) py-14">
      <div className="container-page grid gap-10 md:grid-cols-12">
        <div className="md:col-span-5">
          <p className="text-lg font-semibold text-(--strong)">{competition.title}</p>
          <p className="mt-1 text-sm text-(--muted)">{competition.subtitle}</p>
          <p className="mt-4 max-w-sm text-sm leading-6 text-(--muted)">
            {competition.conference} · {competition.location}. Official competition information is published on the
            IEEE CDC 2026 website.
          </p>
        </div>

        <nav aria-label="Footer" className="md:col-span-3">
          <p className="eyebrow">Explore</p>
          <ul className="mt-4 space-y-1">
            {[...navigation, { label: "Portal", href: "/portal" }].map(({ label, href }) => (
              <li key={href}>
                <Link href={href} className="inline-flex min-h-9 items-center text-sm text-(--body) no-underline hover:text-(--accent)">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="md:col-span-4">
          <p className="eyebrow">Official</p>
          <ul className="mt-4 space-y-1">
            {competition.officialLinks.map(({ label, url }) => (
              <li key={url}>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-9 items-center gap-1.5 text-sm text-(--body) no-underline hover:text-(--accent)"
                >
                  {label}
                  <ArrowUpRight size={14} aria-hidden="true" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            ))}
            <li>
              <a href={`mailto:${competition.contact}`} className="inline-flex min-h-9 items-center gap-1.5 text-sm text-(--body) no-underline hover:text-(--accent)">
                <Mail size={14} aria-hidden="true" />
                Contact the organizers
              </a>
            </li>
          </ul>
          <p className="mt-4 text-sm text-(--muted)">{competition.contact}</p>
        </div>
      </div>

      <div className="container-page mt-12 border-t border-(--line) pt-6 text-xs leading-5 text-(--muted)">
        <p>
          Organized in collaboration with {competition.organizers.map((name) => name.split(", ").at(-1)).filter((name, i, all) => all.indexOf(name) === i).join(" and ")}.
          Photograph credits appear alongside the image.
        </p>
      </div>
    </footer>
  );
}
