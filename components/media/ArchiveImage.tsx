import Image from "next/image";

type ArchiveImageProps = {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes?: string;
  className?: string;
  priority?: boolean;
};

export function isOptimizableImage(src: string) {
  return src.startsWith("/") || src.startsWith("https://cdn.sanity.io/");
}

export function ArchiveImage({ src, alt, width, height, sizes, className, priority = false }: ArchiveImageProps) {
  if (!isOptimizableImage(src)) {
    return <img alt={alt} className={className} height={height} src={src} width={width} />;
  }

  return (
    <Image
      alt={alt}
      className={className}
      height={height}
      priority={priority}
      sizes={sizes}
      src={src}
      width={width}
    />
  );
}
