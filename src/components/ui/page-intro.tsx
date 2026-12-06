import type { ReactNode } from "react";

interface PageIntroProps {
  title: string;
  description: string;
  eyebrow?: string;
  children?: ReactNode;
}

/** Header band for dedicated pages. Dark, with a faint grid that echoes annotation overlays. */
export function PageIntro({ title, description, eyebrow, children }: PageIntroProps) {
  return (
    <header className="tone-navy relative isolate overflow-hidden border-b border-(--line) py-16 md:py-24">
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgb(60_201_192/0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgb(60_201_192/0.06)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="container-page">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-3 text-4xl leading-tight font-semibold md:text-6xl">{title}</h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-(--body)">{description}</p>
        {children}
      </div>
    </header>
  );
}
