import { cache } from "react";
import { draftMode } from "next/headers";
import type { StoryBlock } from "@/lib/content/story-segments";
import type { LocalizedText } from "@/lib/timeline/types";
import { client, previewClient } from "@/lib/sanity/client";
import { isSanityConfigured } from "@/lib/sanity/env";
import { aboutPageQuery, teamMembersQuery } from "@/lib/sanity/queries";

export type TeamMember = {
  id: string;
  name: string;
  role: LocalizedText;
  isLead: boolean;
  websiteUrl?: string;
  websiteLabel: LocalizedText;
  bio: { en?: StoryBlock[] | null; es?: StoryBlock[] | null; zh?: StoryBlock[] | null };
  photo?: { src: string; width: number; height: number; alt: LocalizedText } | null;
};

export type AboutPageContent = {
  eyebrow: LocalizedText;
  title: LocalizedText;
};

const empty: LocalizedText = { en: "", es: "", zh: "" };

function locale(value: unknown): LocalizedText {
  if (!value || typeof value !== "object") return empty;
  const item = value as Partial<LocalizedText>;
  return { en: item.en || "", es: item.es || "", zh: item.zh || "" };
}

async function previewEnabled() {
  try {
    return (await draftMode()).isEnabled;
  } catch {
    return false;
  }
}

export const getAboutPage = cache(async (): Promise<AboutPageContent> => {
  const fallback: AboutPageContent = {
    eyebrow: { en: "Our Way of Life Archive", es: "Archivo Our Way of Life", zh: "我们的生活方式档案" },
    title: { en: "Our Team", es: "Nuestro equipo", zh: "我们的团队" },
  };
  if (!client || !isSanityConfigured()) return fallback;
  try {
    const active = (await previewEnabled()) ? previewClient() : client;
    if (!active) return fallback;
    const doc = await active.fetch<Record<string, unknown> | null>(aboutPageQuery);
    if (!doc) return fallback;
    const eyebrow = locale(doc.eyebrow);
    const title = locale(doc.title);
    return {
      eyebrow: eyebrow.en || eyebrow.es || eyebrow.zh ? eyebrow : fallback.eyebrow,
      title: title.en || title.es || title.zh ? title : fallback.title,
    };
  } catch (error) {
    console.error("Our Team page wording could not be loaded.", error);
    return fallback;
  }
});

export const getTeamMembers = cache(async (): Promise<TeamMember[]> => {
  if (!client || !isSanityConfigured()) return [];
  try {
    const active = (await previewEnabled()) ? previewClient() : client;
    if (!active) return [];
    const rows = await active.fetch<any[]>(teamMembersQuery);
    return (rows || []).map((row) => ({
      id: String(row._id),
      name: String(row.name || ""),
      role: locale(row.role),
      isLead: row.isLead === true,
      websiteUrl: typeof row.websiteUrl === "string" ? row.websiteUrl : undefined,
      websiteLabel: locale(row.websiteLabel),
      bio: row.bio || {},
      photo:
        row.photo?.src && row.photo?.dimensions?.width && row.photo?.dimensions?.height
          ? {
              src: String(row.photo.src),
              width: Number(row.photo.dimensions.width),
              height: Number(row.photo.dimensions.height),
              alt: locale(row.photo.alt),
            }
          : null,
    }));
  } catch (error) {
    console.error("Team members could not be loaded.", error);
    return [];
  }
});
