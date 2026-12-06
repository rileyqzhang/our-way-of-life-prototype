import { collection } from "./collection";
import { collectionPage } from "./collectionPage";
import { page, siteSettings } from "./documents";
import { homePage } from "./homePage";
import { localeBlock, localeHighlightTitle, localeString, localeText } from "./locale";
import { photograph } from "./photograph";
import { publication } from "./publication";
import { researchAccessPage } from "./researchAccess";
import { researchMethodologyPage, researchPublicationsPage } from "./researchPages";
import { story } from "./story";
import { storyPage } from "./storyPage";
import { storySectionText } from "./storySectionText";
import { storySubmission, survey } from "./survey";
import { aboutPage, teamMember } from "./teamMember";
import { timelineEvent } from "./timelineEvent";

export const schemaTypes = [
  localeString,
  localeText,
  localeBlock,
  localeHighlightTitle,
  storySectionText,
  photograph,
  homePage,
  collection,
  collectionPage,
  story,
  storyPage,
  aboutPage,
  teamMember,
  publication,
  researchAccessPage,
  researchMethodologyPage,
  researchPublicationsPage,
  timelineEvent,
  page,
  siteSettings,
  survey,
  storySubmission,
];
