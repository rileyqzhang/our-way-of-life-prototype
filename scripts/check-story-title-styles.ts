/**
 * Structural check of all published story pages × 3 langs for segment title styling.
 * Usage: npx tsx scripts/check-story-title-styles.ts
 */
import { chromium } from "playwright-core";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@sanity/client";

loadEnvConfig(process.cwd());

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.STORY_CHECK_BASE || "http://localhost:3000";
const LANGS = ["en", "es", "zh"] as const;
const OPEN = /^["“«„‟]/;
const CLOSE = /["”»]$/;

async function main() {
  const client = createClient({
    projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID!.trim(),
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production",
    apiVersion: "2024-10-01",
    token: process.env.SANITY_API_READ_TOKEN?.trim() || process.env.SANITY_API_WRITE_TOKEN?.trim(),
    useCdn: false,
  });
  const stories = await client.fetch<{ participantCode: string; slug?: string }[]>(
    `*[_type=="story" && !(_id in path("drafts.**"))]{"participantCode": participantCode, "slug": slug.current} | order(participantCode asc)`,
  );

  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const problems: string[] = [];
  let pages = 0;
  let titles = 0;

  try {
    for (const story of stories) {
      const slug = (story.slug || story.participantCode || "").toLowerCase();
      for (const lang of LANGS) {
        const url = `${BASE}/${lang}/stories/${slug}`;
        pages += 1;
        try {
          const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
          if (!res || res.status() >= 400) {
            problems.push(`${story.participantCode} ${lang}: HTTP ${res?.status()}`);
            continue;
          }
          await page.waitForSelector(".storyStageCard, .storyMain, .storyColumns", { timeout: 15_000 }).catch(() => null);
          await page.waitForTimeout(400);

          const report = await page.evaluate(() => {
            const issues: string[] = [];
            const headings = [...document.querySelectorAll("h3.storyCardQuote")];
            const oldHeadings = document.querySelectorAll("h3.storyCardHeading").length;
            if (oldHeadings) issues.push(`${oldHeadings} leftover .storyCardHeading`);
            if (!headings.length) {
              const anySegment = document.querySelectorAll("[data-story-segment]").length;
              if (anySegment) issues.push(`segments=${anySegment} but no h3.storyCardQuote`);
            }
            for (const h of headings) {
              const mark = h.querySelector(":scope > .storyCardQuoteMark");
              if (!mark) issues.push(`missing .storyCardQuoteMark for "${(h.textContent || "").trim().slice(0, 40)}"`);
              const style = getComputedStyle(h);
              if (style.fontStyle !== "italic") issues.push(`not italic: "${(h.textContent || "").slice(0, 40)}"`);
              if (style.borderLeftWidth !== "3px") issues.push(`border-left ${style.borderLeftWidth}`);
              const text = (h.textContent || "").replace(/^\s*"\s*/, "").trim(); // ignore decorative mark char if present in textContent
              // textContent includes the decorative " mark as first character
              const visible = [...h.childNodes]
                .filter((n) => !(n instanceof HTMLElement && n.classList.contains("storyCardQuoteMark")))
                .map((n) => (n.textContent || "").trim())
                .join("")
                .trim();
              // Only flag fully wrapped titles (leading open + trailing close). Mid-string quotes are OK.
              if (/^["“«„‟]/.test(visible) && /["”»]$/.test(visible)) {
                issues.push(`title still wrapped in quotes: ${JSON.stringify(visible.slice(0, 60))}`);
              }
              // overlap check: quote box vs following body
              const article = h.closest("article");
              const body = article?.querySelector(".storyPortable, .storyFallback, .storyCardRule + div");
              if (body) {
                const hr = h.getBoundingClientRect();
                const br = body.getBoundingClientRect();
                if (hr.bottom > br.top + 2 && hr.top < br.bottom) {
                  // decorative mark may extend; check title text line box vs body
                  const titleTextTop = hr.top;
                  const titleTextBottom = hr.bottom;
                  // If the h3 content box substantially overlaps body text area
                  if (titleTextBottom > br.top + 8 && titleTextTop < br.top) {
                    /* mark overhang into rule is ok */
                  }
                  if (titleTextTop >= br.top && titleTextTop < br.bottom - 10) {
                    issues.push(`title overlaps body: ${JSON.stringify(visible.slice(0, 40))}`);
                  }
                }
              }
              // absolute children that aren't the mark (ProtectLiteral bug regression)
              const badAbs = [...h.querySelectorAll(":scope > span")].filter((el) => {
                if (el.classList.contains("storyCardQuoteMark")) return false;
                return getComputedStyle(el).position === "absolute";
              });
              if (badAbs.length) issues.push(`absolute non-mark span(s) under title: ${JSON.stringify(visible.slice(0, 40))}`);
            }
            return { count: headings.length, issues };
          });
          titles += report.count;
          for (const issue of report.issues) problems.push(`${story.participantCode} ${lang}: ${issue}`);
          process.stdout.write(".");
        } catch (error) {
          problems.push(`${story.participantCode} ${lang}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
  } finally {
    await browser.close();
  }

  console.log(`\nChecked ${pages} pages, ${titles} titles.`);
  if (problems.length) {
    console.log(`\nProblems (${problems.length}):`);
    for (const p of problems) console.log(`- ${p}`);
    process.exitCode = 1;
  } else {
    console.log("No problems found.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
