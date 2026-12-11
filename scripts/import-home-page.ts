import { createReadStream } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient, type SanityClient } from "@sanity/client";
import { homeDefaults } from "@/lib/content/home-defaults";
import type { LocalizedHomeTitle } from "@/lib/content/home-title";
import type { LocalizedText } from "@/lib/timeline/types";

loadEnvConfig(process.cwd());

const PHOTO = "_prototype/src/imports/SENJ6_1620154170.png";
const DISSERTATION_HEADING = { en: "Supporting Document: Dissertation", es: "Documento de apoyo: Tesis", zh: "支持文件：学位论文" };

function words(value: LocalizedText) {
  return { _type: "localeString", ...value };
}

function prose(value: LocalizedText) {
  return { _type: "localeText", ...value };
}

function keyed<T>(items: T[], prefix: string, map: (item: T) => Record<string, unknown>) {
  return items.map((item, index) => ({ _key: `${prefix}${index}`, ...map(item) }));
}

async function replaceBoth(client: SanityClient, doc: { _id: string; _type: string }) {
  await client.createOrReplace(doc);
  const draftId = `drafts.${doc._id}`;
  if (await client.getDocument(draftId)) await client.createOrReplace({ ...doc, _id: draftId });
}

async function patchBoth(client: SanityClient, id: string, set: Record<string, unknown>) {
  for (const target of [id, `drafts.${id}`]) {
    if (await client.getDocument(target)) await client.patch(target).set(set).commit();
  }
}

async function main() {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("SANITY_API_WRITE_TOKEN is missing. Nothing was written.");
  const client = createClient({ projectId, dataset, apiVersion: "2024-10-01", token, useCdn: false, perspective: "raw" });

  const photo = await client.assets.upload("image", createReadStream(path.join(process.cwd(), PHOTO)), {
    filename: "home-community-participation.png",
  });

  const d = homeDefaults;
  const a = d.accessibility;
  const home = {
    _id: "homePage",
    _type: "homePage",
    heroEyebrow: words(d.heroEyebrow),
    heroTitle: { _type: "localeHighlightTitle", ...(d.heroTitle as LocalizedHomeTitle) },
    exploreLabel: words(d.exploreLabel),
    shareLabel: words(d.shareLabel),
    photo: { _type: "image", asset: { _type: "reference", _ref: photo._id }, alt: words(d.photo.alt) },
    photoCaptionLabel: words(d.photoCaptionLabel),
    photoCaption: words(d.photoCaption),
    volumesEyebrow: words(d.volumesEyebrow),
    volumesTitle: words(d.volumesTitle),
    timelineEyebrow: words(d.timelineEyebrow),
    timelineTitle: words(d.timelineTitle),
    timelineParagraphs: keyed(d.timelineParagraphs, "tp", prose),
    timelineLinkLabel: words(d.timelineLinkLabel),
    timelinePreviewEyebrow: words(d.timelinePreviewEyebrow),
    historyEvents: keyed(d.historyEvents, "ev", (event) => ({
      _type: "historyEvent",
      period: words(event.period),
      title: words(event.title),
      description: prose(event.description),
    })),
    contributeEyebrow: words(d.contributeEyebrow),
    contributeTitle: words(d.contributeTitle),
    contributeBody: prose(d.contributeBody),
    contributeButton: words(d.contributeButton),
    researchEyebrow: words(d.researchEyebrow),
    researchTitle: words(d.researchTitle),
    researchBody: prose(d.researchBody),
    resources: keyed(d.resources, "rs", (resource) => ({ _type: "homeResource", title: words(resource.title), path: resource.path })),
    accessibility: {
      _type: "object",
      skipLink: words(a.skipLink),
      textSize: words(a.textSize),
      decreaseText: words(a.decreaseText),
      increaseText: words(a.increaseText),
      highContrast: words(a.highContrast),
      guideButton: words(a.guideButton),
      guideTitle: words(a.guideTitle),
      guideIntro: prose(a.guideIntro),
      guideCards: keyed(a.guideCards, "gc", (card) => ({
        _type: "guideCard",
        title: words(card.title),
        body: prose(card.body),
        linkLabel: words(card.linkLabel),
        url: card.url,
      })),
      guideLinkNote: words(a.guideLinkNote),
      guideClose: words(a.guideClose),
    },
  };

  await replaceBoth(client, home);
  await patchBoth(client, "researchPublicationsPage", { dissertationHeading: words(DISSERTATION_HEADING) });

  const written = await client.fetch(
    `{ "home": *[_id == "homePage"][0]{ heroTitle, "events": count(historyEvents), "photo": photo.asset->{ url, "size": metadata.dimensions } },
       "dissertation": *[_id == "researchPublicationsPage"][0].dissertationHeading }`,
  );
  console.log(JSON.stringify(written, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Import failed.");
  process.exit(1);
});
