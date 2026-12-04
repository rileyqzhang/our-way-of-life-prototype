"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ui } from "@/lib/content/copy";
import { isLocale, localizeHref } from "@/lib/i18n";

export default function NotFound() {
  const pathname = usePathname() || "/en";
  const maybe = pathname.split("/").filter(Boolean)[0];
  const lang = isLocale(maybe) ? maybe : "en";
  const copy = ui[lang].notFound;

  return (
    <section className="pageHero">
      <div className="container">
        <h1 className="display">{copy.title}</h1>
        <p className="lede">{copy.body}</p>
        <p>
          <Link className="button" href={localizeHref(lang, "/")}>
            {copy.home}
          </Link>
        </p>
      </div>
    </section>
  );
}
