"use client";

import { Card, Stack, Text } from "@sanity/ui";
import type { DocumentLayoutProps } from "sanity";

/** Banner on storySubmission documents: never publish these records. */
export function SubmissionPrivateLayout(props: DocumentLayoutProps) {
  if (props.documentType !== "storySubmission") {
    return props.renderDefault(props);
  }
  return (
    <Stack space={4}>
      <Card padding={3} radius={2} shadow={1} tone="caution" border>
        <Text size={1} weight="medium">
          Submissions are private and cannot be published.
        </Text>
      </Card>
      {props.renderDefault(props)}
    </Stack>
  );
}
