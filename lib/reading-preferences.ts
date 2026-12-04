export const readingStorageKeys = { textSize: "owl-text-size", contrast: "owl-contrast" } as const;

export function applyReadingPreferences(size: number, highContrast: boolean) {
  const root = document.documentElement;
  root.dataset.textSize = String(size);
  root.style.fontSize = `${100 + size * 12.5}%`;
  root.dataset.contrast = highContrast ? "high" : "normal";
}

export const splashStorageKey = "owl-splash-seen";

export const readingPreferencesScript = `(function(){var r=document.documentElement;try{if(localStorage.getItem("${splashStorageKey}")==="1")r.dataset.splashSeen="1";}catch(e){}try{var s=Number(localStorage.getItem("${readingStorageKeys.textSize}"))||0;s=Math.min(2,Math.max(0,Math.round(s)));r.dataset.textSize=String(s);if(s)r.style.fontSize=(100+s*12.5)+"%";r.dataset.contrast=localStorage.getItem("${readingStorageKeys.contrast}")==="high"?"high":"normal";}catch(e){}})();`;
