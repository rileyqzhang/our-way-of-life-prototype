import { createReadStream, mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";

loadEnvConfig(process.cwd());

const BACKUP_DIR = "source-documents/collection-covers/backup";
const COVERS = [
  {
    slug: "latine",
    // Pre-baked 700×910 portrait so full LICENCIAS (L…IAS) fits the book window.
    file: "source-documents/collection-covers/latine-cover-portrait.jpg",
    hotspot: { x: 0.5, y: 0.55, height: 1, width: 1 },
    crop: { top: 0, bottom: 0, left: 0, right: 0 },
    alt: {
      en: "Community members marching behind a banner reading 'Licencias para todos'",
      es: "Miembros de la comunidad marchando detrás de una pancarta que dice 'Licencias para todos'",
      zh: "社区成员举着写有 “Licencias para todos” 的横幅游行",
    },
  },
  {
    slug: "africanAmerican",
    file: "_prototype/src/imports/collection-african-american.jpg",
    hotspot: { x: 0.5, y: 0.52, height: 0.7, width: 0.8 },
    crop: { top: 0, bottom: 0, left: 0.05, right: 0.05 },
    alt: {
      en: "Civil rights marchers carrying signs calling for integrated schools and equal rights",
      es: "Manifestantes por los derechos civiles con carteles que piden escuelas integradas e igualdad de derechos",
      zh: "民权游行者举着要求学校废除种族隔离和平等权利的标语",
    },
  },
  {
    slug: "chinese",
    file: "_prototype/src/imports/collection-chinese.jpg",
    hotspot: { x: 0.5, y: 0.48, height: 0.7, width: 0.8 },
    crop: { top: 0, bottom: 0, left: 0.05, right: 0.05 },
    alt: {
      en: "A busy street in Chinatown lined with shops and signs",
      es: "Una calle concurrida en el barrio chino, flanqueada de tiendas y letreros",
      zh: "唐人街一条商店与招牌林立的热闹街道",
    },
  },
] as const;

function client() {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("Sanity credentials are missing.");
  return createClient({
    projectId,
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production",
    apiVersion: "2024-10-01",
    token,
    useCdn: false,
  });
}

async function main() {
  const publish = process.argv.includes("--publish");
  const sanity = client();
  mkdirSync(BACKUP_DIR, { recursive: true });

  const docs = await sanity.fetch<any[]>(
    `*[_type == "collection" && slug.current in $slugs && !(_id in path("drafts.**"))]{
      _id, _type, _rev, "slug": slug.current, name, cover
    }`,
    { slugs: COVERS.map((item) => item.slug) },
  );
  writeFileSync(join(BACKUP_DIR, `covers-${new Date().toISOString().replace(/[:.]/g, "-")}.json`), `${JSON.stringify(docs, null, 2)}\n`);
  console.log(`backup\t${docs.length} docs → ${BACKUP_DIR}`);

  for (const cover of COVERS) {
    const published = docs.find((doc) => doc.slug === cover.slug);
    if (!published?._id) {
      console.log(`skip\t${cover.slug}\tno collection document`);
      continue;
    }

    const asset = await sanity.assets.upload("image", createReadStream(cover.file), {
      filename: `collection-cover-${cover.slug}-${basename(cover.file)}`,
    });

    const nextCover = {
      _type: "image",
      asset: { _type: "reference", _ref: asset._id },
      hotspot: cover.hotspot,
      crop: cover.crop,
      alt: cover.alt,
    };

    if (!publish) {
      const { _rev, ...rest } = published;
      await sanity.createOrReplace({ ...rest, _id: `drafts.${published._id}`, cover: nextCover });
      console.log(`drafted\t${cover.slug}\tdrafts.${published._id}\tasset ${asset._id}`);
      continue;
    }

    await sanity.patch(published._id).set({ cover: nextCover }).commit({ autoGenerateArrayKeys: true });
    console.log(`published\t${cover.slug}\t${published._id}\tasset ${asset._id}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
