import Link from "next/link";
import type { ReactNode } from "react";

/** Shared left-aligned back-row shell — matches site header content inset (80rem / 24px). */
export function PageBackRow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={["pageBackRow", "notranslate", className].filter(Boolean).join(" ")} translate="no">
      {children}
    </div>
  );
}

type PageBackLinkProps = {
  href: string;
  children: ReactNode;
  className?: string;
  /** When set, renders a plain <a> for hash / same-page targets that need full navigation. */
  legacy?: boolean;
};

/** Shared back-link control used by story / collection / similar return navs. */
export function PageBackLink({ href, children, className = "" }: PageBackLinkProps) {
  return (
    <Link href={href} className={["pageBack", className].filter(Boolean).join(" ")}>
      {children}
    </Link>
  );
}
