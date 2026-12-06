"use client";

import { useEffect, useId, useRef, useState } from "react";
import { applyGoogleTranslateDomPatch } from "@/lib/google-translate-dom-patch";
import type { Locale } from "@/lib/i18n";

declare global {
  interface Window {
    google?: {
      translate?: {
        TranslateElement: new (
          options: {
            pageLanguage: string;
            includedLanguages?: string;
            autoDisplay?: boolean;
          },
          elementId: string,
        ) => void;
      };
    };
    googleTranslateElementInit?: () => void;
  }
}

const SCRIPT_ID = "owl-google-translate-script";
/** translate.google.com/element.js often 403s; the googleapis loader still works. */
const SCRIPT_SRC = "https://translate.googleapis.com/translate_a/element.js?cb=googleTranslateElementInit";
const GOOGLE_LANG: Record<Locale, string> = { en: "en", es: "es", zh: "zh-CN" };
const TARGET_OPTIONS: { locale: Locale; value: string; label: string }[] = [
  { locale: "en", value: "en", label: "English" },
  { locale: "es", value: "es", label: "Español" },
  { locale: "zh", value: "zh-CN", label: "中文" },
];
const READY_TIMEOUT_MS = 15000;

type ReadyState = "loading" | "ready" | "error";

function clearGoogleChrome() {
  document.querySelectorAll(".goog-te-banner-frame, .goog-te-balloon-frame").forEach((node) => node.remove());
  document.body.style.top = "";
  document.documentElement.classList.remove("translated-ltr", "translated-rtl");
  document.body.classList.remove("translated-ltr", "translated-rtl");
}

function clearGoogtransCookie() {
  const expire = "Thu, 01 Jan 1970 00:00:00 GMT";
  const host = window.location.hostname;
  const domains = ["", host, host.includes(".") ? `.${host}` : ""].filter(Boolean);
  const paths = ["/", window.location.pathname];
  for (const domain of ["", ...domains]) {
    for (const path of paths) {
      document.cookie = `googtrans=; expires=${expire}; path=${path}${domain ? `; domain=${domain}` : ""}`;
    }
  }
}

function findCombo(root: ParentNode | null | undefined) {
  return (root?.querySelector("select.goog-te-combo") || document.querySelector("select.goog-te-combo")) as HTMLSelectElement | null;
}

function setComboValue(combo: HTMLSelectElement, value: string) {
  if (combo.value !== value) {
    combo.value = value;
  }
  combo.dispatchEvent(new Event("change", { bubbles: true }));
}

function restoreOriginal(root?: ParentNode | null) {
  clearGoogtransCookie();
  const combo = findCombo(root);
  if (combo) setComboValue(combo, "");
  clearGoogleChrome();
}

function applyTarget(root: ParentNode | null | undefined, pageLanguage: Locale, target: string) {
  const combo = findCombo(root);
  if (!combo) return false;
  if (!target) {
    restoreOriginal(root);
    return true;
  }
  clearGoogtransCookie();
  document.cookie = `googtrans=/${GOOGLE_LANG[pageLanguage]}/${target}; path=/`;
  setComboValue(combo, target);
  return true;
}

export function GoogleStoryTranslate({
  pageLanguage,
  storyKey,
  originalLabel,
  ariaLabel,
  unavailableMessage,
}: {
  pageLanguage: Locale;
  storyKey: string;
  originalLabel: string;
  ariaLabel: string;
  unavailableMessage: string;
}) {
  const reactId = useId().replace(/:/g, "");
  const elementId = `google_translate_element_${reactId}`;
  const hostRef = useRef<HTMLDivElement>(null);
  const [readyState, setReadyState] = useState<ReadyState>("loading");
  const [selected, setSelected] = useState("");

  useEffect(() => {
    setSelected("");
    setReadyState("loading");
  }, [storyKey, pageLanguage]);

  useEffect(() => {
    let cancelled = false;
    let pollTimer = 0;
    let failTimer = 0;
    applyGoogleTranslateDomPatch();
    restoreOriginal();

    const host = hostRef.current;
    if (!host) return;

    host.replaceChildren();
    const mount = document.createElement("div");
    mount.id = elementId;
    host.appendChild(mount);

    const markReady = () => {
      if (cancelled) return;
      if (!findCombo(host)) return false;
      setReadyState("ready");
      return true;
    };

    const markError = () => {
      if (cancelled) return;
      setReadyState((current) => (current === "ready" ? current : "error"));
    };

    const waitForCombo = () => {
      if (markReady()) return;
      window.clearInterval(pollTimer);
      pollTimer = window.setInterval(() => {
        if (markReady()) window.clearInterval(pollTimer);
      }, 150);
    };

    const start = () => {
      if (cancelled) return;
      const api = window.google?.translate?.TranslateElement;
      if (!api || !document.getElementById(elementId)) return;
      try {
        new api(
          {
            pageLanguage: GOOGLE_LANG[pageLanguage],
            includedLanguages: "en,es,zh-CN",
            autoDisplay: false,
          },
          elementId,
        );
        waitForCombo();
      } catch {
        // Mid-load races are common; the timeout / remount path recovers.
      }
    };

    window.googleTranslateElementInit = start;

    if (window.google?.translate?.TranslateElement) {
      start();
    } else if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onerror = () => {
        script.dataset.owlFailed = "1";
        markError();
      };
      document.body.appendChild(script);
    } else if (document.getElementById(SCRIPT_ID)?.dataset.owlFailed === "1") {
      markError();
    } else {
      pollTimer = window.setInterval(() => {
        if (!window.google?.translate?.TranslateElement) return;
        window.clearInterval(pollTimer);
        start();
      }, 200);
    }

    failTimer = window.setTimeout(() => {
      if (!cancelled && !findCombo(host)) markError();
    }, READY_TIMEOUT_MS);

    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
      window.clearTimeout(failTimer);
      restoreOriginal(host);
      host.replaceChildren();
    };
  }, [elementId, pageLanguage, storyKey]);

  const onChange = (value: string) => {
    setSelected(value);
    applyTarget(hostRef.current, pageLanguage, value);
  };

  const options = TARGET_OPTIONS.filter((option) => option.locale !== pageLanguage);
  const disabled = readyState !== "ready";

  return (
    <span className="storyGoogleTranslate notranslate" translate="no">
      <select
        className="storyTranslateSelect"
        aria-label={ariaLabel}
        value={selected}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{originalLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <div className="storyGoogleTranslateHost" ref={hostRef} aria-hidden="true" suppressHydrationWarning />
      {readyState === "error" ? <span className="storyTranslateUnavailable">{unavailableMessage}</span> : null}
    </span>
  );
}
