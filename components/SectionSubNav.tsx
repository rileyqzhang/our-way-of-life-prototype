"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export type SectionSubNavItem = {
  id: string;
  label: ReactNode;
  current: boolean;
  href?: string;
  onSelect?: () => void;
};

/**
 * Shared section tab bar (Research + Timeline).
 * `theme="paper"` → light research pages; `theme="brown"` → timeline chrome.
 */
export function SectionSubNav({
  label,
  theme,
  items,
}: {
  label: string;
  theme: "paper" | "brown";
  items: SectionSubNavItem[];
}) {
  const columns = Math.max(items.length, 1);
  return (
    <nav className={`sectionSubNav sectionSubNav--${theme}`} aria-label={label}>
      <div
        className="sectionSubNavBar"
        role={items.some((item) => item.href) ? "list" : "tablist"}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const className = "sectionSubNavItem";
          if (item.href) {
            return (
              <Link
                key={item.id}
                href={item.href}
                className={className}
                aria-current={item.current ? "page" : undefined}
                role="listitem"
              >
                {item.label}
              </Link>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              className={className}
              role="tab"
              aria-selected={item.current}
              onClick={item.onSelect}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
