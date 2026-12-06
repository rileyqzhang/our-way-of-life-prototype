import { isQuotation } from "@/lib/timeline/card-content";
import { canonicalParticipantSlug, normalizeParticipantCode } from "@/lib/migration/participant-code";
import type {
  LocalizedText,
  TimelineEvent,
  TimelineMedia,
  TimelineParticipantEntry,
  TimelineSource,
  TimelineStructuredEvent,
} from "@/lib/timeline/types";

export type TimelineUncertainty = {
  eventId: string;
  date: string;
  titleEn: string;
  kind: string;
  note: string;
  enPreview: string;
};

const emptyLocale = (): LocalizedText => ({ en: "", es: "", zh: "" });

function hasLocale(value: LocalizedText | undefined) {
  return Boolean(value && (value.en.trim() || value.es.trim() || value.zh.trim()));
}

function joinLocale(parts: LocalizedText[]) {
  const join = (lang: keyof LocalizedText) =>
    parts
      .map((part) => part[lang].trim())
      .filter(Boolean)
      .join("\n\n");
  return { en: join("en"), es: join("es"), zh: join("zh") };
}

function preview(value: string, limit = 100) {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= limit) return text;
  return `${text.slice(0, limit).trimEnd()}…`;
}

function markdownLink(text: LocalizedText): { title: LocalizedText; href: string } | null {
  const match = text.en.trim().match(/^\[([^\]]+)\]\((https?:[^)\s]+)\)$/i);
  if (!match) return null;
  const href = match[2];
  const titleFrom = (value: string) => {
    const local = value.trim().match(/^\[([^\]]+)\]\((https?:[^)\s]+)\)$/i);
    return local?.[1] || match[1];
  };
  return {
    href,
    title: {
      en: match[1],
      es: titleFrom(text.es) || match[1],
      zh: titleFrom(text.zh) || match[1],
    },
  };
}

type OpenParticipant = {
  code: string;
  slug?: string;
  legacyAvatar?: string;
  quoteParts: LocalizedText[];
  narrativeParts: LocalizedText[];
  rawCode: string;
};

function flushParticipant(open: OpenParticipant | null): TimelineParticipantEntry | null {
  if (!open) return null;
  const quote = open.quoteParts.length ? joinLocale(open.quoteParts) : undefined;
  const narrative = open.narrativeParts.length ? joinLocale(open.narrativeParts) : undefined;
  return {
    code: open.code,
    slug: open.slug,
    legacyAvatar: open.legacyAvatar,
    quote: quote && hasLocale(quote) ? quote : undefined,
    narrative: narrative && hasLocale(narrative) ? narrative : undefined,
  };
}

/**
 * Convert a legacy block-ordered timeline event into the structured shape.
 * Media and sources are collected wherever they appeared, then rendered before participants.
 */
export function structuredFromBlocks(
  event: TimelineEvent,
  displayOrder: number,
  storySlugByCode: Map<string, string> = new Map(),
): { structured: TimelineStructuredEvent; uncertainties: TimelineUncertainty[] } {
  const introParts: LocalizedText[] = [];
  const pendingCaptions: LocalizedText[] = [];
  const media: TimelineMedia[] = [];
  const sources: TimelineSource[] = [];
  const participants: TimelineParticipantEntry[] = [];
  const uncertainties: TimelineUncertainty[] = [];
  let open: OpenParticipant | null = null;

  const base = {
    eventId: event.id,
    date: event.date,
    titleEn: event.title.en,
  };

  const pushUncertainty = (kind: string, note: string, enPreview: string) => {
    uncertainties.push({ ...base, kind, note, enPreview: preview(enPreview) });
  };

  /** Attach pending caption paragraphs to the last media item (under the video/photo). */
  const attachCaptionsToLastMedia = () => {
    if (!pendingCaptions.length || !media.length) return false;
    const caption = joinLocale(pendingCaptions);
    pendingCaptions.length = 0;
    if (!hasLocale(caption)) return true;
    const last = media[media.length - 1];
    const existing = last.caption;
    last.caption = existing && hasLocale(existing) ? joinLocale([existing, caption]) : caption;
    return true;
  };

  const attributeUnauthoredQuotedIntro = (sourceTitle: LocalizedText) => {
    for (let index = introParts.length - 1; index >= 0; index -= 1) {
      const part = introParts[index];
      if (!isQuotation(part.en)) continue;
      // Already attributed with an em dash line.
      if (/\n\n[—–]\s*\S/.test(part.en) || /^[—–]\s*\S/m.test(part.en.split("\n\n").at(-1) || "")) return;
      introParts[index] = {
        en: `${part.en.trim()}\n\n— ${sourceTitle.en.trim()}`,
        es: `${(part.es.trim() || part.en).trim()}\n\n— ${(sourceTitle.es || sourceTitle.en).trim()}`,
        zh: `${(part.zh.trim() || part.en).trim()}\n\n— ${(sourceTitle.zh || sourceTitle.en).trim()}`,
      };
      return;
    }
  };

  for (const block of event.blocks) {
    if (block.type === "paragraph") {
      if (block.emphasis === "caption") {
        pendingCaptions.push(block.text);
        continue;
      }

      const link = markdownLink(block.text);
      if (link && !open) {
        // Prefer attaching stray captions to prior media; otherwise drop from intro.
        if (pendingCaptions.length && !attachCaptionsToLastMedia()) {
          pendingCaptions.length = 0;
        }
        attributeUnauthoredQuotedIntro(link.title);
        sources.push({ href: link.href, title: link.title });
        continue;
      }
      if (link && open) {
        pushUncertainty(
          "markdown-link-inside-participant",
          "Markdown link found after a participant started; treated as a source (shown before participants).",
          block.text.en,
        );
        sources.push({ href: link.href, title: link.title });
        continue;
      }

      if (open) {
        if (pendingCaptions.length && !attachCaptionsToLastMedia()) {
          pendingCaptions.length = 0;
        }
        if (!open.quoteParts.length && isQuotation(block.text.en)) {
          open.quoteParts.push(block.text);
        } else {
          if (!open.quoteParts.length && !open.narrativeParts.length && !isQuotation(block.text.en)) {
            pushUncertainty(
              "participant-body-without-quote",
              "First paragraph after this participant is not a quotation; stored as narrative (no separate quote).",
              block.text.en,
            );
          }
          open.narrativeParts.push(block.text);
        }
        continue;
      }

      if (pendingCaptions.length && !attachCaptionsToLastMedia()) {
        pendingCaptions.length = 0;
      }
      introParts.push(block.text);
      continue;
    }

    if (block.type === "video") {
      const caption = pendingCaptions.length ? joinLocale(pendingCaptions) : undefined;
      pendingCaptions.length = 0;
      media.push({
        type: "video",
        src: block.src,
        title: block.title,
        caption: caption && hasLocale(caption) ? caption : undefined,
      });
      continue;
    }

    if (block.type === "link") {
      if (pendingCaptions.length && !attachCaptionsToLastMedia()) {
        pendingCaptions.length = 0;
      }
      attributeUnauthoredQuotedIntro(block.title);
      sources.push({
        href: block.href,
        title: block.title,
        description: hasLocale(block.description) ? block.description : undefined,
        domain: block.domain || undefined,
        image: block.image || undefined,
        imageAlt: block.imageAlt || undefined,
      });
      continue;
    }

    if (pendingCaptions.length && !attachCaptionsToLastMedia()) {
      pendingCaptions.length = 0;
    }
    const flushed = flushParticipant(open);
    if (flushed) participants.push(flushed);

    const rawCode = block.code.trim() || block.title.en.split("|")[0]?.trim() || "";
    const code = normalizeParticipantCode(rawCode) || rawCode;
    const slugKey = canonicalParticipantSlug(rawCode || code);
    const storySlug = storySlugByCode.get(slugKey) || (block.slug && storySlugByCode.has(block.slug) ? block.slug : undefined);
    open = {
      code,
      rawCode,
      slug: storySlug,
      legacyAvatar: block.avatar || undefined,
      quoteParts: [],
      narrativeParts: [],
    };
    if (!storySlug) {
      pushUncertainty(
        "story-missing",
        `No published story found for code ${code}; code kept as plain text (not a link).`,
        code,
      );
    }
  }

  if (pendingCaptions.length && !attachCaptionsToLastMedia()) {
    pendingCaptions.length = 0;
  }
  const last = flushParticipant(open);
  if (last) participants.push(last);

  // Quoted intros with no attribution from a following source link.
  for (const part of introParts) {
    if (!isQuotation(part.en)) continue;
    if (/[—–]\s*\S/.test(part.en)) continue;
    pushUncertainty(
      "quoted-intro-source-unknown",
      "Quoted intro kept without a clear source attribution.",
      part.en,
    );
  }

  const intro = introParts.length ? joinLocale(introParts) : emptyLocale();
  const structured: TimelineStructuredEvent = {
    id: event.id,
    date: event.date,
    title: event.title,
    displayOrder,
    intro: hasLocale(intro) ? intro : undefined,
    media,
    sources,
    participants,
  };

  return { structured, uncertainties };
}

export function ensureStructuredEvent(
  event: TimelineStructuredEvent | (TimelineEvent & { displayOrder?: number }),
): TimelineStructuredEvent {
  const candidate = event as TimelineStructuredEvent & Partial<TimelineEvent> & { displayOrder?: number };
  const hasStructuredFields =
    Boolean(candidate.intro && hasLocale(candidate.intro)) ||
    Boolean(candidate.media?.length) ||
    Boolean(candidate.sources?.length) ||
    Boolean(candidate.participants?.length);

  if (hasStructuredFields || (!candidate.blocks?.length && (candidate.media || candidate.sources || candidate.participants))) {
    return {
      id: candidate.id,
      date: candidate.date,
      title: candidate.title,
      displayOrder: candidate.displayOrder ?? 0,
      intro: candidate.intro,
      media: candidate.media || [],
      sources: candidate.sources || [],
      participants: candidate.participants || [],
    };
  }

  if (candidate.blocks?.length) {
    return structuredFromBlocks(candidate as TimelineEvent, candidate.displayOrder ?? 0).structured;
  }

  return {
    id: candidate.id,
    date: candidate.date,
    title: candidate.title,
    displayOrder: candidate.displayOrder ?? 0,
    media: [],
    sources: [],
    participants: [],
  };
}
