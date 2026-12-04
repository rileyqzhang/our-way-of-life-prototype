import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { HistoryEvents } from "@/components/home/HistoryEvents";
import { SplashScreen } from "@/components/home/SplashScreen";
import { ArchiveVolumeBook } from "@/components/stories/ArchiveVolume";
import { VolumeLink } from "@/components/stories/VolumeLink";
import { ui } from "@/lib/content/copy";
import { getArchive } from "@/lib/content/get-content";
import { getHome } from "@/lib/content/home";
import { pick } from "@/lib/content/text";
import { localizeHref } from "@/lib/i18n";
import { readLang } from "@/lib/i18n/request";
import { volumeTransitionName } from "@/lib/viewTransition";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = await readLang(params);
  const archive = await getArchive();
  const home = archive.pages.find((page) => page.slug === "home");
  return { title: pick(home?.title, lang) || ui[lang].home.title, description: pick(home?.summary, lang) };
}

export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = await readLang(params);
  const copy = ui[lang];
  const [archive, home] = await Promise.all([getArchive(), getHome()]);
  const t = (value: Parameters<typeof pick>[0]) => pick(value, lang);
  const intro = t(home.heroIntro);
  const shareHref = localizeHref(lang, "/share-your-story");

  return (
    <div className="archive-home">
      <SplashScreen alt={copy.siteName} />
      <section className="home-hero home-container" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="home-eyebrow">
            <span /> {t(home.heroEyebrow)}
          </p>
          <h1 id="home-title">
            {t(home.heroTitleLead)}
            {lang === "zh" ? "" : " "}
            <em>{t(home.heroTitleAccent)}</em>
            {home.heroTitleEnd[lang]}
          </h1>
          {intro ? <p className="home-intro">{intro}</p> : <div className="home-intro" />}
          <div className="home-actions">
            <a href="#archive-shelf" className="home-button">
              {t(home.exploreLabel)} <span aria-hidden="true">↗</span>
            </a>
            <Link href={shareHref} className="home-button home-button-outline">
              {t(home.shareLabel)}
            </Link>
          </div>
        </div>
        <figure className="home-hero-photo">
          <div className="home-photo-mat">
            <Image
              src={home.photo.src}
              alt={t(home.photo.alt)}
              width={home.photo.width}
              height={home.photo.height}
              sizes="(max-width: 700px) calc(100vw - 70px), (max-width: 1000px) calc(50vw - 72px), 560px"
              priority
            />
          </div>
          <figcaption>
            <span>{t(home.photoCaptionLabel)}</span> {t(home.photoCaption)}
          </figcaption>
        </figure>
      </section>

      <section id="archive-shelf" className="home-volumes" aria-labelledby="volumes-title">
        <div className="home-container">
          <div className="home-section-heading">
            <div>
              <p className="home-eyebrow">{t(home.volumesEyebrow)}</p>
              <h2 id="volumes-title">{t(home.volumesTitle)}</h2>
            </div>
          </div>
          <div className="home-books">
            {archive.collections.map((collection) => (
              <div className="home-volume" key={collection.slug}>
                <VolumeLink
                  className="volume"
                  href={localizeHref(lang, `/stories/collections/${collection.slug}`)}
                  transitionName={volumeTransitionName(collection.slug)}
                >
                  <ArchiveVolumeBook collection={collection} cta={copy.stories.exploreVolume} lang={lang} />
                </VolumeLink>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="interactive-timeline" className="home-timeline" aria-labelledby="timeline-title">
        <div className="home-container home-history-preview">
          <div className="home-history-intro">
            <p className="home-eyebrow">{t(home.timelineEyebrow)}</p>
            <h2 id="timeline-title">{t(home.timelineTitle)}</h2>
            {home.timelineParagraphs.map((paragraph, index) =>
              t(paragraph) ? <p key={index}>{t(paragraph)}</p> : null,
            )}
            <Link className="home-text-link" href={localizeHref(lang, "/timeline")} prefetch={false}>
              {t(home.timelineLinkLabel)} <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div className="home-history-events">
            <p className="home-eyebrow">{t(home.timelinePreviewEyebrow)}</p>
            <HistoryEvents
              events={home.historyEvents.map((event) => ({
                period: t(event.period),
                title: t(event.title),
                description: t(event.description),
              }))}
            />
          </div>
        </div>
      </section>

      <section id="share-your-story" className="home-contribute" aria-labelledby="share-title">
        <div className="home-container">
          <div>
            <p className="home-eyebrow">{t(home.contributeEyebrow)}</p>
            <h2 id="share-title">{t(home.contributeTitle)}</h2>
            {t(home.contributeBody) ? <p>{t(home.contributeBody)}</p> : null}
          </div>
          <div className="home-contribute-action">
            <Link href={shareHref} className="home-button">
              {t(home.contributeButton)} <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>

      <section id="research-resources" className="home-research home-container" aria-labelledby="research-title">
        <div>
          <p className="home-eyebrow">{t(home.researchEyebrow)}</p>
          <h2 id="research-title">{t(home.researchTitle)}</h2>
          {t(home.researchBody) ? <p>{t(home.researchBody)}</p> : null}
        </div>
        <div className="home-resource-list">
          {home.resources.map((resource, index) => (
            <Link key={`${resource.path}-${index}`} href={localizeHref(lang, resource.path)}>
              <span className="resource-number">{String(index + 1).padStart(2, "0")}</span>
              <span>
                <strong>{t(resource.title)}</strong>
              </span>
              <span aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
