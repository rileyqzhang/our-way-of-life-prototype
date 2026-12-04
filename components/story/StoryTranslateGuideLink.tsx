"use client";

export function StoryTranslateGuideLink({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="storyTranslateGuideLink"
      onClick={() => window.dispatchEvent(new Event("owl:open-accessibility-guide"))}
    >
      {label}
    </button>
  );
}
