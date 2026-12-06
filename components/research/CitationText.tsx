import { PortableText, type PortableTextComponents, type PortableTextMarkComponentProps } from "@portabletext/react";
import { Fragment, type ReactNode } from "react";
import { linkifyPlainSegments } from "@/lib/content/citation-portable";

function LinkMark({ children, value }: PortableTextMarkComponentProps<{ _type: "link"; href?: string }>) {
  const href = typeof value?.href === "string" ? value.href : "";
  if (!href || !/^https?:|^mailto:/i.test(href)) return <>{children}</>;
  const external = /^https?:/i.test(href);
  return (
    <a href={href} {...(external ? { rel: "noopener noreferrer", target: "_blank" } : {})}>
      {children}
    </a>
  );
}

function linkifyChildren(nodes: ReactNode): ReactNode {
  if (typeof nodes === "string") {
    return linkifyPlainSegments(nodes).map((segment, index) =>
      segment.href ? (
        <a key={index} href={segment.href} rel="noopener noreferrer" target="_blank">
          {segment.text}
        </a>
      ) : (
        <Fragment key={index}>{segment.text}</Fragment>
      ),
    );
  }
  if (Array.isArray(nodes)) {
    return nodes.map((node, index) => <Fragment key={index}>{linkifyChildren(node)}</Fragment>);
  }
  return nodes;
}

const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => <>{linkifyChildren(children)}</>,
  },
  marks: {
    em: ({ children }) => <em>{children}</em>,
    strong: ({ children }) => <strong>{children}</strong>,
    link: LinkMark,
  },
};

export function CitationText({ value }: { value: unknown[] }) {
  if (!value?.length) return null;
  return <PortableText components={components} onMissingComponent={false} value={value as never[]} />;
}
