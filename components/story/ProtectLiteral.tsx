import type { ReactNode } from "react";

/** Keep participant codes and ellipsis markers out of Google Translate. */
export function ProtectLiteral({ text, code = "" }: { text: string; code?: string }) {
  if (!text) return null;
  const tokens = [code.trim(), "[…]", "[...]", "…"].filter(Boolean);
  if (!tokens.length) return <>{text}</>;

  const escaped = tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(${escaped.join("|")})`, "g");
  const parts = text.split(pattern);

  return (
    <>
      {parts.map((part, index) => {
        if (!part) return null;
        if (tokens.includes(part)) {
          return (
            <span className="notranslate" key={`lit-${index}`} translate="no">
              {part}
            </span>
          );
        }
        return <span key={`txt-${index}`}>{part}</span>;
      })}
    </>
  );
}

export function protectChildrenCodes(children: ReactNode, code: string): ReactNode {
  if (!code.trim()) return children;
  if (typeof children === "string") return <ProtectLiteral code={code} text={children} />;
  if (Array.isArray(children)) {
    return children.map((child, index) => <span key={index}>{protectChildrenCodes(child, code)}</span>);
  }
  return children;
}
