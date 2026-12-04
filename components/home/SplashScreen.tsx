"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { splashStorageKey } from "@/lib/reading-preferences";

const playMs = 1050;
const exitMs = 450;
const skipExitMs = 250;

let hasPlayedSplash = false;

function alreadySeen() {
  if (hasPlayedSplash) return true;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  try {
    return localStorage.getItem(splashStorageKey) === "1";
  } catch {
    return false;
  }
}

function rememberSeen() {
  hasPlayedSplash = true;
  try {
    localStorage.setItem(splashStorageKey, "1");
  } catch {}
}

export function SplashScreen({ alt }: { alt: string }) {
  const [visible, setVisible] = useState(() => !hasPlayedSplash);
  const [exiting, setExiting] = useState(false);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const exit = useCallback((duration: number) => {
    setExiting(true);
    clearTimeout(exitTimer.current);
    exitTimer.current = setTimeout(() => setVisible(false), duration);
  }, []);

  useEffect(() => {
    if (!visible) return;
    if (alreadySeen()) {
      hasPlayedSplash = true;
      setVisible(false);
      return;
    }
    rememberSeen();

    const playTimer = setTimeout(() => exit(exitMs), playMs);
    const skip = () => exit(skipExitMs);
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    events.forEach((name) => window.addEventListener(name, skip, { once: true, passive: true }));
    return () => {
      clearTimeout(playTimer);
      clearTimeout(exitTimer.current);
      events.forEach((name) => window.removeEventListener(name, skip));
    };
  }, [visible, exit]);

  if (!visible) return null;

  return (
    <div className={exiting ? "home-splash isExiting" : "home-splash"} aria-hidden={exiting || undefined}>
      <div className="home-splash-logo">
        <Image src="/images/logo.png" alt="" aria-hidden="true" className="home-splash-base" fill priority sizes="min(82vw, 520px)" />
        <Image src="/images/logo.png" alt={alt} className="home-splash-fan" fill priority sizes="min(82vw, 520px)" />
      </div>
    </div>
  );
}
