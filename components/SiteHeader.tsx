"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { ui } from "@/lib/content/copy";
import { localizeHref, type Locale } from "@/lib/i18n";

function isCurrent(pathname: string, lang: Locale, path: string) {
  const href = localizeHref(lang, path);
  if (path === "/") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader({ lang }: { lang: Locale }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const copy = ui[lang];
  const items = [
    { label: copy.nav.home, path: "/" },
    { label: copy.nav.timeline, path: "/timeline" },
    { label: copy.nav.share, path: "/share-your-story" },
    { label: copy.nav.stories, path: "/stories" },
    { label: copy.story.team, path: "/about" },
    { label: copy.nav.research, path: "/research" },
  ];

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="archiveHeader notranslate" translate="no">
      <div className="archiveHeaderBar">
        <Link
          className="archiveLogo"
          href={localizeHref(lang, "/")}
          onClick={(event) => {
            setOpen(false);
            if (event.detail > 0) (event.currentTarget as HTMLElement).blur();
          }}
        >
          <Image src="/images/logo.png" alt={copy.siteName} width={64} height={64} priority />
        </Link>
        <button
          ref={toggleRef}
          type="button"
          className="archiveNavToggle"
          aria-expanded={open}
          aria-controls="primary-navigation"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="visuallyHidden">{open ? copy.menuClose : copy.menuOpen}</span>
          {open ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          )}
        </button>
        <div className="archiveHeaderTools">
          <LanguageSwitch lang={lang} onNavigate={() => setOpen(false)} />
        </div>
        <nav id="primary-navigation" className={open ? "archiveNav isOpen" : "archiveNav"} aria-label={copy.primaryNav}>
          {items.map((item) => {
            const href = localizeHref(lang, item.path);
            const current = isCurrent(pathname, lang, item.path);
            return (
              <Link
                key={item.path}
                href={href}
                prefetch={item.path === "/timeline" ? false : undefined}
                aria-current={current ? "page" : undefined}
                onClick={(event) => {
                  setOpen(false);
                  // Pointer clicks leave a sticky focus ring; keyboard activation keeps focus for a11y.
                  if (event.detail > 0) (event.currentTarget as HTMLElement).blur();
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
