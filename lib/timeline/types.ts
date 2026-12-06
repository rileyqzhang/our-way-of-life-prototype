export type TimelineLanguage = "en" | "es" | "zh";

export type LocalizedText = Record<TimelineLanguage, string>;

export type TimelineParagraph = {
  type: "paragraph";
  text: LocalizedText;
  emphasis?: "caption";
};

export type TimelineParticipant = {
  type: "participant";
  code: string;
  href: string;
  avatar: string;
  title: LocalizedText;
  /** Internal story slug. Filled when content is prepared for the site. */
  slug?: string;
  imageAlt?: LocalizedText;
  caption?: LocalizedText;
};

export type TimelineVideo = {
  type: "video";
  src: string;
  title: string;
};

export type TimelineLink = {
  type: "link";
  href: string;
  image: string;
  imageAlt: string;
  title: LocalizedText;
  description: LocalizedText;
  domain: string;
};

export type TimelineBlock = TimelineParagraph | TimelineParticipant | TimelineVideo | TimelineLink;

/** Legacy JSON shape (block stream). Converted to TimelineStructuredEvent before render. */
export type TimelineEvent = {
  id: string;
  date: string;
  title: LocalizedText;
  blocks: TimelineBlock[];
};

export type TimelineMedia =
  | { type: "video"; src: string; title: string; caption?: LocalizedText }
  | { type: "image"; src: string; alt: LocalizedText; caption?: LocalizedText };

export type TimelineSource = {
  href: string;
  title: LocalizedText;
  description?: LocalizedText;
  domain?: string;
  image?: string;
  imageAlt?: string;
};

export type TimelineParticipantEntry = {
  code: string;
  /** Story slug when a matching story exists; omit for plain-text codes. */
  slug?: string;
  quote?: LocalizedText;
  narrative?: LocalizedText;
  /** From legacy JSON only; website prefers the linked story’s first photo. */
  legacyAvatar?: string;
};

export type TimelineStructuredEvent = {
  id: string;
  date: string;
  title: LocalizedText;
  displayOrder: number;
  intro?: LocalizedText;
  media: TimelineMedia[];
  sources: TimelineSource[];
  participants: TimelineParticipantEntry[];
};
