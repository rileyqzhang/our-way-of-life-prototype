"use client";

import { usePathname } from "next/navigation";
import { SectionSubNav } from "@/components/SectionSubNav";
import { localizeHref, type Locale } from "@/lib/i18n";

const tabs = [
  { id: "overview", path: "/research" },
  { id: "methodology", path: "/research/methodology" },
  { id: "publications", path: "/research/publications" },
] as const;

export function ResearchNav({
  lang,
  label,
  labels,
}: {
  lang: Locale;
  label: string;
  labels: Record<(typeof tabs)[number]["id"], string>;
}) {
  const pathname = usePathname();

  return (
    <SectionSubNav
      label={label || "Research"}
      theme="paper"
      items={tabs.map((tab) => {
        const href = localizeHref(lang, tab.path);
        const current = tab.path === "/research" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return {
          id: tab.id,
          href,
          label: labels[tab.id],
          current,
        };
      })}
    />
  );
}
