import Image from "next/image";
import type { CSSProperties } from "react";

type ArchiveImageProps = {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes?: string;
  className?: string;
  priority?: boolean;
  style?: CSSProperties;
};

export function isOptimizableImage(src: string) {
  return src.startsWith("/") || src.startsWith("https://cdn.sanity.io/");
}

export function ArchiveImage({ src, alt, width, height, sizes, className, priority = false, style }: ArchiveImageProps) {
  if (!isOptimizableImage(src)) {
    return <img alt={alt} className={className} height={height} src={src} style={style} width={width} />;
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
