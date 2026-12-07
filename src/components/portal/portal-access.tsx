"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { usePortal } from "@/providers/portal-provider";
import type { PortalRole } from "@/types/portal";

export function PortalAccess({ role, children }: { role?: PortalRole; children: ReactNode }) {
  const { session } = usePortal();

  if (!session.identity || (role && session.identity.role !== role)) {
    const expired = session.sessionState === "expired";
    return (
      <section aria-labelledby="demo-access-heading" className="card flex flex-col items-start gap-4 p-6 sm:p-8">
        <span className="flex size-10 items-center justify-center rounded-control bg-(--surface-strong) text-(--accent)">
          <Lock size={20} aria-hidden="true" />
        </span>
        <div>
          <h2 id="demo-access-heading" className="text-xl font-semibold">{expired ? "Demo session expired" : `Select a demo ${role ?? "account"}`}</h2>
          <p className="mt-2 max-w-prose text-[15px] leading-7 text-(--body)">
            Choose a simulated identity to continue. Your demo records are kept.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn btn-primary" href="/login">Open the sign-in page</Link>
          <Link className="btn btn-quiet" href="/portal">Go to the demo identity selector</Link>
        </div>
      </section>
    );
  }

  // Clearing or switching identity discards unsaved UI state such as selected File objects.
  return <div key={session.identity.id}>{children}</div>;
}
