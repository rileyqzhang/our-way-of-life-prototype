"use client";

import type { ArrayOfObjectsInputProps } from "sanity";

/** Keeps the single-line title editor close to a string input height. */
export function CompactHighlightTitleInput(props: ArrayOfObjectsInputProps) {
  return (
    <div className="homeHighlightTitleInput" data-compact-title="">
      {props.renderDefault(props)}
    </div>
  );
}
