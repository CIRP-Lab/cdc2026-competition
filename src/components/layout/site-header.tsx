"use client";

import { ArrowUpRight, FlaskConical, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { navigation } from "@/content/site-copy";
import { ThemeSelector } from "@/components/theme/theme-selector";
import { portalEntry } from "@/content/portal";
import { conference } from "@/content/competition";

function BrandMark() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#123c4a" stroke="#3cc9c0" strokeOpacity="0.5" />
      <path d="M6 14c3-3 5-3 8 0s5 3 8 0 3-2 4-1" fill="none" stroke="#3cc9c0" strokeWidth="2" strokeLinecap="round" />
      <path d="M6 21c3-3 5-3 8 0s5 3 8 0 3-2 4-1" fill="none" stroke="#f8fafc" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const portalRoutes = ["/portal", "/login", "/dashboard", "/submit", "/account", "/admin"];
const ieeeLink = { url: conference.url };
function portalSection(pathname: string) {
  return portalRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

function isCurrent(pathname: string, href: string) {
  if (href === portalEntry.href) return portalSection(pathname);
  if (href === "/") return pathname === "/";
  return pathname.startsWith(href);
}

export function SiteHeader({ showDemoPortal }: { showDemoPortal: boolean }) {
  const links = [...navigation, showDemoPortal ? portalEntry : { ...portalEntry, label: "Portal" }];
  const pathname = usePathname().replace(/\/$/, "") || "/";
  // The menu is open for one pathname only, so navigating elsewhere closes it without an effect.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === pathname;
  const setOpen = (value: boolean) => setOpenFor(value ? pathname : null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenFor(null);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const linkClass = (current: boolean) =>
    `inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium no-underline transition-colors ${
      current ? "text-(--accent)" : "text-(--body) hover:text-(--accent)"
    }`;

  return (
    <header className="tone-navy sticky top-0 z-50 border-b border-(--line) bg-(--page)/90 backdrop-blur-md">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-(--action) focus:px-4 focus:py-2 focus:font-semibold focus:text-(--action-text)"
      >
        Skip to main content
      </a>
      <div className="container-page flex h-16 items-center justify-between gap-2 sm:gap-4">
        <Link href="/" className="flex min-w-0 items-center gap-2 no-underline sm:gap-3">
          <BrandMark />
          <span className="min-w-0 leading-tight">
            <span className="block text-sm font-semibold whitespace-nowrap text-(--strong)">CDC 2026</span>{" "}
            <span className="block text-xs text-(--muted)">Student Competition</span>
          </span>
        </Link>

        <nav aria-label="Main navigation" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {links.map(({ label, href }) => {
              const current = isCurrent(pathname, href);
              const portal = href === portalEntry.href;
              return (
                <li key={href} className={portal ? "ml-2" : undefined}>
                  <Link
                    href={href}
                    aria-current={current ? "page" : undefined}
                    className={portal
                      ? `inline-flex min-h-11 items-center gap-2 rounded-control border border-dashed px-3 text-sm font-medium no-underline transition-colors ${
                          portalSection(pathname) ? "border-(--accent) text-(--accent)" : "border-(--muted) text-(--body) hover:border-(--accent) hover:text-(--accent)"
                        }`
                      : linkClass(current)}
                  >
                    {portal && showDemoPortal && <FlaskConical size={15} aria-hidden="true" />}
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <a
            href={ieeeLink.url}
            target="_blank"
            rel="noreferrer"
            className="hidden min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-medium text-(--body) no-underline hover:text-(--accent) xl:inline-flex"
          >
            {conference.shortName}
            <ArrowUpRight size={14} aria-hidden="true" />
            <span className="sr-only">official website (opens in a new tab)</span>
          </a>
          <ThemeSelector />
          <button
          ref={toggleRef}
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-control border border-(--line) text-(--strong) transition-colors hover:border-(--accent) hover:text-(--accent) lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>

        <nav id="mobile-menu" aria-label="Mobile navigation" hidden={!open} className="border-t border-(--line) bg-(--page) lg:hidden">
          <ul className="container-page space-y-1 py-4">
            {links.map(({ label, href }) => {
              const current = isCurrent(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={current ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={`flex min-h-12 items-center rounded-control px-3 text-base font-medium no-underline ${
                      current ? "bg-(--surface-strong) text-(--accent)" : "text-(--strong) hover:bg-(--surface-strong)"
                    }`}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
            <li>
              <a href={ieeeLink.url} target="_blank" rel="noreferrer" className="flex min-h-12 items-center gap-2 rounded-control px-3 text-base font-medium text-(--strong) no-underline hover:bg-(--surface-strong)">
                {conference.shortName} official website
                <ArrowUpRight size={16} aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          </ul>
        </nav>
    </header>
  );
}
