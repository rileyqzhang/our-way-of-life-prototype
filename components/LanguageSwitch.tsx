"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ui } from "@/lib/content/copy";
import { locales, swapLocale, type Locale } from "@/lib/i18n";

const languageLabel: Record<Locale, string> = { en: "English", es: "Español", zh: "中文" };
const languageShort: Record<Locale, string> = { en: "EN", es: "ES", zh: "中文" };

function isTimelinePath(href: string) {
  return /^\/(en|es|zh)\/timeline(\/|$)/.test(href);
}

export function LanguageLinks({
  lang,
  pathname,
  onNavigate,
  query = "",
}: {
  lang: Locale;
  pathname: string;
  onNavigate?: () => void;
  query?: string;
}) {
  const copy = ui[lang];

  return (
    <div className="archiveLang" role="group" aria-label={copy.languageLabel}>
      {locales.map((locale) => {
        const href = swapLocale(pathname, locale);
        return (
          <Link
            key={locale}
            href={query ? `${href}?${query}` : href}
            hrefLang={locale}
            lang={locale}
            prefetch={isTimelinePath(href) ? false : undefined}
            aria-current={locale === lang ? "true" : undefined}
            onClick={(event) => {
              onNavigate?.();
              if (event.detail > 0) (event.currentTarget as HTMLElement).blur();
            }}
          >
            <span className="archiveLangFull">{languageLabel[locale]}</span>
            <span className="archiveLangShort">{languageShort[locale]}</span>
          </Link>
        );
      })}
    </div>
  );
}

function LanguageSwitchInner({ lang, pathname, onNavigate }: { lang: Locale; pathname: string; onNavigate?: () => void }) {
  const query = useSearchParams().toString();
  return <LanguageLinks lang={lang} pathname={pathname} onNavigate={onNavigate} query={query} />;
}

export function LanguageSwitch({ lang, onNavigate }: { lang: Locale; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <Suspense fallback={<LanguageLinks lang={lang} pathname={pathname} onNavigate={onNavigate} />}>
      <LanguageSwitchInner lang={lang} pathname={pathname} onNavigate={onNavigate} />
    </Suspense>
  );
}
