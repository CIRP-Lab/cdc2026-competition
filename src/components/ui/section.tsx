import type { ReactNode } from "react";

export type Tone = "navy" | "ocean" | "mist" | "abyss";

interface SectionProps {
  id?: string;
  tone?: Tone;
  /** ID of the section's heading, for the landmark name. */
  labelledBy: string;
  className?: string;
  children: ReactNode;
}

export function Section({ id, tone = "navy", labelledBy, className = "", children }: SectionProps) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={`tone-${tone} py-20 md:py-28 ${className}`}>
      <div className="container-page">{children}</div>
    </section>
  );
}

interface SectionHeadingProps {
  id: string;
  eyebrow: string;
  title: string;
  lead?: string;
  className?: string;
  children?: ReactNode;
}

export function SectionHeading({ id, eyebrow, title, lead, className = "", children }: SectionHeadingProps) {
  return (
    <div className={`max-w-2xl ${className}`}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id} className="mt-3 text-3xl leading-tight font-semibold md:text-4xl">
        {title}
      </h2>
      {lead && <p className="mt-4 text-lg leading-8 text-(--body)">{lead}</p>}
      {children}
    </div>
  );
}
