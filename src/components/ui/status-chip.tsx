import type { ReactNode } from "react";

type Variant = "neutral" | "accent" | "pending";

const variants: Record<Variant, string> = {
  neutral: "border-(--line) text-(--muted)",
  accent: "border-(--accent) text-(--accent)",
  pending: "border-dashed border-(--muted) text-(--muted)",
};

/** Small status pill. Always carries a text label, never color alone. */
export function StatusChip({ variant = "neutral", children, className = "" }: { variant?: Variant; children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs leading-5 font-medium whitespace-nowrap ${variants[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
