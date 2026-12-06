import type { CompetitionTask } from "../types/portal";

export const portalTasks = [
  { id: "detection", label: "Fish detection" },
  { id: "tracking", label: "Fish tracking" },
  { id: "prediction", label: "Motion prediction" },
] as const satisfies readonly { id: CompetitionTask; label: string }[];

export const taskLabels = Object.fromEntries(portalTasks.map(({ id, label }) => [id, label])) as Record<CompetitionTask, string>;

export const portalEntry = { href: "/portal", label: "Demo portal" } as const;

export const portalNotice = "Local demo — Synthetic data only. Files are not transmitted or permanently stored. Refreshing resets the demonstration.";
