import { collection } from "./collection";
import { collectionPage } from "./collectionPage";
import { page, person, siteSettings } from "./documents";
import { homePage } from "./homePage";
import { localeBlock, localeString, localeText } from "./locale";
import { photograph } from "./photograph";
import { publication } from "./publication";
import { researchAccessPage } from "./researchAccess";
import { researchMethodologyPage, researchPublicationsPage } from "./researchPages";
import { story } from "./story";
import { storySectionText } from "./storySectionText";
import { storySubmission, survey } from "./survey";
import { timelineEvent } from "./timelineEvent";

export const schemaTypes = [
  localeString,
  localeText,
  localeBlock,
  storySectionText,
  photograph,
  homePage,
  collection,
  collectionPage,
  story,
  publication,
  researchAccessPage,
  researchMethodologyPage,
  researchPublicationsPage,
  timelineEvent,
  person,
  page,
  siteSettings,
  survey,
  storySubmission,
];
