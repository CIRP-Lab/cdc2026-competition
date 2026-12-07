"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

interface TabItem {
  id: string;
  title: string;
  panel: ReactNode;
}

/** Task selector. Panels stay in the DOM (hidden) so every #task fragment resolves. */
export function LeaderboardTabs({ items }: { items: readonly TabItem[] }) {
  const [active, setActive] = useState(items[0]?.id);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      setActive(items.find((item) => item.id === id)?.id ?? items[0]?.id);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [items]);

  const select = useCallback((id: string, focus = false) => {
    setActive(id);
    window.history.replaceState(null, "", `#${id}`);
    if (focus) tabRefs.current[id]?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = items.length - 1;
    const target =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (target === null) return;
    event.preventDefault();
    select(items[target].id, true);
  };

  return (
    <div>
      <div role="tablist" aria-label="Leaderboard task" className="inline-flex w-full max-w-md rounded-card border border-(--line) bg-(--surface) p-1 sm:w-auto">
        {items.map((item, index) => {
          const selected = item.id === active;
          return (
            <button
              key={item.id}
              ref={(node) => { tabRefs.current[item.id] = node; }}
              id={`tab-${item.id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(item.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`min-h-11 min-w-0 flex-1 rounded-control px-1.5 text-sm font-semibold transition-colors sm:flex-none sm:px-7 ${
                selected ? "bg-(--action) text-(--action-text)" : "text-(--strong) hover:text-(--accent)"
              }`}
            >
              {item.title}
            </button>
          );
        })}
      </div>

      {items.map((item) => (
        <div
          key={item.id}
          id={`panel-${item.id}`}
          role="tabpanel"
          aria-labelledby={`tab-${item.id}`}
          hidden={item.id !== active}
          className="mt-6"
        >
          {item.panel}
        </div>
      ))}
    </div>
  );
}
