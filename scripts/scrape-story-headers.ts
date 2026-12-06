/**
 * Scrape old-site yellow story headers (headline + overview) for Latine + AA.
 * Dry-run by default: prints summary. Pass --write to save JSON.
 *
 * Usage: npx tsx scripts/scrape-story-headers.ts [--write] [slug...]
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";

loadEnvConfig(process.cwd());

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SITE = "https://www.ourwayoflifearchive.com";
const PAGE_TIMEOUT_MS = 60_000;
const INVENTORY = path.join(process.cwd(), "source-documents/old-site-inventory.json");
const OUTPUT = path.join(process.cwd(), "source-documents/old-site-story-headers.json");
const BELOW_RE =
  /^(Below are .+ stories in chronological order\.?|A continuación[, ]?estan? sus historias en orden cronológico\.?|A continuación[, ]?están los cuentos de .+ en or.?den cronológica\.?|Estas son sus historias en orden cronológico\.?)$/i;

type Lang = "en" | "es";
type HeaderLang = {
  headline: string;
  headlineHtml: string;
  overviewParagraphs: string[];
  overviewHtml: string[];
};
type Scraped = {
  code: string;
  url: string;
  languages: Partial<Record<Lang, HeaderLang>>;
  rawText: string;
  error?: string;
};

function codeKey(code: string) {
  return code.replace(/\d+$/, "").toUpperCase();
}

function detectLang(text: string): Lang {
  const t = text.toLowerCase();
  const esHits = (t.match(/\b(el|la|los|las|de|en|que|con|para|por|una|uno|nació|años|comunidad|después|también|está|están|son|sus|historia)\b/gi) || []).length;
  const enHits = (t.match(/\b(the|and|was|were|born|she|he|her|his|their|community|years|with|from|that|this|have|has)\b/gi) || []).length;
  return esHits > enHits ? "es" : "en";
}

function normalizeSpace(text: string) {
  return text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function plainEqual(a: string, b: string) {
  const clean = (s: string) =>
    normalizeSpace(s)
      .replace(/[“”«»]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/\s+/g, " ")
      .toLowerCase();
  return clean(a) === clean(b);
}

function blockPlain(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  const parts: string[] = [];
  for (const block of blocks as { children?: { text?: string }[]; _type?: string }[]) {
    if (!block || block._type !== "block") continue;
    parts.push((block.children || []).map((c) => c.text || "").join(""));
  }
  return parts.join("\n\n").trim();
}

async function withPage<T>(browser: Browser, url: string, read: (page: Page) => Promise<T>): Promise<T> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript("window.__name = (fn) => fn;");
  let timer: NodeJS.Timeout | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Timed out after 60s: ${url}`)), PAGE_TIMEOUT_MS);
    });
    return await Promise.race([
      (async () => {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
        await page.waitForSelector(".post-content, .text-component, [class*=post-content]", { timeout: 20_000 }).catch(() => null);
        await page.waitForTimeout(1500);
        return read(page);
      })(),
      timeout,
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    await page.close();
  }
}

function parseHeaderFromPage(page: Page) {
  return page.evaluate((belowSource) => {
    const BELOW = new RegExp(belowSource, "i");
    const yellows = [...document.querySelectorAll("div")].filter((el) => {
      const style = el.getAttribute("style") || "";
      if (/background-color:\s*var\(--secondary-color\)/i.test(style)) return true;
      return getComputedStyle(el).backgroundColor === "rgb(201, 135, 28)";
    });
    // Prefer the first substantial yellow block (intro), skip short story-title yellows later on page
    const yellow =
      yellows.find((el) => ((el as HTMLElement).innerText || "").replace(/\s+/g, " ").trim().length > 120) || yellows[0];
    if (!yellow) return { error: "no yellow header block", rawText: "", versions: [] as never[] };

    const root = yellow.querySelector(".post-content, .text-component, [class*=post-content]") || yellow;
    const rawText = ((yellow as HTMLElement).innerText || "").replace(/\u00a0/g, " ").trim();

    // Walk child nodes of the main <p> (or root), splitting on <br> into line units.
    const container = root.querySelector("p") || root;
    type Unit = { kind: "headline" | "text" | "blank"; text: string; html: string; hasStrong: boolean };
    const units: Unit[] = [];
    let buf: Node[] = [];

    const flush = () => {
      if (!buf.length) {
        units.push({ kind: "blank", text: "", html: "", hasStrong: false });
        return;
      }
      const wrap = document.createElement("div");
      for (const node of buf) wrap.appendChild(node.cloneNode(true));
      const text = (wrap.innerText || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
      const html = wrap.innerHTML;
      const hasStrong = !!wrap.querySelector("strong, b");
      const strongText = [...wrap.querySelectorAll("strong, b")]
        .map((el) => (el.textContent || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join(" ");
      // Headline unit: mostly a strong quote
      const isHeadline =
        hasStrong &&
        strongText.length >= 20 &&
        (text === strongText || text.length - strongText.length < 8 || /^["“"']/.test(strongText));
      if (!text) units.push({ kind: "blank", text: "", html: "", hasStrong: false });
      else if (isHeadline) units.push({ kind: "headline", text: strongText || text, html, hasStrong: true });
      else units.push({ kind: "text", text, html, hasStrong });
      buf = [];
    };

    const children = [...container.childNodes];
    for (const node of children) {
      if (node.nodeName === "BR") {
        flush();
        continue;
      }
      buf.push(node);
    }
    flush();

    // Group into language versions: each starts at a headline
    const versions: { headline: string; headlineHtml: string; overviewParagraphs: string[]; overviewHtml: string[] }[] = [];
    let current: (typeof versions)[number] | null = null;
    for (const unit of units) {
      if (unit.kind === "blank") continue;
      if (unit.kind === "headline") {
        current = { headline: unit.text, headlineHtml: unit.html, overviewParagraphs: [], overviewHtml: [] };
        versions.push(current);
        continue;
      }
      if (BELOW.test(unit.text)) continue; // drop chronological line
      if (!current) {
        // stray text before first headline — treat as overview of a synthetic empty headline
        current = { headline: "", headlineHtml: "", overviewParagraphs: [], overviewHtml: [] };
        versions.push(current);
      }
      if (BELOW.test(unit.text.trim())) continue;
      current.overviewParagraphs.push(unit.text);
      current.overviewHtml.push(unit.html);
    }

    return { rawText, versions, error: versions.length ? undefined : "parsed zero versions" };
  }, BELOW_RE.source);
}

async function scrapeOne(browser: Browser, code: string, url: string): Promise<Scraped> {
  try {
    const parsed = await withPage(browser, url, parseHeaderFromPage);
    const languages: Scraped["languages"] = {};
    for (const version of parsed.versions || []) {
      const sample = `${version.headline} ${version.overviewParagraphs.join(" ")}`;
      const lang = detectLang(sample);
      // Prefer first occurrence per language; if duplicate, keep longer overview
      const existing = languages[lang];
      if (
        !existing ||
        version.overviewParagraphs.join(" ").length > existing.overviewParagraphs.join(" ").length
      ) {
        languages[lang] = {
          headline: version.headline,
          headlineHtml: version.headlineHtml,
          overviewParagraphs: version.overviewParagraphs.filter((p) => !BELOW_RE.test(p.trim())),
          overviewHtml: version.overviewHtml,
        };
      }
    }
    return { code, url, languages, rawText: parsed.rawText || "", error: parsed.error };
  } catch (error) {
    return { code, url, languages: {}, rawText: "", error: error instanceof Error ? error.message : String(error) };
  }
}

function diffBrief(oldText: string, sanityText: string) {
  if (!oldText && !sanityText) return "both empty";
  if (!oldText) return "old-site missing";
  if (!sanityText) return "Sanity missing";
  if (plainEqual(oldText, sanityText)) return "same";
  const a = normalizeSpace(oldText);
  const b = normalizeSpace(sanityText);
  if (a.includes(b) || b.includes(a)) return "one contains the other (length/trim)";
  // first differing window
  const max = Math.min(a.length, b.length);
  let i = 0;
  while (i < max && a[i].toLowerCase() === b[i].toLowerCase()) i += 1;
  return `differ near char ${i}: old="…${a.slice(Math.max(0, i - 20), i + 40)}…" vs sanity="…${b.slice(Math.max(0, i - 20), i + 40)}…"`;
}

function headlineSameMeaning(en: string, es: string, zh: string) {
  // Heuristic: flag when a language is empty while others exist, or when lengths diverge wildly
  // and shared token overlap is low. Manual review list — not perfect translation check.
  const present = [
    ["en", en],
    ["es", es],
    ["zh", zh],
  ].filter(([, t]) => normalizeSpace(t).length > 0) as [string, string][];
  if (present.length < 2) return { ok: true as const, note: "fewer than 2 languages" };

  // Strip quotes for comparison of "same sentence"
  const strip = (s: string) =>
    normalizeSpace(s)
      .replace(/^["“"']+|["”"']+$/g, "")
      .replace(/[“”«»"']/g, "");

  // Known mismatch patterns: if ES/ZH clearly talk about different topics than EN
  // Use rough length ratio and whether they share a translated "shape" via quote structure
  const texts = Object.fromEntries(present.map(([l, t]) => [l, strip(t)]));
  const lengths = present.map(([, t]) => strip(t).length);
  const minL = Math.min(...lengths);
  const maxL = Math.max(...lengths);
  const ratio = maxL / Math.max(minL, 1);

  // If one language is more than 2.2x another, likely different content (or heavy expansion)
  const lengthFlag = ratio > 2.2;

  // Check for obvious different openings / topics using first 40 chars similarity via shared words
  const words = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3);
  const sets = present.map(([, t]) => new Set(words(strip(t))));
  // Cross-language lexical overlap is expected to be low for en/es/zh; instead look for
  // cases where Sanity historically put a different quote (we'll compare against old-site too).
  return { ok: !lengthFlag, note: lengthFlag ? `length ratio ${ratio.toFixed(2)}` : "length ok", texts, sets: sets.map((s) => s.size) };
}

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes("--write");
  const only = args.filter((a) => !a.startsWith("--")).map((s) => s.toLowerCase());

  const inventory = JSON.parse(readFileSync(INVENTORY, "utf8")) as {
    cards: { code: string; storyUrl: string }[];
  };

  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_READ_TOKEN?.trim() || process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId || !token) throw new Error("missing Sanity credentials");
  const client = createClient({ projectId, dataset, apiVersion: "2024-10-01", token, useCdn: false, perspective: "published" });

  type StoryDoc = {
    _id: string;
    participantCode?: string;
    slug?: string;
    community?: string | null;
    headline?: { en?: string; es?: string; zh?: string } | null;
    overview?: { en?: unknown; es?: unknown; zh?: unknown } | null;
    location?: { en?: string; es?: string; zh?: string } | null;
  };

  const stories = await client.fetch<StoryDoc[]>(
    `*[_type=="story" && !(_id in path("drafts.**"))]{_id, participantCode, "slug": slug.current, "community": community->slug.current, headline, overview, location} | order(participantCode asc)`,
  );

  const targets = inventory.cards
    .map((card) => ({ code: codeKey(card.code), url: card.storyUrl, slug: (card.storyUrl.split("/").pop() || "").toLowerCase() }))
    .filter((t) => !only.length || only.includes(t.slug) || only.includes(t.code.toLowerCase()));

  console.log(`Scraping ${targets.length} old-site story headers (one page at a time, 60s timeout)…`);
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const scraped: Scraped[] = [];
  try {
    for (const target of targets) {
      let row = await scrapeOne(browser, target.code, target.url);
      if (row.error) {
        console.log(`  ${target.code}: retry after fail (${row.error.slice(0, 80)})`);
        await new Promise((r) => setTimeout(r, 2000));
        row = await scrapeOne(browser, target.code, target.url);
      }
      scraped.push(row);
      const langs = Object.keys(row.languages).join(",") || "none";
      console.log(
        `  ${target.code}: ${row.error ? `FAIL ${row.error}` : `ok [${langs}] hl=${(row.languages.en?.headline || row.languages.es?.headline || "").slice(0, 40)}`}`,
      );
    }
  } finally {
    await browser.close();
  }

  const byCode = new Map(scraped.map((s) => [s.code, s]));
  const sanityByCode = new Map(stories.map((s) => [codeKey(s.participantCode || s.slug || ""), s]));

  // Comparison table for Latine + AA (inventory cards)
  type Row = {
    code: string;
    community: string;
    inSanity: boolean;
    headlineMatch: string;
    overviewMatch: string;
    detail: string;
    oldLangs: string;
    sanityHeadline: { en: boolean; es: boolean; zh: boolean };
    sanityOverview: { en: boolean; es: boolean; zh: boolean };
  };
  const compareRows: Row[] = [];
  for (const target of targets) {
    const old = byCode.get(target.code);
    const sanity = sanityByCode.get(target.code);
    const oldLangs = old ? Object.keys(old.languages).sort().join(",") : "";
    const hlParts: string[] = [];
    const ovParts: string[] = [];
    const details: string[] = [];
    for (const lang of ["en", "es"] as Lang[]) {
      const o = old?.languages[lang];
      const sh = sanity?.headline?.[lang] || "";
      const so = blockPlain(sanity?.overview?.[lang]);
      const oh = o?.headline || "";
      const oo = (o?.overviewParagraphs || []).join("\n\n");
      if (!oh && !sh && !oo && !so) continue;
      const hd = diffBrief(oh, sh);
      const od = diffBrief(oo, so);
      hlParts.push(`${lang}:${hd === "same" ? "✓" : hd === "Sanity missing" ? "Sanity∅" : hd === "old-site missing" ? "old∅" : "≠"}`);
      ovParts.push(`${lang}:${od === "same" ? "✓" : od === "Sanity missing" ? "Sanity∅" : od === "old-site missing" ? "old∅" : "≠"}`);
      if (hd !== "same" && hd !== "both empty") details.push(`headline.${lang}: ${hd}`);
      if (od !== "same" && od !== "both empty") details.push(`overview.${lang}: ${od}`);
    }
    // Chinese never on old site for these groups
    if (sanity?.headline?.zh || blockPlain(sanity?.overview?.zh)) {
      details.push("zh present in Sanity only (expected)");
    }
    compareRows.push({
      code: target.code,
      community: sanity?.community || "?",
      inSanity: Boolean(sanity),
      headlineMatch: hlParts.join(" ") || "—",
      overviewMatch: ovParts.join(" ") || "—",
      detail: details.join(" | ") || "aligned",
      oldLangs,
      sanityHeadline: { en: Boolean(sanity?.headline?.en), es: Boolean(sanity?.headline?.es), zh: Boolean(sanity?.headline?.zh) },
      sanityOverview: {
        en: Boolean(blockPlain(sanity?.overview?.en)),
        es: Boolean(blockPlain(sanity?.overview?.es)),
        zh: Boolean(blockPlain(sanity?.overview?.zh)),
      },
    });
  }

  // All 34 stories: headline translation consistency
  type Mismatch = {
    code: string;
    community: string;
    en: string;
    es: string;
    zh: string;
    reason: string;
  };
  const mismatches: Mismatch[] = [];
  for (const story of stories) {
    const code = codeKey(story.participantCode || story.slug || "");
    const en = story.headline?.en || "";
    const es = story.headline?.es || "";
    const zh = story.headline?.zh || "";
    const present = [en, es, zh].filter((t) => normalizeSpace(t).length > 0);
    if (present.length < 2) continue;

    // Stronger check: compare against old-site when available for en/es meaning;
    // flag when ES or ZH is clearly a different quotation than EN (different semantic content).
    // Approach: if old-site has en+es and they match each other as translations of same quote,
    // compare Sanity es/zh to those. Otherwise use length + check if zh/es look like overview paragraphs.
    const reasons: string[] = [];
    const old = byCode.get(code);
    if (old?.languages.en?.headline && old?.languages.es?.headline) {
      // Old site bilingual: Sanity languages should match old-site counterparts
      if (en && old.languages.en.headline && !plainEqual(en, old.languages.en.headline)) {
        // not necessarily mismatch across languages
      }
    }

    // Detect when ES/ZH are not translations of EN:
    // 1) Missing one of the three when others exist (note only)
    // 2) Length ratio extreme
    // 3) ES/ZH text equals a different known quote from another language of another field
    // 4) Manual patterns: if es/zh don't share punctuation/quote structure similarly
    const strip = (s: string) =>
      normalizeSpace(s)
        .replace(/^["“"']+|["”"']+$/g, "");
    const lens = { en: strip(en).length, es: strip(es).length, zh: strip(zh).length };
    if (en && es && Math.max(lens.en, lens.es) / Math.max(Math.min(lens.en, lens.es), 1) > 2.5) {
      reasons.push(`en/es length ratio ${(Math.max(lens.en, lens.es) / Math.max(Math.min(lens.en, lens.es), 1)).toFixed(2)}`);
    }
    if (en && zh && Math.max(lens.en, lens.zh) / Math.max(Math.min(lens.en, lens.zh), 1) > 2.5) {
      reasons.push(`en/zh length ratio ${(Math.max(lens.en, lens.zh) / Math.max(Math.min(lens.en, lens.zh), 1)).toFixed(2)}`);
    }
    if (es && zh && Math.max(lens.es, lens.zh) / Math.max(Math.min(lens.es, lens.zh), 1) > 2.5) {
      reasons.push(`es/zh length ratio ${(Math.max(lens.es, lens.zh) / Math.max(Math.min(lens.es, lens.zh), 1)).toFixed(2)}`);
    }

    // If ES text plainEquals EN (untranslated copy) 
    if (en && es && plainEqual(en, es)) reasons.push("es identical to en (untranslated)");
    if (en && zh && plainEqual(en, zh)) reasons.push("zh identical to en (untranslated)");

    // If overview-like (mentions birth year / "was born" / "nació" / "出生") in headline — wrong field
    const overviewish = (s: string) => /\b(was born|nació|出生于|grew up|creció|生于)\b/i.test(s);
    if (overviewish(en) || overviewish(es) || overviewish(zh)) reasons.push("headline looks like overview/bio");

    // Cross-check: if old-site en headline exists and Sanity es matches old-site es but Sanity zh matches something else
    // For MLNJ-style: Sanity es/zh are a different sentence than en
    if (old?.languages.en?.headline && en && plainEqual(en, old.languages.en.headline)) {
      if (es && old.languages.es?.headline && !plainEqual(es, old.languages.es.headline)) {
        // es differs from old — fine for AA without old es
      }
      if (es && !old.languages.es?.headline) {
        // Sanity has es translation of something — check if it aligns in length with en
      }
    }

    // Semantic mismatch heuristic using translation of first clause length + keyword families
    // Better approach for this project: if Sanity es does not match old-site es (when present)
    // AND Sanity es does not look like a translation of Sanity en (shared meaning via old site),
    // flag it. Also always flag when zh/es are much longer bio-like texts.

    // Check if es/zh appear to be a DIFFERENT quote by comparing to EN via old-site bilingual pairs
    if (en && es) {
      const oldEn = old?.languages.en?.headline || "";
      const oldEs = old?.languages.es?.headline || "";
      if (oldEn && oldEs && plainEqual(en, oldEn) && !plainEqual(es, oldEs) && !plainEqual(es, en)) {
        // Sanity ES doesn't match old-site ES translation of same quote
        if (!plainEqual(es, oldEs)) reasons.push("es ≠ old-site es (for same person)");
      }
      // When no old es: if Sanity es is a completely different quote from what EN says
      // Detect by checking whether es equals some OTHER person's content — skip
    }

    // Flag when zh exists and differs in structure from en significantly (user cited MLNJ)
    // We'll do a second pass: print all headlines for human review when any reason OR when
    // languages don't share the same "quote-ness"
    if (reasons.length) {
      mismatches.push({
        code,
        community: story.community || "?",
        en: strip(en).slice(0, 160),
        es: strip(es).slice(0, 160),
        zh: strip(zh).slice(0, 160),
        reason: reasons.join("; "),
      });
    }
  }

  // Additional pass: for every story with 2+ headline langs, check if es/zh are translations
  // by seeing if they match the OLD-SITE headline for that language when available;
  // otherwise include stories where Sanity headline.es/zh equal a different field (cardIntro etc) — skip
  // Explicit MLNJ-style: compare meaning via whether Spanish/Chinese mention different proper nouns
  const allHeadlineReview: {
    code: string;
    community: string;
    en: string;
    es: string;
    zh: string;
    verdict: string;
  }[] = [];

  for (const story of stories) {
    const code = codeKey(story.participantCode || story.slug || "");
    const en = normalizeSpace(story.headline?.en || "");
    const es = normalizeSpace(story.headline?.es || "");
    const zh = normalizeSpace(story.headline?.zh || "");
    if (![en, es, zh].filter(Boolean).length) continue;
    const old = byCode.get(code);
    const notes: string[] = [];
    if (!en) notes.push("missing en");
    if (!es) notes.push("missing es");
    if (!zh) notes.push("missing zh");

    if (old?.languages.en?.headline && en && !plainEqual(en, old.languages.en.headline)) {
      notes.push("en ≠ old-site");
    }
    if (old?.languages.es?.headline && es && !plainEqual(es, old.languages.es.headline)) {
      notes.push("es ≠ old-site");
    }
    if (old?.languages.en?.headline && old?.languages.es?.headline) {
      // bilingual old site defines the pair; Sanity zh should translate that meaning
      if (en && es && plainEqual(en, old.languages.en.headline) && plainEqual(es, old.languages.es.headline)) {
        // en+es aligned with old; zh should be translation of en — length check only
        if (zh && Math.max(en.length, zh.length) / Math.max(Math.min(en.length, zh.length), 1) > 2.8) {
          notes.push("zh length suggests different sentence");
        }
      }
    }

    // Detect swapped / alternate quote: if es looks like translation of a DIFFERENT english sentence
    // Common failure: zh/es are a second quotation from the person's stories
    if (en && es) {
      // Extract key content words from en (length > 4)
      const enWords = en
        .toLowerCase()
        .replace(/[^\p{L}\s]/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length > 4);
      // Spanish cognates / loanwords that should appear if same meaning
      // Too weak — instead flag when BOTH es and zh exist and en exists but es/zh share meaning with each other
      // while diverging from en in length AND old-site only has en
      if (old?.languages.en && !old.languages.es && es && zh) {
        const ratioEs = Math.max(en.length, es.length) / Math.max(Math.min(en.length, es.length), 1);
        const ratioZh = Math.max(en.length, zh.length) / Math.max(Math.min(en.length, zh.length), 1);
        // If es≈zh length but both differ a lot from en, they may be alt quote
        if (ratioEs > 1.8 && ratioZh > 1.8) notes.push("es/zh may be alternate quote vs en");
      }
      void enWords;
    }

    const verdict = notes.length ? notes.join("; ") : "ok / needs human check for translation fidelity";
    allHeadlineReview.push({
      code,
      community: story.community || "?",
      en: en.slice(0, 120),
      es: es.slice(0, 120),
      zh: zh.slice(0, 120),
      verdict,
    });
  }

  const payload = {
    scrapedAt: new Date().toISOString(),
    source: SITE,
    note: "Yellow header = first div with background-color:var(--secondary-color). Bilingual pages stack ES then EN in that block (not Google Translate). Chronological closing line removed.",
    people: scraped,
    compare: compareRows,
    headlineReview: allHeadlineReview,
    headlineMismatchCandidates: mismatches,
  };

  const dryOut = "/tmp/old-site-story-headers.json";
  writeFileSync(dryOut, JSON.stringify(payload, null, 2));
  console.log(`\nSaved scrape payload to ${dryOut}`);
  if (write) {
    writeFileSync(OUTPUT, JSON.stringify(payload, null, 2));
    console.log(`Wrote ${path.relative(process.cwd(), OUTPUT)}`);
  } else {
    console.log("Dry run — not writing source-documents/old-site-story-headers.json (pass --write after confirm).");
  }

  // Print comparison table
  console.log("\n=== COMPARE (Latine + AA vs Sanity) ===");
  console.log(["code", "community", "inSanity", "oldLangs", "headline", "overview", "detail"].join("\t"));
  for (const row of compareRows) {
    console.log(
      [row.code, row.community, row.inSanity, row.oldLangs, row.headlineMatch, row.overviewMatch, row.detail.slice(0, 200)].join("\t"),
    );
  }

  console.log("\n=== HEADLINE TRANSLATION REVIEW (all published stories) ===");
  for (const row of allHeadlineReview) {
    console.log(`\n${row.code} [${row.community}] ${row.verdict}`);
    console.log(`  en: ${row.en || "—"}`);
    console.log(`  es: ${row.es || "—"}`);
    console.log(`  zh: ${row.zh || "—"}`);
  }

  console.log(`\nScraped ${scraped.length}; compare ${compareRows.length}; stories ${stories.length}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
