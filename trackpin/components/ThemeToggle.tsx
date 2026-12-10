"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export type Theme = "dark" | "light";
const KEY = "tp-theme";
const EVENT = "tp-theme-change";

/** Thème par défaut : « Studio de nuit » (sombre). */
export const DEFAULT_THEME: Theme = "dark";

/** Script à exécuter avant l'affichage pour éviter un flash de thème. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("${KEY}");document.documentElement.dataset.theme=t==="light"||t==="dark"?t:"${DEFAULT_THEME}"}catch(e){document.documentElement.dataset.theme="${DEFAULT_THEME}"}`;

function readTheme(): Theme {
  if (typeof document === "undefined") return DEFAULT_THEME;
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* stockage indisponible : le choix vaut pour cette visite */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Thème courant, mis à jour quand on bascule. */
export function useTheme(): Theme {
  const [theme, setState] = useState<Theme>(DEFAULT_THEME);
  useEffect(() => {
    const sync = () => setState(readTheme());
    sync();
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return theme;
}

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useTheme();
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={theme === "dark" ? "Passer au thème clair" : "Passer au thème sombre"}
      title={theme === "dark" ? "Thème clair" : "Thème sombre"}
      className={`inline-flex items-center justify-center w-11 h-11 rounded-full text-muted hover:text-ink hover:bg-alabaster transition ${className}`}
    >
      {theme === "dark" ? <Sun className="w-[18px] h-[18px]" aria-hidden="true" /> : <Moon className="w-[18px] h-[18px]" aria-hidden="true" />}
    </button>
  );
}
