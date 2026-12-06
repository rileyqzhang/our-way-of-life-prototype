import Image from "next/image";
import type { CSSProperties } from "react";

type ArchiveImageProps = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  sizes?: string;
  className?: string;
  priority?: boolean;
  style?: CSSProperties;
  /** Fill a position:relative parent (book covers, heroes). */
  fill?: boolean;
};

export function isOptimizableImage(src: string) {
  return src.startsWith("/") || src.startsWith("https://cdn.sanity.io/");
}

export function ArchiveImage({
  src,
  alt,
  width,
  height,
  sizes,
  className,
  priority = false,
  style,
  fill = false,
}: ArchiveImageProps) {
  if (!isOptimizableImage(src)) {
    return fill ? (
      <img alt={alt} className={className} src={src} style={{ ...style, width: "100%", height: "100%", objectFit: "cover" }} />
    ) : (
      <img alt={alt} className={className} height={height} src={src} style={style} width={width} />
    );
  }

  if (fill) {
    return (
      <Image
        alt={alt}
        className={className}
        fill
        priority={priority}
        sizes={sizes}
        src={src}
        style={{ objectFit: "cover", ...style }}
      />
    );
  }

  return (
    <Image
      alt={alt}
      className={className}
      height={height}
      priority={priority}
      sizes={sizes}
      src={src}
      style={style}
      width={width}
    />
  );
}
