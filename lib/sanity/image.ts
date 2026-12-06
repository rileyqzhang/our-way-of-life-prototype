import { createImageUrlBuilder, type SanityImageSource } from "@sanity/image-url";
import { dataset, projectId } from "@/lib/sanity/env";

const builder = projectId ? createImageUrlBuilder({ projectId, dataset }) : null;

export type SanityImageUrlOptions = {
  width?: number;
  height?: number;
};

export function sanityImageUrl(
  source: SanityImageSource | null | undefined,
  widthOrOptions: number | SanityImageUrlOptions = 1200,
) {
  if (!builder || !source) return "";
  const options = typeof widthOrOptions === "number" ? { width: widthOrOptions } : widthOrOptions;
  const width = options.width ?? 1200;
  try {
    let image = builder.image(source).width(width).auto("format");
    if (options.height) {
      // With hotspot/crop on the source, fit("crop") keeps the focal subject in frame.
      image = image.height(options.height).fit("crop");
    }
    return image.url();
  } catch {
    return "";
  }
}

export function hotspotObjectPosition(
  hotspot: { x?: number | null; y?: number | null } | null | undefined,
) {
  if (typeof hotspot?.x !== "number" || typeof hotspot?.y !== "number") return undefined;
  return `${(hotspot.x * 100).toFixed(2)}% ${(hotspot.y * 100).toFixed(2)}%`;
}
