/**
 * Apply old-site yellow headers → Sanity headline/overview + fill places.
 * Also strip outer quotes on all story headlines.
 *
 * Usage:
 *   npx tsx scripts/apply-story-headers.ts           # dry-run
 *   npx tsx scripts/apply-story-headers.ts --write   # write Sanity + review md
 */
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";

loadEnvConfig(process.cwd());

const WRITE = process.argv.includes("--write");
const HEADERS = path.join(process.cwd(), "source-documents/old-site-story-headers.json");
const REVIEW = path.join(process.cwd(), "source-documents/translations/headers-review.md");
const BELOW =
  /chronological|cronol[oó]gic|Below are|A continuaci[oó]n|These are (her|his|their) stories|Estas son (sus|her|his|their) stories/i;

type Lang = "en" | "es" | "zh";
type ScrapedLang = { headline: string; headlineHtml?: string; overviewParagraphs: string[] };
type ScrapedPerson = { code: string; languages: Partial<Record<"en" | "es", ScrapedLang>>; error?: string };

function key() {
  return randomBytes(6).toString("hex");
}

function stripOuterQuotes(text: string) {
  let t = text.replace(/\u00a0/g, " ").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  const pairs: [string, string][] = [
    ['"', '"'],
    ["“", "”"],
    ["„", "“"],
    ["«", "»"],
    ["「", "」"],
    ["『", "』"],
    ["'", "'"],
    ["‘", "’"],
  ];
  for (const [open, close] of pairs) {
    if (t.startsWith(open) && t.endsWith(close) && t.length > open.length + close.length) {
      return t.slice(open.length, t.length - close.length).trim();
    }
  }
  // unmatched leading curly/straight quote only
  if (/^["“"«]/.test(t) && !/[”"»]$/.test(t)) t = t.replace(/^["“"«]\s*/, "");
  return t.trim();
}

function stripCodeDigits(text: string) {
  return text.replace(/\b([A-Za-z]{4,5})\d+\b/g, "$1");
}

function cleanHeadline(raw: string) {
  let t = stripCodeDigits(stripOuterQuotes(raw));
  t = t.replace(/\bKuumba\s+,/g, "Kuumba,");
  return t.replace(/\s+/g, " ").trim();
}

function cleanOverview(paras: string[]) {
  return paras
    .map((p) =>
      stripCodeDigits(
        p
          .replace(/\u00a0/g, " ")
          .replace(/[\u200B-\u200D\uFEFF]/g, "")
          .replace(/\s+/g, " ")
          .trim(),
      ),
    )
    .filter((p) => p && !BELOW.test(p));
}

function blocks(paragraphs: string[]) {
  return paragraphs.filter(Boolean).map((text) => ({
    _type: "block" as const,
    _key: key(),
    style: "normal" as const,
    markDefs: [] as [],
    children: [{ _type: "span" as const, _key: key(), text, marks: [] as string[] }],
  }));
}

function localeText(en: string, es: string, zh: string) {
  return { _type: "localeText" as const, en, es, zh };
}

function localeBlock(en: string[], es: string[], zh: string[]) {
  return { _type: "localeBlock" as const, en: blocks(en), es: blocks(es), zh: blocks(zh) };
}

/** Machine translations — marked in headers-review.md. Source = old-site cleaned text. */
type Tx = { headline?: Partial<Record<Lang, string>>; overview?: Partial<Record<Lang, string[]>> };

const PLACES: Record<string, { en: string; es: string; zh: string }> = {
  AAWE: { en: "San Salvador, El Salvador → California", es: "San Salvador, El Salvador → California", zh: "萨尔瓦多圣萨尔瓦多 → 加利福尼亚州" },
  ALWE: { en: "Lima, Peru → California", es: "Lima, Perú → California", zh: "秘鲁利马 → 加利福尼亚州" },
  AMWE: { en: "Veracruz, Mexico → California", es: "Veracruz, México → California", zh: "墨西哥韦拉克鲁斯州 → 加利福尼亚州" },
  CRWE: { en: "Jalisco, Mexico → California", es: "Jalisco, México → California", zh: "墨西哥哈利斯科州 → 加利福尼亚州" },
  EBNJ: { en: "Puerto Rico → New Jersey", es: "Puerto Rico → Nueva Jersey", zh: "波多黎各 → 新泽西州" },
  EMWE: { en: "Michoacán, Mexico → California", es: "Michoacán, México → California", zh: "墨西哥米却肯州 → 加利福尼亚州" },
  EROWE: { en: "Mexico City, Mexico → California", es: "Ciudad de México, México → California", zh: "墨西哥墨西哥城 → 加利福尼亚州" },
  ERWE: { en: "Lima, Peru → California", es: "Lima, Perú → California", zh: "秘鲁利马 → 加利福尼亚州" },
  JMWE: { en: "Quetzaltenango, Guatemala → California", es: "Quetzaltenango, Guatemala → California", zh: "危地马拉克萨尔特南戈 → 加利福尼亚州" },
  LAWE: { en: "Jalisco, Mexico → California", es: "Jalisco, México → California", zh: "墨西哥哈利斯科州 → 加利福尼亚州" },
  MGNJ: { en: "Ecuador → New Jersey", es: "Ecuador → Nueva Jersey", zh: "厄瓜多尔 → 新泽西州" },
  MMWE: { en: "San Salvador, El Salvador → California", es: "San Salvador, El Salvador → California", zh: "萨尔瓦多圣萨尔瓦多 → 加利福尼亚州" },
  MVWE: { en: "Michoacán, Mexico → California", es: "Michoacán, México → California", zh: "墨西哥米却肯州 → 加利福尼亚州" },
  NCNJ: { en: "El Salvador → New Jersey", es: "El Salvador → Nueva Jersey", zh: "萨尔瓦多 → 新泽西州" },
  NRWE: { en: "Medellín, Colombia → California", es: "Medellín, Colombia → California", zh: "哥伦比亚麦德林 → 加利福尼亚州" },
  RHWE: { en: "Jalisco, Mexico → California", es: "Jalisco, México → California", zh: "墨西哥哈利斯科州 → 加利福尼亚州" },
};

async function main() {
  const scraped = JSON.parse(readFileSync(HEADERS, "utf8")) as { people: ScrapedPerson[]; scrapedAt?: string };
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("missing Sanity write credentials");

  const client = createClient({ projectId, dataset, apiVersion: "2024-10-01", token, useCdn: false, perspective: "raw" });

  type Doc = {
    _id: string;
    participantCode?: string;
    community?: string | null;
    headline?: Partial<Record<Lang, string>> | null;
    overview?: Partial<Record<Lang, unknown>> | null;
    location?: Partial<Record<Lang, string>> | null;
  };
  const docs = await client.fetch<Doc[]>(
    `*[_type=="story" && !(_id in path("drafts.**"))]{_id, participantCode, "community": community->slug.current, headline, overview, location}`,
  );
  const byCode = new Map(docs.map((d) => [(d.participantCode || "").toUpperCase(), d]));

  // Build cleaned sources from scrape
  const sources = new Map<string, Partial<Record<"en" | "es", { headline: string; overview: string[] }>>>();
  for (const person of scraped.people) {
    if (person.error) throw new Error(`${person.code}: ${person.error}`);
    const langs: Partial<Record<"en" | "es", { headline: string; overview: string[] }>> = {};
    for (const lang of ["en", "es"] as const) {
      const raw = person.languages[lang];
      if (!raw) continue;
      langs[lang] = { headline: cleanHeadline(raw.headline), overview: cleanOverview(raw.overviewParagraphs) };
    }
    sources.set(person.code.toUpperCase(), langs);
  }

  // Machine translations (do not print in chat).
  const translations = JSON.parse(
    readFileSync(path.join(process.cwd(), "scripts/_story-header-translations.json"), "utf8"),
  ) as Record<string, Tx>;

  // Prefer cleaned/merged overviews saved beside the scrape
  const cleanedPath = path.join(process.cwd(), "source-documents/old-site-story-headers-cleaned.json");
  const preferred = JSON.parse(readFileSync(cleanedPath, "utf8")) as Record<
    string,
    Partial<Record<"en" | "es", { headline: string; overview: string[] }>>
  >;
  for (const [code, langs] of Object.entries(preferred)) {
    sources.set(code.toUpperCase(), langs);
  }

  type Patch = {
    code: string;
    id: string;
    community: string;
    headline: { en: string; es: string; zh: string };
    overview: { en: string[]; es: string[]; zh: string[] };
    location?: { en: string; es: string; zh: string };
    machine: string[];
    quoteStripOnly?: boolean;
  };

  const patches: Patch[] = [];
  const reviewSections: string[] = [];

  // Latine + AA from old site
  for (const [code, source] of sources) {
    const doc = byCode.get(code);
    if (!doc) throw new Error(`Sanity missing ${code}`);
    if (doc.community === "chinese") throw new Error(`refusing Chinese edit via old-site for ${code}`);

    const tx = (translations as Record<string, Tx>)[code] || {};
    const enHl = source.en?.headline || tx.headline?.en || "";
    const esHl = source.es?.headline || tx.headline?.es || "";
    const zhHl = tx.headline?.zh || "";
    const enOv = source.en?.overview || tx.overview?.en || [];
    const esOv = source.es?.overview || tx.overview?.es || [];
    const zhOv = tx.overview?.zh || [];

    if (!enHl || !esHl || !zhHl) throw new Error(`${code} missing headline lang en=${!!enHl} es=${!!esHl} zh=${!!zhHl}`);
    if (!enOv.length || !esOv.length || !zhOv.length) {
      throw new Error(`${code} missing overview lang en=${enOv.length} es=${esOv.length} zh=${zhOv.length}`);
    }

    const machine: string[] = [];
    if (!source.en) machine.push("en");
    if (!source.es) machine.push("es");
    machine.push("zh"); // always machine for zh on these groups

    const place = PLACES[code];
    const location = place
      ? place
      : doc.location?.en && doc.location?.es && doc.location?.zh
        ? { en: doc.location.en, es: doc.location.es, zh: doc.location.zh }
        : doc.location?.en
          ? undefined
          : undefined;

    // Prefer existing complete location; fill gaps from PLACES
    let loc: { en: string; es: string; zh: string } | undefined;
    if (place) {
      loc = {
        en: doc.location?.en || place.en,
        es: doc.location?.es || place.es,
        zh: doc.location?.zh || place.zh,
      };
      if (!doc.location?.es || !doc.location?.zh) machine.push("location");
    } else if (doc.location?.en && doc.location?.es && doc.location?.zh) {
      loc = { en: doc.location.en, es: doc.location.es, zh: doc.location.zh };
    }

    patches.push({
      code,
      id: doc._id,
      community: doc.community || "?",
      headline: { en: enHl, es: esHl, zh: zhHl },
      overview: { en: enOv, es: esOv, zh: zhOv },
      location: loc,
      machine,
    });

    reviewSections.push(formatReview(code, doc.community || "?", { en: enHl, es: esHl, zh: zhHl }, { en: enOv, es: esOv, zh: zhOv }, machine, loc));
  }

  // Chinese + any other: strip outer quotes on headlines only; keep overview
  for (const doc of docs) {
    const code = (doc.participantCode || "").toUpperCase();
    if (sources.has(code)) continue;
    const hl = {
      en: doc.headline?.en ? stripOuterQuotes(doc.headline.en) : "",
      es: doc.headline?.es ? stripOuterQuotes(doc.headline.es) : "",
      zh: doc.headline?.zh ? stripOuterQuotes(doc.headline.zh) : "",
    };
    const changed =
      hl.en !== (doc.headline?.en || "") || hl.es !== (doc.headline?.es || "") || hl.zh !== (doc.headline?.zh || "");
    if (!changed) continue;

    function blockPlain(blocks: unknown): string[] {
      if (!Array.isArray(blocks)) return [];
      return (blocks as { _type?: string; children?: { text?: string }[] }[])
        .filter((b) => b?._type === "block")
        .map((b) => (b.children || []).map((c) => c.text || "").join(""))
        .filter(Boolean);
    }

    patches.push({
      code,
      id: doc._id,
      community: doc.community || "?",
      headline: hl,
      overview: {
        en: blockPlain(doc.overview?.en),
        es: blockPlain(doc.overview?.es),
        zh: blockPlain(doc.overview?.zh),
      },
      location:
        doc.location?.en && doc.location?.es && doc.location?.zh
          ? { en: doc.location.en, es: doc.location.es, zh: doc.location.zh }
          : undefined,
      machine: [],
      quoteStripOnly: true,
    });
  }

  const md = [
    "# Story headers review",
    "",
    `Generated ${new Date().toISOString()} from old-site scrape ${scraped.scrapedAt || ""}.`,
    "",
    "Rules applied:",
    "- Latine + African American: headline/overview from old-site yellow header (typos kept; code digits like HSNJ6→HSNJ removed).",
    "- Outer quotation marks stripped from headlines (site styles quotes).",
    "- Overview paragraph breaks preserved.",
    "- Languages missing on the old site are **machine translations** (marked below). Inconsistent prior translations were replaced.",
    "- Chinese group: headlines only had outer quotes stripped; overview unchanged.",
    "- Places: Spanish/Chinese filled where missing.",
    "",
    ...reviewSections,
  ].join("\n");

  console.log(`Patches: ${patches.length} (old-site ${sources.size}, quote-strip extras ${patches.filter((p) => p.quoteStripOnly).length})`);
  for (const p of patches) {
    console.log(
      `${p.code}\t${p.community}\t${p.quoteStripOnly ? "quotes" : "full"}\tmachine=[${p.machine.join(",")}]\thl=${p.headline.en.slice(0, 50)}…`,
    );
  }

  if (!WRITE) {
    console.log("\nDry run — pass --write to update Sanity and headers-review.md");
    return;
  }

  writeFileSync(REVIEW, md);
  console.log(`Wrote ${path.relative(process.cwd(), REVIEW)}`);

  for (const p of patches) {
    const set: Record<string, unknown> = {
      headline: localeText(p.headline.en, p.headline.es, p.headline.zh),
    };
    if (!p.quoteStripOnly) {
      set.overview = localeBlock(p.overview.en, p.overview.es, p.overview.zh);
    }
    if (p.location && !p.quoteStripOnly) {
      set.location = localeText(p.location.en, p.location.es, p.location.zh);
    }
    // quote-strip-only still updates headline
    await client.patch(p.id).set(set).commit({ autoGenerateArrayKeys: false });
    console.log(`wrote ${p.code}`);
  }
  console.log("Done.");
}

function formatReview(
  code: string,
  community: string,
  hl: Record<Lang, string>,
  ov: Record<Lang, string[]>,
  machine: string[],
  loc?: { en: string; es: string; zh: string },
) {
  const lines = [`## ${code} (${community})`, "", `Machine-translated fields: ${machine.join(", ") || "(none — old-site / quote-strip only)"}`, ""];
  for (const lang of ["en", "es", "zh"] as Lang[]) {
    const tag = machine.includes(lang) ? " *(machine)*" : machine.includes("zh") && lang === "zh" ? " *(machine)*" : "";
    lines.push(`### Headline ${lang}${tag}`, "", hl[lang], "");
    lines.push(`### Overview ${lang}${tag}`, "");
    for (const para of ov[lang]) lines.push(para, "");
  }
  if (loc) {
    lines.push("### Location", "");
    lines.push(`- en: ${loc.en}`);
    lines.push(`- es: ${loc.es}${machine.includes("location") ? " *(machine/fill)*" : ""}`);
    lines.push(`- zh: ${loc.zh}${machine.includes("location") ? " *(machine/fill)*" : ""}`);
    lines.push("");
  }
  return lines.join("\n");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
