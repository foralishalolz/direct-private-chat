"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme";
import { haptic } from "@/lib/haptics";

/**
 * Compact appearance switch. The glass track slides between sun and moon the
 * way iOS 26 renders an on/off control, and the choice survives a reload.
 */
export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className={"theme-toggle" + (dark ? " dark" : "") + (compact ? " compact" : "")}
      aria-label={dark ? "Switch to light appearance" : "Switch to dark appearance"}
      aria-pressed={dark}
      onClick={() => { haptic("light"); setTheme(dark ? "light" : "dark"); }}
    >
      <span className="theme-toggle-track" aria-hidden="true">
        <span className="theme-toggle-thumb">
          {dark ? <Moon size={14} /> : <Sun size={14} />}
        </span>
      </span>
      {!compact && <span className="theme-toggle-label">{dark ? "Dark" : "Light"}</span>}
    </button>
  );
}
