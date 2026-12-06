import { ProtectLiteral } from "@/components/story/ProtectLiteral";
import { splitEmphasisMarkers, stripWrappingQuotes } from "@/lib/content/segment-title";

/** Hero quote: strip residual outer quotes, wrap once with “ ”, keep *emphasis*. */
export function StoryHeroHeadline({ text, code = "" }: { text: string; code?: string }) {
  const cleaned = stripWrappingQuotes(text);
  if (!cleaned) return null;

  const parts = splitEmphasisMarkers(cleaned);

  return (
    <>
      “
      {parts.map((part, index) => {
        const node = <ProtectLiteral code={code} text={part.text} />;
        return part.emphasis ? <em key={`e-${index}`}>{node}</em> : <span key={`t-${index}`}>{node}</span>;
      })}
      ”
    </>
  );
}
