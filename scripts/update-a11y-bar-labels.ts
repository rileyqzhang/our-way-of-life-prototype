/**
 * Update homePage accessibility bar labels to the new Darken Screen / guide copy.
 *
 *   npx tsx scripts/update-a11y-bar-labels.ts           # dry run
 *   npx tsx scripts/update-a11y-bar-labels.ts --write   # backup + patch published + draft
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { homeDefaults } from "@/lib/content/home-defaults";
import { draftId, translateReadClient, translateWriteClient } from "@/lib/translate/client";

loadEnvConfig(process.cwd());

const write = process.argv.includes("--write");
const a = homeDefaults.accessibility;

function localeString(value: { en: string; es: string; zh: string }) {
  return { _type: "localeString" as const, en: value.en, es: value.es, zh: value.zh };
}

function localeText(value: { en: string; es: string; zh: string }) {
  return { _type: "localeText" as const, en: value.en, es: value.es, zh: value.zh };
}

type LocaleField = { en?: string; es?: string; zh?: string } | null | undefined;

function row(field: string, current: LocaleField, next: { en: string; es: string; zh: string }) {
  return {
    field,
    from: {
      en: current?.en || "(empty)",
      es: current?.es || "(empty)",
      zh: current?.zh || "(empty)",
    },
    to: next,
  };
}

async function main() {
  const client = translateReadClient();
  const docs = await client.fetch<
    {
      _id: string;
      accessibility?: {
        highContrast?: LocaleField;
        guideButton?: LocaleField;
        guideTitle?: LocaleField;
        guideIntro?: LocaleField;
        guideLinkNote?: LocaleField;
        guideCards?: unknown;
        guideItems?: unknown;
        guideLinks?: unknown;
      };
    }[]
  >(`*[_type=="homePage"]{_id, accessibility}`);

  const planned: {
    _id: string;
    changes: ReturnType<typeof row>[];
    setGuideCards: boolean;
    unsetLegacy: boolean;
  }[] = [];

  for (const doc of docs) {
    const cur = doc.accessibility || {};
    const changes = [
      row("accessibility.highContrast", cur.highContrast, a.highContrast),
      row("accessibility.guideButton", cur.guideButton, a.guideButton),
      row("accessibility.guideTitle", cur.guideTitle, a.guideTitle),
      row("accessibility.guideIntro", cur.guideIntro, a.guideIntro),
      row("accessibility.guideLinkNote", cur.guideLinkNote, a.guideLinkNote),
    ].filter((item) => item.from.en !== item.to.en || item.from.es !== item.to.es || item.from.zh !== item.to.zh);

    const setGuideCards = !Array.isArray(cur.guideCards) || cur.guideCards.length === 0;
    const unsetLegacy = Boolean(cur.guideItems || cur.guideLinks);
    if (changes.length || setGuideCards || unsetLegacy) {
      planned.push({ _id: doc._id, changes, setGuideCards, unsetLegacy });
    }
  }

  console.log(`Documents: ${docs.map((d) => d._id).join(", ") || "(none)"}`);
  console.log(`Would update: ${planned.length} doc(s)\n`);
  for (const plan of planned) {
    console.log(`### ${plan._id}`);
    for (const change of plan.changes) {
      console.log(`- ${change.field}`);
      console.log(`    en: ${change.from.en}  →  ${change.to.en}`);
      console.log(`    es: ${change.from.es}  →  ${change.to.es}`);
      console.log(`    zh: ${change.from.zh}  →  ${change.to.zh}`);
    }
    if (plan.setGuideCards) console.log("- accessibility.guideCards: (missing) → 2 cards from defaults");
    if (plan.unsetLegacy) console.log("- unset legacy accessibility.guideItems / guideLinks");
    console.log("");
  }

  if (!write) {
    console.log("Dry run only. Re-run with --write to backup and patch published + draft.");
    return;
  }

  const writeClient = translateWriteClient();
  const dir = path.join(process.cwd(), "source-documents/backups");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(dir, `homePage-a11y-labels-${stamp}.json`);
  writeFileSync(
    backupPath,
    `${JSON.stringify({ writtenAt: new Date().toISOString(), before: docs, planned }, null, 2)}\n`,
  );
  console.log(`Backup: ${backupPath}`);

  const patchPayload = {
    "accessibility.highContrast": localeString(a.highContrast),
    "accessibility.guideButton": localeString(a.guideButton),
    "accessibility.guideTitle": localeString(a.guideTitle),
    "accessibility.guideIntro": localeText(a.guideIntro),
    "accessibility.guideLinkNote": localeString(a.guideLinkNote),
    "accessibility.guideCards": a.guideCards.map((card, index) => ({
      _type: "guideCard",
      _key: `gc${index}`,
      title: localeString(card.title),
      body: localeText(card.body),
      linkLabel: localeString(card.linkLabel),
      url: card.url,
    })),
    "accessibility.guideClose": localeString(a.guideClose),
  };

  const ids = new Set<string>();
  for (const doc of docs) {
    ids.add(doc._id.startsWith("drafts.") ? doc._id.slice("drafts.".length) : doc._id);
  }

  for (const id of ids) {
    await writeClient.patch(id).set(patchPayload).unset(["accessibility.guideItems", "accessibility.guideLinks"]).commit();
    const draft = draftId(id);
    const draftDoc = await writeClient.getDocument(draft);
    if (draftDoc) {
      await writeClient.patch(draft).set(patchPayload).unset(["accessibility.guideItems", "accessibility.guideLinks"]).commit();
      console.log(`Updated ${id} + ${draft}`);
    } else {
      console.log(`Updated ${id} (no draft twin)`);
    }
  }

  const after = await client.fetch(
    `*[_type=="homePage"]{_id, accessibility{highContrast, guideButton, guideTitle, guideIntro, guideLinkNote, guideCards[]{title, linkLabel, url}, guideItems, guideLinks}}`,
  );
  console.log("\nAfter write:");
  console.log(JSON.stringify(after, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
