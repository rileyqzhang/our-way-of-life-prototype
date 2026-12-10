import Image from "next/image";
import Link from "next/link";
import { ui } from "@/lib/content/copy";
import { localizeHref, type Locale } from "@/lib/i18n";

export function SiteFooter({ lang }: { lang: Locale }) {
  const copy = ui[lang];

  return (
    <footer className="archiveFooter notranslate" translate="no">
      <div className="archiveFooterInner">
        <p className="archiveFooterCopy">{copy.story.rights}</p>
        <Link className="archiveLogo" href={localizeHref(lang, "/")}>
          <Image src="/images/logo.png" alt={copy.siteName} width={64} height={64} />
        </Link>
      </div>
    </footer>
  );
}
