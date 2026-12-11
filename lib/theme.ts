"use client";

import { useEffect, useState } from "react";

export type Theme = "light" | "dark";

/** Stored separately from Supabase so the shell can paint before React mounts. */
export const THEME_KEY = "bitchat-theme";

export const THEME_COLORS: Record<Theme, string> = {
  light: "#FFFFFF",
  dark: "#000000",
};

export function readTheme(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {}
  return "light";
}

export function paintTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLORS[theme]);
}

export function saveTheme(theme: Theme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {}
  paintTheme(theme);
}

/**
 * Theme state shared by every surface. Reads the value the boot script already
 * applied, so the first render matches what is on screen (no flash).
 */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => {
    setTheme(readTheme());
    paintTheme(readTheme());
    const sync = (event: StorageEvent) => {
      if (event.key !== THEME_KEY) return;
      const next: Theme = event.newValue === "dark" ? "dark" : "light";
      setTheme(next);
      paintTheme(next);
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const update = (next: Theme) => {
    setTheme(next);
    saveTheme(next);
  };
  return { theme, setTheme: update, toggle: () => update(theme === "light" ? "dark" : "light") };
}

/** Runs before paint inside <head>: default light, honour the stored choice. */
export const THEME_BOOT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="dark"&&t!=="light")t="light";document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",t==="dark"?"#000000":"#FFFFFF");}catch(e){document.documentElement.dataset.theme="light";}})();`;
