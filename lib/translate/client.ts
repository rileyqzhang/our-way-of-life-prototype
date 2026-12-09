import { createClient, type SanityClient } from "@sanity/client";

export function translateReadClient(): SanityClient {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_READ_TOKEN?.trim() || process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId) throw new Error("NEXT_PUBLIC_SANITY_PROJECT_ID is missing.");
  if (!token) throw new Error("SANITY_API_READ_TOKEN or SANITY_API_WRITE_TOKEN is missing.");
  return createClient({
    projectId,
    dataset,
    apiVersion: "2024-10-01",
    token,
    useCdn: false,
    perspective: "raw",
  });
}

export function translateWriteClient(): SanityClient {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!projectId) throw new Error("NEXT_PUBLIC_SANITY_PROJECT_ID is missing.");
  if (!token) throw new Error("SANITY_API_WRITE_TOKEN is missing.");
  return createClient({
    projectId,
    dataset,
    apiVersion: "2024-10-01",
    token,
    useCdn: false,
    perspective: "raw",
  });
}

export function publishedId(id: string) {
  return id.startsWith("drafts.") ? id.slice("drafts.".length) : id;
}

export function draftId(id: string) {
  const published = publishedId(id);
  return `drafts.${published}`;
}
