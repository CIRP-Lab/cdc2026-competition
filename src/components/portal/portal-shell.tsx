"use client";

import { FlaskConical, Home, LayoutDashboard, ShieldCheck, Upload, User, Users, Settings, FolderOpen } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { portalNotice } from "@/content/portal";
import { usePortal } from "@/providers/portal-provider";

const [noticeLead, ...noticeRest] = portalNotice.split(" — ");

/** Persistent demo banner and shared portal toolbar. Wraps every portal route. */
export function PortalShell({ children }: { children: ReactNode }) {
  const { service, session } = usePortal();
  const router = useRouter();
  const pathname = usePathname();
  const identity = session.identity;

  const links = identity?.role === "team"
    ? [{ href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard }, { href: "/submit", label: "Submit", Icon: Upload }, { href: "/account", label: "Account settings", Icon: Settings }]
    : identity?.role === "organizer"
      ? [
        { href: "/admin", label: "Organizer dashboard", Icon: ShieldCheck },
        { href: "/admin/submissions", label: "Submission management", Icon: FolderOpen },
        { href: "/admin/accounts", label: "Account management", Icon: Users },
        { href: "/account", label: "Account settings", Icon: Settings },
      ]
      : [];

  function quickSwitch(identityId: string) {
    if (!identityId) {
      service.clearIdentity();
      router.push("/portal");
      return;
    }
    const selected = service.selectIdentity(identityId);
    if (!selected) return;
    router.push(selected.role === "organizer" ? "/admin" : pathname === "/submit" ? "/submit" : "/dashboard");
  }

  return (
    <div className="tone-navy min-h-[70svh]">
      <div className="border-b border-(--line) bg-ocean">
        <p className="container-page flex items-start gap-3 py-3 text-sm leading-6 text-(--body)">
          <FlaskConical size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-sand" />
          <span>
            <strong className="font-semibold text-sand">{noticeLead}</strong>
            {noticeRest.length > 0 && <> — {noticeRest.join(" — ")}</>}
          </span>
        </p>
      </div>

      <div className="border-b border-(--line) bg-abyss/40">
        <div className="container-page flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
          <nav aria-label="Portal navigation">
            <ul className="flex flex-wrap items-center gap-1">
              {links.map(({ href, label, Icon }) => {
                const current = pathname === href;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={current ? "page" : undefined}
                      className={`inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-medium no-underline transition-colors ${
                        current ? "bg-cloud/10 text-teal" : "text-cloud/85 hover:text-teal"
                      }`}
                    >
                      <Icon size={16} aria-hidden="true" />
                      {label}
                    </Link>
                  </li>
                );
              })}
              {!identity && pathname !== "/login" && (
                <li><Link href="/login" className="btn btn-quiet">Preview login interface</Link></li>
              )}
              <li>
                <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-medium text-cloud/85 no-underline transition-colors hover:text-teal">
                  <Home size={16} aria-hidden="true" />
                  Public site
                </Link>
              </li>
            </ul>
          </nav>

          <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 md:w-auto">
            <p className="flex w-full items-center gap-2 text-sm md:w-auto">
              {identity?.role === "organizer" ? <ShieldCheck size={16} aria-hidden="true" className="text-teal" /> :
                identity ? <Users size={16} aria-hidden="true" className="text-teal" /> : <User size={16} aria-hidden="true" className="text-fog" />}
              <span className="font-medium text-cloud">{identity?.displayName ?? "Public attendee"}</span>
              <span className="text-(--muted)">
                {identity?.role === "organizer" ? "Simulated organizer" : identity ? "Simulated team" : "No identity"}
              </span>
            </p>
            <label className="sr-only" htmlFor="quick-switch">Quick switch identity</label>
            <select
              id="quick-switch"
              value={identity?.id ?? ""}
              onChange={(event) => quickSwitch(event.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-control border border-(--line) bg-navy px-3 text-sm text-cloud md:flex-none"
            >
              <option value="">Public attendee</option>
              {service.listDemoIdentities().map(({ id, displayName }) => (
                <option key={id} value={id}>{displayName}</option>
              ))}
            </select>
            <Link href="/portal" className="btn btn-quiet shrink-0">Switch demo identity</Link>
          </div>
        </div>
      </div>

      {children}
    </div>
  );
}
