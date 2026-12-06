export type YoutubeEmbed = {
  embedUrl: string;
  videoId: string;
  isShort: boolean;
};

const YOUTUBE_HOSTS = new Set(["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"]);

/** Accept watch / youtu.be / shorts / embed links; strip list, start_radio, t, si, etc. */
export function parseYoutubeUrl(input: string): YoutubeEmbed | null {
  const raw = (input || "").trim();
  if (!raw) return null;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  const host = url.hostname.replace(/^www\./i, "").toLowerCase();
  let videoId = "";
  let isShort = false;

  if (host === "youtu.be") {
    videoId = url.pathname.split("/").filter(Boolean)[0] || "";
  } else if (YOUTUBE_HOSTS.has(host)) {
    const parts = url.pathname.split("/").filter(Boolean);
    const head = (parts[0] || "").toLowerCase();
    if (head === "shorts") {
      videoId = parts[1] || "";
      isShort = true;
    } else if (head === "embed" || head === "live" || head === "v" || head === "e") {
      videoId = parts[1] || "";
    } else if (head === "watch" || url.pathname === "/" || url.pathname === "/watch") {
      videoId = url.searchParams.get("v") || "";
    } else if (!head && url.searchParams.get("v")) {
      videoId = url.searchParams.get("v") || "";
    } else {
      return null;
    }
  } else {
    return null;
  }

  // Drop path junk after the id (for example /embed/abc123?… already handled; /embed/abc123/extra).
  videoId = videoId.split("?")[0]?.split("&")[0]?.trim() || "";
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;

  return {
    embedUrl: `https://www.youtube.com/embed/${videoId}`,
    videoId,
    isShort,
  };
}

export function youtubeEmbedUrl(input: string): string | null {
  return parseYoutubeUrl(input)?.embedUrl ?? null;
}
