type StoryPhotoCreditProps = {
  label: string;
  credit: string;
  creditUrl?: string | null;
  licenseUrl?: string | null;
};

function parseCredit(credit: string) {
  const match = credit
    .trim()
    .match(/^(Photo|Foto|图片)\s*[:：]\s*(.+?),\s*(.+?),\s*(via Wikimedia Commons)\s*$/u);
  if (!match) return null;
  return { prefix: match[1], artist: match[2], license: match[3], via: match[4] };
}

export function StoryPhotoCredit({ label, credit, creditUrl, licenseUrl }: StoryPhotoCreditProps) {
  const parts = parseCredit(credit);
  const artistHref = creditUrl?.trim() || "";
  const licenseHref = licenseUrl?.trim() || "";

  return (
    <p className="storyHeroCredit">
      <span className="storyHeroCreditLabel">{label}</span>
      <span aria-hidden="true"> · </span>
      {parts && (artistHref || licenseHref) ? (
        <span>
          {`${parts.prefix}${parts.prefix === "图片" ? "：" : ": "}`}
          {artistHref ? (
            <a className="storyHeroCreditLink" href={artistHref} rel="noopener noreferrer" target="_blank">
              {parts.artist}
            </a>
          ) : (
            parts.artist
          )}
          {", "}
          {licenseHref ? (
            <a className="storyHeroCreditLink" href={licenseHref} rel="noopener noreferrer" target="_blank">
              {parts.license}
            </a>
          ) : (
            parts.license
          )}
          {`, ${parts.via}`}
        </span>
      ) : (
        <span>{credit}</span>
      )}
    </p>
  );
}
