"use client";

import { useEffect } from "react";
import { set, useFormValue, type StringInputProps } from "sanity";

export function storyImageAlt(code: string) {
  return `Image shared by ${code}`;
}

export function StoryImageAltInput(props: StringInputProps) {
  const code = String(useFormValue(["participantCode"]) ?? "").trim();
  const fallback = code ? storyImageAlt(code) : "";
  const { value, onChange, readOnly } = props;

  useEffect(() => {
    if (!value && fallback && !readOnly) onChange(set(fallback));
  }, [value, fallback, readOnly, onChange]);

  return props.renderDefault({ ...props, elementProps: { ...props.elementProps, placeholder: fallback } });
}
