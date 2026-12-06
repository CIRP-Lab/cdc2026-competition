"use client";

import { FlaskConical, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { navigation } from "@/content/site-copy";
import { ThemeSelector } from "@/components/theme/theme-selector";
import { portalEntry } from "@/content/portal";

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
function portalSection(pathname: string) {
  return portalRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

function isCurrent(pathname: string, href: string) {
  if (href === portalEntry.href) return portalSection(pathname);
  return !href.includes("#") && href !== "/" && pathname.startsWith(href);
}

export function SiteHeader({ showDemoPortal }: { showDemoPortal: boolean }) {
  const links = [...navigation, showDemoPortal ? portalEntry : { ...portalEntry, label: "Portal" }];
  const pathname = usePathname();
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
      current ? "text-teal" : "text-cloud/85 hover:text-teal"
    }`;

  return (
    <header className="tone-navy sticky top-0 z-50 border-b border-(--line) bg-navy/85 backdrop-blur-md">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-teal focus:px-4 focus:py-2 focus:font-semibold focus:text-navy"
      >
        Skip to main content
      </a>
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 no-underline">
          <BrandMark />
          <span className="leading-tight">
            <span className="block text-sm font-semibold text-cloud">CDC 2026</span>{" "}
            <span className="block text-xs text-fog">Student Competition</span>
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
                          portalSection(pathname) ? "border-teal text-teal" : "border-fog/50 text-cloud/85 hover:border-teal hover:text-teal"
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
          <ThemeSelector />
          <button
          ref={toggleRef}
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-control border border-(--line) text-cloud transition-colors hover:border-teal hover:text-teal lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="mobile-menu" aria-label="Mobile navigation" className="border-t border-(--line) bg-navy lg:hidden">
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
                      current ? "bg-cloud/5 text-teal" : "text-cloud hover:bg-cloud/5"
                    }`}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
