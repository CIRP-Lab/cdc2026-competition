import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";

type Tone = "info" | "success" | "warning" | "error";

const icons = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle } as const;
const classes: Record<Tone, string> = {
  info: "notice",
  success: "notice notice-success",
  warning: "notice notice-warning",
  error: "notice notice-error",
};

/** Message with an icon and a text label. State is never conveyed by color alone. Pass `role` for live announcements. */
export function Notice({ tone = "info", role, id, className = "", children }: {
  tone?: Tone;
  role?: "status" | "alert";
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const Icon = icons[tone];
  return (
    <div id={id} role={role} className={`${classes[tone]} ${className}`}>
      <Icon size={18} aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
