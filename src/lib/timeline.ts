import type { CompetitionDate } from "@/types/competition";

export type DateState = "passed" | "upcoming";

/** Today as YYYY-MM-DD in Honolulu, where the conference takes place. */
export function todayInHonolulu(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Pacific/Honolulu" });
}

/**
 * Returns passed/upcoming for each milestone. A milestone without an ISO date
 * (for example "Early October 2026") is treated as passed once the next dated
 * milestone has passed, because the list is chronological. This labels the
 * schedule only. It does not confirm that anything was delivered.
 */
export function getDateStates(dates: readonly CompetitionDate[], today: string = todayInHonolulu()): DateState[] {
  return dates.map((entry, index) => {
    if (entry.date) return entry.date < today ? "passed" : "upcoming";
    const nextDated = dates.slice(index + 1).find((later) => later.date);
    return nextDated?.date && nextDated.date < today ? "passed" : "upcoming";
  });
}
