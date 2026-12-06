import type { Metadata } from "next";
import { Cormorant_Garamond, DM_Sans, Libre_Franklin, Noto_Serif_SC, Plus_Jakarta_Sans, Source_Serif_4 } from "next/font/google";
import { draftMode } from "next/headers";
import { VisualEditing } from "next-sanity";
import { AccessibilityBar } from "@/components/AccessibilityBar";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ArchiveTransitionDirection } from "@/components/stories/ArchiveTransitionDirection";
import { ui } from "@/lib/content/copy";
import { getSiteSettings } from "@/lib/content/get-content";
import { getHome } from "@/lib/content/home";
import { pick } from "@/lib/content/text";
import { locales } from "@/lib/i18n";
import { readLang } from "@/lib/i18n/request";
import { readingPreferencesScript } from "@/lib/reading-preferences";
import "../../globals.css";
import "../../home.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-dm-sans",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  variable: "--font-source-serif",
  display: "swap",
});

const libreFranklin = Libre_Franklin({
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-libre-franklin",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const notoSerifSC = Noto_Serif_SC({
  weight: ["400", "600"],
  variable: "--font-noto-sc",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = await readLang(params);
  const name = ui[lang].siteName;
  return {
    title: { default: name, template: `%s | ${name}` },
    description: ui[lang].siteDescription,
  };
}

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export default async function SiteLayout({
  children,
  params,
}: Readonly<{ children: React.ReactNode; params: Promise<{ lang: string }> }>) {
  const lang = await readLang(params);
  const [settings, home] = await Promise.all([getSiteSettings(), getHome()]);
  const draft = await draftMode();
  const access = home.accessibility;
  const accessCopy = {
    skipLink: pick(access.skipLink, lang),
    textSize: pick(access.textSize, lang),
    decreaseText: pick(access.decreaseText, lang),
    increaseText: pick(access.increaseText, lang),
    highContrast: pick(access.highContrast, lang),
    guideButton: pick(access.guideButton, lang),
    guideTitle: pick(access.guideTitle, lang),
    guideIntro: pick(access.guideIntro, lang),
    guideItems: access.guideItems.map((item) => pick(item, lang)).filter(Boolean),
    guideLinks: access.guideLinks.map((link) => ({ label: pick(link.label, lang) || link.url, url: link.url })),
    guideClose: pick(access.guideClose, lang),
  };

  return (
    <html
      lang={lang}
      className={[
        dmSans.variable,
        plusJakarta.variable,
        sourceSerif.variable,
        libreFranklin.variable,
        cormorant.variable,
        lang === "zh" ? notoSerifSC.variable : "",
      ]
        .filter(Boolean)
        .join(" ")}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: readingPreferencesScript }} />
      </head>
      <body>
        <AccessibilityBar copy={accessCopy} lang={lang} />
        <SiteHeader lang={lang} />
        <main id="main" tabIndex={-1}>{children}</main>
        <SiteFooter lang={lang} accessibilityUrl={settings.accessibilityUrl} />
        <ArchiveTransitionDirection />
        {draft.isEnabled ? <VisualEditing /> : null}
      </body>
    </html>
  );
}
