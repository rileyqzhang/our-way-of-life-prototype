import type { StructureBuilder, StructureResolver } from "sanity/structure";

/** Folder that matches one top-nav label. Pane title carries the site-map note. */
function navFolder(
  S: StructureBuilder,
  id: string,
  title: string,
  description: string,
  items: ReturnType<StructureBuilder["listItem"]>[],
) {
  return S.listItem()
    .id(id)
    .title(title)
    .child(S.list().title(description).items(items));
}

function singleton(
  S: StructureBuilder,
  id: string,
  title: string,
  schemaType: string,
  description: string,
) {
  return S.listItem()
    .id(id)
    .title(title)
    .child(S.document().schemaType(schemaType).documentId(id).title(description));
}

function documentList(
  S: StructureBuilder,
  id: string,
  title: string,
  schemaType: string,
  description: string,
  ordering?: { field: string; direction: "asc" | "desc" }[],
) {
  const list = S.documentTypeList(schemaType).title(description);
  return S.listItem()
    .id(id)
    .title(title)
    .schemaType(schemaType)
    .child(ordering ? list.defaultOrdering(ordering) : list);
}

export const structure: StructureResolver = (S) =>
  S.list()
    .title("Site")
    .items([
      navFolder(S, "nav-home", "Home", "Home — website home page (/).", [
        singleton(
          S,
          "homePage",
          "Home page",
          "homePage",
          "Home page — hero, collection shelf, timeline preview, share CTA, research links, and accessibility bar on /.",
        ),
      ]),

      navFolder(
        S,
        "nav-timeline",
        "Interactive Timeline",
        "Interactive Timeline — full timeline page (/timeline).",
        [
          documentList(
            S,
            "timelineEvents",
            "Timeline events",
            "timelineEvent",
            "Timeline events — each spiral / linear card on /timeline.",
            [{ field: "displayOrder", direction: "asc" }],
          ),
        ],
      ),

      navFolder(
        S,
        "nav-share",
        "Share Your Story",
        "Share Your Story — contribution form (/share-your-story).",
        [
          singleton(
            S,
            "shareYourStorySurvey",
            "Survey",
            "survey",
            "Survey — questions and confirmation copy on /share-your-story.",
          ),
          documentList(
            S,
            "storySubmissions",
            "Submissions",
            "storySubmission",
            "Submissions — private intake drafts from the public form. Never publish these.",
            [{ field: "submittedAt", direction: "desc" }],
          ),
        ],
      ),

      navFolder(
        S,
        "nav-participants",
        "Participants",
        "Participants — story bookshelf and collection pages (/stories).",
        [
          documentList(
            S,
            "stories",
            "Stories",
            "story",
            "Stories — individual participant pages under /stories/[code].",
          ),
          documentList(
            S,
            "collections",
            "Collections",
            "collection",
            "Collections — bookshelf volumes and /stories/[collection] pages.",
          ),
          singleton(
            S,
            "collectionPage",
            "Collection page wording",
            "collectionPage",
            "Collection page wording — shared labels on collection pages (back link, eyebrow, title suffix).",
          ),
        ],
      ),

      navFolder(S, "nav-team", "Our Team", "Our Team — team page (/about).", [
        documentList(
          S,
          "teamMembers",
          "Team members",
          "teamMember",
          "Team members — people cards on /about.",
          [{ field: "displayOrder", direction: "asc" }],
        ),
        singleton(
          S,
          "aboutPage",
          "Our Team page wording",
          "aboutPage",
          "Our Team page wording — eyebrow and page title on /about.",
        ),
      ]),

      navFolder(
        S,
        "nav-research",
        "For Research",
        "For Research — research tabs under /research.",
        [
          singleton(
            S,
            "researchAccessPage",
            "Archive Overview & Access",
            "researchAccessPage",
            "Archive Overview & Access — first research tab (/research).",
          ),
          singleton(
            S,
            "researchMethodologyPage",
            "Research Methodology",
            "researchMethodologyPage",
            "Research Methodology — second research tab (/research/methodology).",
          ),
          S.listItem()
            .id("research-publications")
            .title("Research & Publications")
            .child(
              S.list()
                .title(
                  "Research & Publications — third research tab (/research/publications).",
                )
                .items([
                  singleton(
                    S,
                    "researchPublicationsPage",
                    "Page wording",
                    "researchPublicationsPage",
                    "Page wording — tab label, headings, and dissertation block on /research/publications.",
                  ),
                  documentList(
                    S,
                    "publications",
                    "Publications",
                    "publication",
                    "Publications — citation list on /research/publications.",
                  ),
                ]),
            ),
        ],
      ),
    ]);
