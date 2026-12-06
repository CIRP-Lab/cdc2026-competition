import type { ReactNode } from "react";

/** Compact header for portal pages. Smaller than the public PageIntro by design. */
export function PortalHeader({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-2xl leading-tight font-semibold md:text-3xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-7 text-(--body)">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}
