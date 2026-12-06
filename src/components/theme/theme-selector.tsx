"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { appearanceOptions, readAppearance, setAppearance, subscribeAppearance } from "./appearance";

const icons = { system: Monitor, light: Sun, dark: Moon } as const;

/** Native select keeps keyboard and screen-reader behavior; the icon shows the active preference. */
export function ThemeSelector() {
  const appearance = useSyncExternalStore(subscribeAppearance, readAppearance, () => "system" as const);
  const Icon = icons[appearance];

  return (
    <label className="relative flex items-center">
      <span className="sr-only">Appearance</span>
      <Icon size={16} aria-hidden="true" className="pointer-events-none absolute left-2.5 text-(--muted)" />
      <select
        value={appearance}
        onChange={(event) => {
          const selected = appearanceOptions.find(({ value }) => value === event.currentTarget.value);
          if (selected) setAppearance(selected.value);
        }}
        className="min-h-11 rounded-control border border-(--line) bg-(--page) py-1 pr-2 pl-8 text-sm text-(--strong)"
      >
        {appearanceOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  );
}
