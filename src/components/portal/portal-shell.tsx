"use client";

import { FlaskConical, FolderOpen, Home, LayoutDashboard, LogOut, Settings, ShieldCheck, Upload, User, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { portalNotice } from "@/content/portal";
import { usePortal } from "@/providers/portal-provider";

const [noticeLead, ...noticeRest] = portalNotice.split(" — ");

/** Persistent demo banner, portal navigation, and the separate developer shortcut. Wraps every portal route. */
export function PortalShell({ children }: { children: ReactNode }) {
  const { service, session } = usePortal();
  const router = useRouter();
  const pathname = usePathname();
  const identity = session.identity;

  const links = identity?.role === "team"
    ? [
      { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
      { href: "/submit", label: "Submissions", Icon: Upload },
      { href: "/account", label: "Account settings", Icon: Settings },
    ]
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

  const roleLabel = identity?.role === "organizer" ? "Simulated organizer" : identity ? "Simulated team" : "Not signed in";

  return (
    <div className="tone-navy min-h-[70svh]">
      <div className="border-b border-(--line) bg-(--surface-strong)">
        <p className="container-page flex items-start gap-3 py-3 text-sm leading-6 text-(--body)">
          <FlaskConical size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-(--warning)" />
          <span>
            <strong className="font-semibold text-(--strong)">{noticeLead}</strong>
            {noticeRest.length > 0 && <> — {noticeRest.join(" — ")}</>}
          </span>
        </p>
      </div>

      <div className="border-b border-(--line)">
        <div className="container-page flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2">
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
                        current ? "bg-(--surface-strong) text-(--accent)" : "text-(--body) hover:text-(--accent)"
                      }`}
                    >
                      <Icon size={16} aria-hidden="true" />
                      {label}
                    </Link>
                  </li>
                );
              })}
              {!identity && pathname !== "/login" && (
                <li><Link href="/login" className="btn btn-quiet">Open the sign-in page</Link></li>
              )}
              <li>
                <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-medium text-(--body) no-underline transition-colors hover:text-(--accent)">
                  <Home size={16} aria-hidden="true" />
                  Public site
                </Link>
              </li>
            </ul>
          </nav>

          <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 md:w-auto">
            <p className="flex items-center gap-2 text-sm">
              {identity?.role === "organizer" ? <ShieldCheck size={16} aria-hidden="true" className="text-(--accent)" /> :
                identity ? <Users size={16} aria-hidden="true" className="text-(--accent)" /> : <User size={16} aria-hidden="true" className="text-(--muted)" />}
              <span className="font-medium text-(--strong)">{identity?.displayName ?? "Public attendee"}</span>
              <span className="text-(--muted)">{roleLabel}</span>
            </p>
            {identity && (
              <button type="button" className="btn btn-quiet min-h-11 px-3" onClick={() => { service.clearIdentity(); router.push("/login"); }}>
                <LogOut size={16} aria-hidden="true" />
                Sign out
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="border-b border-dashed border-(--line) bg-(--surface)">
        <div className="container-page flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-sm">
          <p className="font-semibold text-(--muted)">Developer shortcut</p>
          <label className="sr-only" htmlFor="quick-switch">Quick switch identity</label>
          <select
            id="quick-switch"
            value={identity?.id ?? ""}
            onChange={(event) => quickSwitch(event.target.value)}
            className="field min-h-10 w-auto min-w-44 flex-1 py-1 text-sm md:flex-none"
          >
            <option value="">Public attendee</option>
            {service.listDemoIdentities().map(({ id, displayName }) => (
              <option key={id} value={id}>{displayName}</option>
            ))}
          </select>
          <Link href="/portal" className="link inline-flex min-h-10 shrink-0 items-center">Switch demo identity</Link>
          <span className="hint">Bypasses sign-in. Not part of the production experience.</span>
        </div>
      </div>

      {children}
    </div>
  );
}
