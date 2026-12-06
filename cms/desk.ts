import type { StructureResolver } from "sanity/structure";

export const structure: StructureResolver = (S) =>
  S.list()
    .title("Archive")
    .items([
      S.listItem()
        .title("Site settings")
        .id("siteSettings")
        .child(S.document().schemaType("siteSettings").documentId("siteSettings")),
      S.listItem()
        .title("Home page")
        .id("homePage")
        .child(S.document().schemaType("homePage").documentId("homePage")),
      S.divider(),
      S.documentTypeListItem("collection").title("Collections"),
      S.listItem()
        .title("Collection page wording")
        .id("collectionPage")
        .child(S.document().schemaType("collectionPage").documentId("collectionPage")),
      S.documentTypeListItem("story").title("Stories"),
      S.listItem()
        .title("Story page wording")
        .id("storyPage")
        .child(S.document().schemaType("storyPage").documentId("storyPage")),
      S.divider(),
      S.listItem()
        .title("Our Team page wording")
        .id("aboutPage")
        .child(S.document().schemaType("aboutPage").documentId("aboutPage")),
      S.documentTypeListItem("teamMember").title("Team members"),
      S.documentTypeListItem("publication").title("Publications"),
      S.listItem()
        .title("Archive overview and access")
        .id("researchAccessPage")
        .child(S.document().schemaType("researchAccessPage").documentId("researchAccessPage")),
      S.listItem()
        .title("Research methodology")
        .id("researchMethodologyPage")
        .child(S.document().schemaType("researchMethodologyPage").documentId("researchMethodologyPage")),
      S.listItem()
        .title("Research and publications")
        .id("researchPublicationsPage")
        .child(S.document().schemaType("researchPublicationsPage").documentId("researchPublicationsPage")),
      S.listItem()
        .title("Timeline events")
        .schemaType("timelineEvent")
        .child(
          S.documentTypeList("timelineEvent")
            .title("Timeline events")
            .defaultOrdering([{ field: "displayOrder", direction: "asc" }]),
        ),
      S.listItem()
        .title("Pages")
        .child(
          S.documentTypeList("page")
            .title("Pages")
            // Contact page documents stay in the dataset until final cleanup; hide them in Studio.
            .filter('_type == "page" && slug.current != "contact"'),
        ),
      S.divider(),
      S.listItem()
        .title("Share Your Story survey")
        .id("shareYourStorySurvey")
        .child(S.document().schemaType("survey").documentId("shareYourStorySurvey")),
      S.documentTypeListItem("storySubmission").title("Story submissions"),
    ]);
