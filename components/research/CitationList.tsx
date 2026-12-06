import { CitationText } from "@/components/research/CitationText";

export type CitationListItem = {
  id: string;
  citation: unknown[];
  pdfUrl?: string;
  url?: string;
};

export function CitationList({ items }: { items: CitationListItem[] }) {
  if (!items.length) return null;
  return (
    <div className="researchCitations">
      {items.map((item) => {
        const fileHref = item.pdfUrl || item.url || "";
        return (
          <div className="researchCitation" key={item.id}>
            <p className="researchCitationText">
              <CitationText value={item.citation} />
            </p>
            {fileHref ? (
              <p className="researchCitationFile">
                <a href={fileHref} rel="noopener noreferrer" target="_blank">
                  {item.pdfUrl ? "PDF" : "Link"}
                </a>
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
