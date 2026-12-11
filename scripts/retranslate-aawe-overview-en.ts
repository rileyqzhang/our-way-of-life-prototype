/**
 * Force re-translate story-aawe overview.en from overview.es (pronoun consistency fix).
 *
 *   npx tsx scripts/retranslate-aawe-overview-en.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { countOpeningTags } from "@/lib/translate/batch";
import { nextMetaAfterSuccess } from "@/lib/translate/detect";
import { blocksToTagged, taggedToBlocks } from "@/lib/translate/portable-text";
import { createGeminiProvider } from "@/lib/translate/providers/gemini";
import { writeTranslationSets } from "@/lib/translate/run";
import { translateReadClient } from "@/lib/translate/client";
import type { TranslationMeta } from "@/lib/translate/types";

loadEnvConfig(process.cwd());

async function main() {
  const client = translateReadClient();
  const id = "story-aawe";
  const doc = await client.getDocument(id);
  if (!doc) throw new Error(`Document not found: ${id}`);

  const overview = (doc as { overview?: Record<string, unknown> }).overview;
  if (!overview || typeof overview !== "object") throw new Error("overview missing");
  const sourceValue = overview.es;
  if (!Array.isArray(sourceValue) || !sourceValue.length) throw new Error("overview.es empty");

  const dir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(dir, `retranslate-aawe-overview-en-${stamp}.json`);
  writeFileSync(backupPath, `${JSON.stringify({ writtenAt: new Date().toISOString(), document: doc }, null, 2)}\n`);
  console.log(`Backup: ${backupPath}`);

  const { tagged, passthrough, tagCounts } = blocksToTagged(sourceValue);
  const key = "overview::en";
  const provider = createGeminiProvider();
  const response = await provider.translateBatch({
    sourceLang: "es",
    targetLang: "en",
    fields: [{ key, kind: "tagged", text: tagged }],
  });
  const raw = response.translations[key];
  if (typeof raw !== "string") throw new Error("Missing overview::en in provider response");

  const sourceParas = countOpeningTags(tagged, "p");
  const outParas = countOpeningTags(raw, "p");
  if (sourceParas !== outParas) {
    throw new Error(`Paragraph count mismatch: expected ${sourceParas}, got ${outParas}`);
  }
  const decoded = taggedToBlocks(raw, passthrough, tagCounts);
  if (!decoded.ok) throw new Error(decoded.error);
  if (decoded.blocks.length !== sourceValue.length) {
    throw new Error(`Block count mismatch: expected ${sourceValue.length}, got ${decoded.blocks.length}`);
  }

  const meta = nextMetaAfterSuccess({
    meta: (overview.i18n as TranslationMeta) || {},
    sourceValue,
    targetLang: "en",
    translatedValue: decoded.blocks,
  });

  const synced = await writeTranslationSets({
    publishedId: id,
    sets: {
      "overview.en": decoded.blocks,
      "overview.i18n": meta,
    },
  });

  const plain = decoded.blocks
    .map((block) => {
      if (!block || typeof block !== "object") return "";
      const row = block as { _type?: string; children?: { text?: string }[] };
      if (row._type !== "block") return "";
      return (row.children || []).map((child) => child.text || "").join("");
    })
    .filter(Boolean)
    .join(" ");

  console.log(`Draft synced: ${synced.draftSynced}`);
  console.log("\nNew overview.en (plain preview):");
  console.log(plain.replace(/\s+/g, " ").trim().slice(0, 600));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
