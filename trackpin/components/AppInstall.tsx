"use client";

import { useEffect } from "react";
import { registerServiceWorker } from "@/lib/pushClient";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
declare global {
  interface Window {
    __waveInstall?: InstallEvent | null;
  }
}

/**
 * Prépare l'app installable : enregistre le service worker (notifications)
 * et garde la proposition d'installation d'Android pour le bouton « Installer l'app ».
 */
export default function AppInstall() {
  useEffect(() => {
    void registerServiceWorker();
    const onPrompt = (e: Event) => {
      e.preventDefault();
      window.__waveInstall = e as InstallEvent;
      window.dispatchEvent(new Event("wave-install-ready"));
    };
    const onInstalled = () => {
      window.__waveInstall = null;
      window.dispatchEvent(new Event("wave-install-ready"));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}
