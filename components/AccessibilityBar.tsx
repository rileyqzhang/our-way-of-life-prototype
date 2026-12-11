"use client";

import { useEffect, useRef, useState } from "react";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import type { Locale } from "@/lib/i18n";
import { applyReadingPreferences, readingStorageKeys } from "@/lib/reading-preferences";

export type AccessibilityBarCopy = {
  skipLink: string;
  textSize: string;
  decreaseText: string;
  increaseText: string;
  highContrast: string;
  guideButton: string;
  guideTitle: string;
  guideIntro: string;
  guideCards: { title: string; body: string; linkLabel: string; url: string }[];
  guideLinkNote: string;
  guideClose: string;
};

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore quota / private mode
  }
}

export function AccessibilityBar({ copy, lang }: { copy: AccessibilityBarCopy; lang: Locale }) {
  const [size, setSize] = useState(0);
  const [contrast, setContrast] = useState(false);
  const guide = useRef<HTMLDialogElement>(null);
  const guideTitle = useRef<HTMLHeadingElement>(null);
  const guideOpen = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    setSize(Number(root.dataset.textSize || 0));
    setContrast(root.dataset.contrast === "high");
  }, []);

  useEffect(() => {
    const dialog = guide.current;
    if (!dialog) return;
    const onClose = () => guideOpen.current?.focus();
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  function resize(next: number) {
    setSize(next);
    applyReadingPreferences(next, contrast);
    store(readingStorageKeys.textSize, String(next));
  }

  function toggleContrast() {
    const next = !contrast;
    setContrast(next);
    applyReadingPreferences(size, next);
    store(readingStorageKeys.contrast, next ? "high" : "normal");
  }

  function openGuide() {
    guide.current?.showModal();
    // Focus after the dialog paints so screen readers announce the title.
    requestAnimationFrame(() => guideTitle.current?.focus());
  }

  useEffect(() => {
    const onOpen = () => openGuide();
    window.addEventListener("owl:open-accessibility-guide", onOpen);
    return () => window.removeEventListener("owl:open-accessibility-guide", onOpen);
  }, []);

  return (
    <div className="notranslate" translate="no">
      <a href="#main-content" className="archive-skip-link">
        {copy.skipLink}
      </a>
      <div className="archive-utility">
        <div className="archive-utility-inner">
          <div className="utility-controls">
            <span className="utility-label">{copy.textSize}</span>
            <button
              type="button"
              className="utility-chip"
              onClick={() => resize(Math.max(0, size - 1))}
              disabled={size === 0}
              aria-label={copy.decreaseText}
            >
              A−
            </button>
            <button
              type="button"
              className="utility-chip"
              onClick={() => resize(Math.min(2, size + 1))}
              disabled={size === 2}
              aria-label={copy.increaseText}
            >
              A+
            </button>
            <span className="utility-divider" aria-hidden="true" />
            <button
              type="button"
              className="utility-chip utility-contrast"
              aria-pressed={contrast}
              onClick={toggleContrast}
            >
              <span className="contrast-symbol" aria-hidden="true" /> {copy.highContrast}
            </button>
            <button
              ref={guideOpen}
              id="accessibility-guide-open"
              type="button"
              className="utility-guide"
              aria-haspopup="dialog"
              onClick={openGuide}
            >
              {copy.guideButton}
            </button>
          </div>
          <div className="utility-lang">
            <LanguageSwitch lang={lang} />
          </div>
        </div>
      </div>
      <dialog ref={guide} className="archive-guide" aria-labelledby="archive-guide-title">
        <h2 id="archive-guide-title" ref={guideTitle} tabIndex={-1}>
          {copy.guideTitle}
        </h2>
        {copy.guideIntro ? <p className="archive-guide-intro">{copy.guideIntro}</p> : null}
        {copy.guideCards.length ? (
          <div className="archive-guide-cards">
            {copy.guideCards.map((card) => (
              <article className="archive-guide-card" key={card.url}>
                <h3>{card.title}</h3>
                <p>{card.body}</p>
                <a
                  className="home-button"
                  href={card.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-describedby="archive-guide-link-note"
                >
                  {card.linkLabel}
                </a>
              </article>
            ))}
          </div>
        ) : null}
        <form method="dialog" className="archive-guide-footer">
          <p id="archive-guide-link-note">{copy.guideLinkNote}</p>
          <button type="submit" className="home-button archive-guide-close">
            {copy.guideClose}
          </button>
        </form>
      </dialog>
    </div>
  );
}
