import { readFileSync } from "node:fs";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";

loadEnvConfig(process.cwd());

type Lang = "en" | "es" | "zh";

function textValue(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value
      .filter((b) => b && typeof b === "object" && (b as any)._type === "block")
      .map((b: any) => (b.children || []).map((c: any) => c?.text || "").join(""))
      .join("\n")
      .trim();
  }
  return "";
}

function getByPath(obj: any, path: string): any {
  const parts = path.split(".");
  let cur: any = obj;
  for (const part of parts) {
    const m = part.match(/^(\w+)\[_key=="([^"]+)"\]$/);
    if (m) {
      const [, field, key] = m;
      const arr = cur?.[field];
      if (!Array.isArray(arr)) return undefined;
      cur = arr.find((i: any) => i?._key === key);
      continue;
    }
    cur = cur?.[part];
  }
  return cur;
}

async function main() {
  const doWrite = process.argv.includes("--write");
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  if (!projectId || !token) throw new Error("Sanity credentials missing");

  const browse = JSON.parse(readFileSync("source-documents/translations/export/browse-fields.json", "utf8"));
  const card = JSON.parse(readFileSync("source-documents/translations/card-fields.json", "utf8"));

  const client = createClient({ projectId, dataset, apiVersion: "2024-10-01", token, useCdn: false, perspective: "raw" });

  const desired = new Map<string, Map<string, Record<Lang, string>>>();
  for (const story of card.stories as any[]) {
    const docId = String(story.documentId);
    const keyMap = new Map<string, Record<Lang, string>>();
    for (const f of story.fields as any[]) keyMap.set(String(f.key), (f.translations || {}) as Record<Lang, string>);
    desired.set(docId, keyMap);
  }

  const storyMissing = new Map<string, Map<string, Lang[]>>();
  for (const story of browse.stories as any[]) {
    const docId = String(story.documentId);
    const keyMap = new Map<string, Lang[]>();
    for (const f of story.fields as any[]) {
      if (!["headline", "cardIntro", "location"].includes(f.key)) continue;
      keyMap.set(String(f.key), (f.missing || []) as Lang[]);
    }
    storyMissing.set(docId, keyMap);
  }

  const docs = await client.fetch<any[]>(`*[_id in $ids || _id in $drafts]{_id, participantCode, headline, cardIntro, location, segments, accessibility, description, heroTitleEnd, sections, name}`,
    { ids: [...desired.keys(), ...((card.site?.fields || []).map((f: any) => f.documentId))], drafts: [...desired.keys(), ...((card.site?.fields || []).map((f: any) => f.documentId))].map((id) => `drafts.${id}`) });

  const byId = new Map(docs.map((d) => [d._id, d]));
  const tx = client.transaction();
  let changed = 0;
  const counts: Record<Lang, number> = { en: 0, es: 0, zh: 0 };

  function applyDocPatch(baseId: string, patchPairs: [string, string][]) {
    for (const docId of [baseId, `drafts.${baseId}`]) {
      const doc = byId.get(docId);
      if (!doc) continue;
      const set: Record<string, string> = {};
      for (const [path, value] of patchPairs) {
        const current = textValue(getByPath(doc, path));
        if (!current) set[path] = value;
      }
      if (Object.keys(set).length) {
        tx.patch(docId, { set });
        changed += Object.keys(set).length;
      }
    }
  }

  for (const [docId, fields] of desired.entries()) {
    const missing = storyMissing.get(docId);
    if (!missing) continue;
    const patchPairs: [string, string][] = [];
    for (const [key, langs] of missing.entries()) {
      const t = fields.get(key) || {};
      for (const lang of langs) {
        const value = (t as any)[lang];
        if (!value) continue;
        patchPairs.push([`${key}.${lang}`, value]);
        counts[lang] += 1;
      }
    }
    applyDocPatch(docId, patchPairs);
  }

  // site fields
  const siteFields = card.site?.fields || [];
  for (const f of siteFields as any[]) {
    const baseId = String(f.documentId);
    const source = (browse.site.fields as any[]).find((x: any) => x.documentId === baseId && x.key === f.key);
    const missing = (source?.missing || []) as Lang[];
    const patchPairs: [string, string][] = [];
    for (const lang of missing) {
      const value = f.translations?.[lang];
      if (!value) continue;
      patchPairs.push([`${f.key}.${lang}`, value]);
      counts[lang] += 1;
    }
    applyDocPatch(baseId, patchPairs);
  }

  if (!doWrite) {
    console.log("Dry run.");
    console.log("Planned fields:", counts);
    console.log("Patch entries:", changed);
    return;
  }

  await tx.commit({ autoGenerateArrayKeys: true });
  console.log("Written to Sanity.");
  console.log("Fields attempted:", counts);
  console.log("Patch entries:", changed);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
