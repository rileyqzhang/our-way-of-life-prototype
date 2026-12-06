import { PortableText, type PortableTextComponents } from "@portabletext/react";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { ProtectLiteral, protectChildrenCodes } from "@/components/story/ProtectLiteral";
import type { StoryBlock } from "@/lib/content/story-segments";

type StoryImageValue = { src?: string | null; width?: number | null; height?: number | null; alt?: string | null };

function orientation(width: number, height: number) {
  const ratio = width / height;
  if (ratio > 1.08) return "isLandscape";
  if (ratio < 0.92) return "isPortrait";
  return "isSquare";
}

function StoryFigure({ value, fallbackAlt }: { value: StoryImageValue; fallbackAlt: string }) {
  const { src, width, height } = value;
  if (!src || !width || !height) return null;
  const sizes =
    orientation(width, height) === "isPortrait"
      ? "(max-width: 700px) 60vw, 230px"
      : orientation(width, height) === "isSquare"
        ? "(max-width: 700px) 80vw, 280px"
        : "(max-width: 700px) 80vw, 320px";
  return (
    <figure className={`storyFigure ${orientation(width, height)} notranslate`} style={{ "--story-figure-ratio": width / height } as CSSProperties} translate="no">
      <div className="storyFigureFrame">
        <Image alt={value.alt?.trim() || fallbackAlt} className="storyFigureImage" height={height} loading="lazy" sizes={sizes} src={src} width={width} />
      </div>
    </figure>
  );
}

function textComponents(protectCode: string): PortableTextComponents {
  const wrap = (children: ReactNode) => protectChildrenCodes(children, protectCode);
  return {
    marks: {
      link: ({ children, value }) => {
        const href = typeof value?.href === "string" ? value.href : "";
        if (!href) return <>{wrap(children)}</>;
        const external = /^https?:/i.test(href);
        return (
          <a href={href} {...(external ? { rel: "noopener noreferrer", target: "_blank" } : {})}>
            {wrap(children)}
          </a>
        );
      },
      strong: ({ children }) => <strong>{wrap(children)}</strong>,
      em: ({ children }) => <em>{wrap(children)}</em>,
    },
    block: {
      normal: ({ children }) => <p>{wrap(children)}</p>,
      h1: ({ children }) => <h1>{wrap(children)}</h1>,
      h2: ({ children }) => <h2>{wrap(children)}</h2>,
      h3: ({ children }) => <h3>{wrap(children)}</h3>,
      h4: ({ children }) => <h4>{wrap(children)}</h4>,
      blockquote: ({ children }) => <blockquote>{wrap(children)}</blockquote>,
    },
    list: {
      bullet: ({ children }) => <ul>{children}</ul>,
      number: ({ children }) => <ol>{children}</ol>,
    },
    listItem: {
      bullet: ({ children }) => <li>{wrap(children)}</li>,
      number: ({ children }) => <li>{wrap(children)}</li>,
    },
    types: {
      storyImage: ({ value: image }: { value: StoryImageValue }) => <StoryFigure fallbackAlt="" value={image} />,
    },
    hardBreak: () => <br />,
    unknownMark: ({ children }) => <>{wrap(children)}</>,
  };
}

export function StoryPortable({
  value,
  imageAlt = "",
  protectCode = "",
}: {
  value: StoryBlock[];
  imageAlt?: string;
  protectCode?: string;
}) {
  if (!value.length) return null;
  const components = textComponents(protectCode);
  components.types = {
    storyImage: ({ value: image }: { value: StoryImageValue }) => <StoryFigure fallbackAlt={imageAlt} value={image} />,
  };
  return (
    <div className="storyPortable">
      <PortableText components={components} onMissingComponent={false} value={value} />
    </div>
  );
}

export function StoryProtectedText({ text, code }: { text: string; code?: string }) {
  return <ProtectLiteral code={code} text={text} />;
}
