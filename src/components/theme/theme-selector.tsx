"use client";

import { useSyncExternalStore } from "react";
import { appearanceOptions, readAppearance, setAppearance, subscribeAppearance } from "./appearance";

export function ThemeSelector() {
  const appearance = useSyncExternalStore(subscribeAppearance, readAppearance, () => "system" as const);

  return (
    <label className="flex items-center gap-2">
      <span className="sr-only">Appearance</span>
      <select
        value={appearance}
        onChange={(event) => {
          const selected = appearanceOptions.find(({ value }) => value === event.currentTarget.value);
          if (selected) setAppearance(selected.value);
        }}
        className="min-h-10 rounded-control border border-(--line) bg-navy px-2 text-sm text-cloud"
      >
        {appearanceOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  );
}
