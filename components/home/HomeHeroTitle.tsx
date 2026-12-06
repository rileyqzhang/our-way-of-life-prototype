import { PortableText, type PortableTextComponents } from "@portabletext/react";

const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => <>{children}</>,
  },
  marks: {
    highlight: ({ children }) => <span className="homeTitleHighlight">{children}</span>,
  },
  hardBreak: () => null,
};

export function HomeHeroTitle({ value }: { value: unknown[] }) {
  if (!value?.length) return null;
  return <PortableText components={components} onMissingComponent={false} value={value as never[]} />;
}
