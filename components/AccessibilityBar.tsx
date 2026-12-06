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
  guideItems: string[];
  guideLinks: { label: string; url: string }[];
  guideClose: string;
};

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

export function AccessibilityBar({ copy, lang }: { copy: AccessibilityBarCopy; lang: Locale }) {
  const [size, setSize] = useState(0);
  const [contrast, setContrast] = useState(false);
  const guide = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    setSize(Number(root.dataset.textSize || 0));
    setContrast(root.dataset.contrast === "high");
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
  }

  useEffect(() => {
    const onOpen = () => openGuide();
    window.addEventListener("owl:open-accessibility-guide", onOpen);
    return () => window.removeEventListener("owl:open-accessibility-guide", onOpen);
  }, []);

  return (
    <div className="notranslate" translate="no">
      <a href="#main" className="archive-skip-link">
        {copy.skipLink}
      </a>
      <div className="archive-utility">
        <div className="archive-utility-inner">
          <div className="utility-controls">
            <span className="utility-label">{copy.textSize}</span>
            <button type="button" onClick={() => resize(Math.max(0, size - 1))} disabled={size === 0} aria-label={copy.decreaseText}>
              A−
            </button>
            <button type="button" onClick={() => resize(Math.min(2, size + 1))} disabled={size === 2} aria-label={copy.increaseText}>
              A+
            </button>
            <span className="utility-divider" />
            <button type="button" aria-pressed={contrast} onClick={toggleContrast}>
              <span className="contrast-symbol" aria-hidden="true" /> {copy.highContrast}
            </button>
            <button id="accessibility-guide-open" type="button" className="utility-guide" onClick={openGuide}>
              {copy.guideButton}
            </button>
          </div>
          <div className="utility-lang">
            <LanguageSwitch lang={lang} />
          </div>
        </div>
      </div>
      <dialog ref={guide} className="archive-guide" aria-labelledby="archive-guide-title">
        <h2 id="archive-guide-title">{copy.guideTitle}</h2>
        {copy.guideIntro ? <p>{copy.guideIntro}</p> : null}
        {copy.guideItems.length ? (
          <ul>
            {copy.guideItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}
        {copy.guideLinks.length ? (
          <p className="guide-resource-links">
            {copy.guideLinks.map((link) => (
              <a key={link.url} href={link.url} target="_blank" rel="noreferrer">
                {link.label}
              </a>
            ))}
          </p>
        ) : null}
        <form method="dialog">
          <button className="home-button">{copy.guideClose}</button>
        </form>
      </dialog>
    </div>
  );
}
