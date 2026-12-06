import { defineQuery } from "next-sanity";

export const archiveQuery = defineQuery(`{
  "collections": *[_type == "collection" && defined(slug.current)] | order(displayOrder asc) {
    "slug": slug.current,
    name,
    description,
    displayOrder,
    cover {
      asset,
      alt
    }
  },
  "collectionPage": *[_id == "collectionPage"][0] {
    backLabel,
    eyebrow,
    titleSuffix
  },
  "timeline": *[_type == "timelineEvent"] | order(displayOrder asc) {
    "id": slug.current,
    date,
    title,
    displayOrder,
    intro,
    media[] {
      _type,
      _key,
      src,
      videoTitle,
      image,
      legacySrc,
      alt,
      caption
    },
    sources[] {
      _type,
      _key,
      externalHref,
      title,
      description,
      domain,
      linkImage,
      legacySrc,
      imageAlt
    },
    participants[] {
      _type,
      _key,
      code,
      quote,
      narrative,
      "storySlug": story->slug.current,
      "participantCode": coalesce(code, story->participantCode)
    },
    // Legacy block stream — used only until structured migration is published.
    blocks[] {
      _type,
      _key,
      text,
      emphasis,
      participantCode,
      externalHref,
      legacySrc,
      image,
      imageAlt,
      caption,
      title,
      "storySlug": story->slug.current,
      description,
      domain,
      linkImage,
      src,
      videoTitle
    }
  },
  "stories": *[_type == "story"] | order(participantCode asc) {
    "slug": slug.current,
    participantCode,
    "communitySlug": community->slug.current,
    title,
    overview,
    body,
    article,
    location,
    externalHref,
    published,
    photographs[] {
      _key,
      image,
      legacySrc,
      alt,
      credit,
      creditUrl,
      licenseUrl,
      caption,
      source,
      usagePermission
    },
    headline,
    cardIntro,
    "hasSegments": count(segments) > 0,
    relatedEvents[]->{
      "id": slug.current,
      date,
      title
    }
  },
  "pages": *[_type == "page"] {
    "slug": slug.current,
    title,
    summary,
    body
  },
  "settings": *[_id == "siteSettings"][0] {
    siteName,
    contactEmail,
    accessibilityUrl,
    navigation[] {
      _key,
      label,
      path
    }
  }
}`);

export const storyBySlugQuery = defineQuery(`*[_type == "story" && slug.current == $slug][0]{
  "slug": slug.current,
  participantCode,
  title,
  location,
  body,
  article,
  overview,
  "collectionSlug": community->slug.current,
  "collectionName": community->name,
  photographs[] {
    _key,
    image,
    legacySrc,
    alt,
    credit,
    creditUrl,
    licenseUrl,
    source
  },
  headline,
  cardIntro,
  segments[] {
    _key,
    quote,
    isQuote,
    shortTitle,
    body {
      "en": en[] { ..., _type == "storyImage" => { "src": asset->url, "width": asset->metadata.dimensions.width, "height": asset->metadata.dimensions.height } },
      "es": es[] { ..., _type == "storyImage" => { "src": asset->url, "width": asset->metadata.dimensions.width, "height": asset->metadata.dimensions.height } },
      "zh": zh[] { ..., _type == "storyImage" => { "src": asset->url, "width": asset->metadata.dimensions.width, "height": asset->metadata.dimensions.height } }
    },
    lifeStage
  },
  "wording": *[_id == "storyPage"][0] { toldInEnglish, toldInSpanish, toldInChinese, translateSameLangPrompt, translateHelp }
}`);

export const aboutPageQuery = defineQuery(`*[_id == "aboutPage"][0]{ eyebrow, title }`);

export const teamMembersQuery = defineQuery(`*[_type == "teamMember"] | order(isLead desc, displayOrder asc) {
  _id,
  name,
  role,
  isLead,
  displayOrder,
  websiteUrl,
  websiteLabel,
  bio,
  photo{ asset, alt, "dimensions": asset->metadata.dimensions{ width, height }, "src": asset->url }
}`);

export const storySlugQuery = defineQuery(`*[_type == "story" && defined(slug.current)].slug.current`);

export const siteSettingsQuery = defineQuery(`*[_id == "siteSettings"][0] {
  siteName,
  contactEmail,
  accessibilityUrl,
  navigation[] { _key, label, path }
}`);

export const homePageQuery = defineQuery(`*[_id == "homePage"][0]{
  ...,
  photo{ asset, alt, "dimensions": asset->metadata.dimensions{ width, height } }
}`);

export const researchQuery = defineQuery(`{
  "access": *[_id == "researchAccessPage"][0]{
    tabLabel,
    navAria,
    whoCanUse{ heading, body },
    requestingAccess{ heading, body },
    formUrl,
    buttonLabel,
    inquiry,
    contactEmail
  },
  "methodology": *[_id == "researchMethodologyPage"][0]{
    tabLabel,
    participantsHeading,
    participantsBody,
    participantsPhoto{ asset, alt },
    eyebrow,
    title,
    sections[]{ heading, body }
  },
  "publicationsPage": *[_id == "researchPublicationsPage"][0]{
    tabLabel,
    publicationsHeading,
    dissertationHeading,
    accessHeading,
    downloadLabel,
    downloadUrl
  },
  "publications": *[_type == "publication"] | order(displayOrder asc){
    "id": _id,
    authors,
    year,
    title,
    source,
    publisher,
    volume,
    issue,
    pages,
    link,
    section,
    displayOrder
  }
}`);
