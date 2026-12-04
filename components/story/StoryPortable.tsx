import { PortableText, type PortableTextComponents } from "@portabletext/react";
import Image from "next/image";
import type { CSSProperties } from "react";
import type { StoryBlock } from "@/lib/content/story-segments";

const marks: PortableTextComponents["marks"] = {
  link: ({ children, value }) => {
    const href = typeof value?.href === "string" ? value.href : "";
    if (!href) return <>{children}</>;
    const external = /^https?:/i.test(href);
    return (
      <a href={href} {...(external ? { rel: "noopener noreferrer", target: "_blank" } : {})}>
        {children}
      </a>
    );
  },
};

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
    <figure className={`storyFigure ${orientation(width, height)}`} style={{ "--story-figure-ratio": width / height } as CSSProperties}>
      <div className="storyFigureFrame">
        <Image alt={value.alt?.trim() || fallbackAlt} className="storyFigureImage" height={height} loading="lazy" sizes={sizes} src={src} width={width} />
      </div>
    </figure>
  );
}

export function StoryPortable({ value, imageAlt = "" }: { value: StoryBlock[]; imageAlt?: string }) {
  if (!value.length) return null;
  const components: PortableTextComponents = {
    marks,
    types: { storyImage: ({ value: image }: { value: StoryImageValue }) => <StoryFigure fallbackAlt={imageAlt} value={image} /> },
  };
  return (
    <div className="storyPortable">
      <PortableText components={components} onMissingComponent={false} value={value} />
    </div>
  );
}
