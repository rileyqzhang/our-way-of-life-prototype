"use client";

import { useEffect, useRef } from "react";
import { set, useClient, useFormValue, type StringInputProps } from "sanity";

type StoryRef = { _ref?: string } | null | undefined;

export function TimelineParticipantCodeInput(props: StringInputProps) {
  const story = useFormValue(["story"]) as StoryRef;
  const storyRef = story?._ref?.trim() || "";
  const client = useClient({ apiVersion: "2024-10-01" });
  const lastRef = useRef<string | null>(null);

  useEffect(() => {
    if (!storyRef) {
      lastRef.current = null;
      return;
    }
    if (lastRef.current === storyRef) return;
    lastRef.current = storyRef;

    const publishedId = storyRef.replace(/^drafts\./, "");
    const draftId = `drafts.${publishedId}`;
    let cancelled = false;

    client
      .fetch<string | null>(
        `coalesce(*[_id == $draft][0].participantCode, *[_id == $id][0].participantCode)`,
        { id: publishedId, draft: draftId },
      )
      .then((code) => {
        if (cancelled) return;
        const next = String(code || "").trim();
        if (!next || props.value === next) return;
        props.onChange(set(next));
      })
      .catch(() => {
        /* leave the field as-is if the story cannot be read */
      });

    return () => {
      cancelled = true;
    };
  }, [storyRef, client, props]);

  return props.renderDefault({
    ...props,
    readOnly: Boolean(storyRef) || props.readOnly,
  });
}
