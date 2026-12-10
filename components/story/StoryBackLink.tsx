"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageBackLink } from "@/components/PageBackLink";

type Target = { href: string; label: string };

function BackLinkBody({ fallback, collection }: { fallback: Target; collection?: Target & { slug: string } }) {
  const from = useSearchParams().get("from");
  const target = collection && from === collection.slug ? collection : fallback;
  return <BackLinkAnchor target={target} />;
}

function BackLinkAnchor({ target }: { target: Target }) {
  return (
    <PageBackLink href={target.href}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M19 12H5M12 5l-7 7 7 7" />
      </svg>
      {target.label}
    </PageBackLink>
  );
}

export function StoryBackLink(props: { fallback: Target; collection?: Target & { slug: string } }) {
  return (
    <Suspense fallback={<BackLinkAnchor target={props.fallback} />}>
      <BackLinkBody {...props} />
    </Suspense>
  );
}
