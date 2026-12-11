"use client";

import { ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { appearanceOptions, readAppearance, setAppearance, subscribeAppearance } from "./appearance";

const icons = { system: Monitor, light: Sun, dark: Moon } as const;

/** Native select keeps keyboard and screen-reader behavior; the icon shows the active preference. */
export function ThemeSelector() {
  const appearance = useSyncExternalStore(subscribeAppearance, readAppearance, () => "system" as const);
  const Icon = icons[appearance];

  return (
    <label className="relative grid shrink-0 grid-cols-[2rem_minmax(2.8rem,1fr)_1.5rem] items-center">
      <span className="sr-only">Appearance</span>
      <Icon size={16} aria-hidden="true" className="pointer-events-none z-10 col-start-1 row-start-1 justify-self-center text-(--muted)" />
      <select
        value={appearance}
        onChange={(event) => {
          const selected = appearanceOptions.find(({ value }) => value === event.currentTarget.value);
          if (selected) setAppearance(selected.value);
        }}
        className="col-span-3 col-start-1 row-start-1 min-h-11 w-full appearance-none rounded-control border border-(--line) bg-(--page) py-1 pr-6 pl-8 text-sm text-(--strong)"
      >
        {appearanceOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      <ChevronDown size={14} aria-hidden="true" className="pointer-events-none z-10 col-start-3 row-start-1 justify-self-center text-(--muted)" />
    </label>
  );
}
