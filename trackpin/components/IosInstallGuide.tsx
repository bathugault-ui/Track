"use client";

import { useEffect, useState } from "react";
import { BookOpen, Check, ChevronLeft, ChevronRight, Copy, Ellipsis, Share, SquarePlus, Copy as Tabs } from "lucide-react";
import { BrandMark } from "@/components/BrandLogo";

/** Navigateur intégré à une app (Instagram, Snapchat…) : on ne peut pas y ajouter de page à l'écran d'accueil. */
export function inAppBrowserName(): string | null {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  const apps: [RegExp, string][] = [
    [/Instagram/i, "Instagram"],
    [/Snapchat/i, "Snapchat"],
    [/FBAN|FBAV|FB_IAB/i, "Facebook"],
    [/musical_ly|TikTok|BytedanceWebview/i, "TikTok"],
    [/LinkedInApp/i, "LinkedIn"],
    [/Line\//i, "LINE"],
    [/GSA\//i, "Google"],
  ];
  return apps.find(([re]) => re.test(ua))?.[1] ?? null;
}

/** Autre navigateur que Safari sur iPhone (Chrome, Firefox, Edge…). */
const otherIosBrowser = () =>
  typeof navigator !== "undefined" && /CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent);

/**
 * Guide illustré « Ajouter à l'écran d'accueil » sur iPhone (obligatoire pour les notifications chez Apple).
 * Chaque étape montre ce que la personne voit vraiment à l'écran.
 */
export default function IosInstallGuide({ appName, after }: { appName: string; after: string }) {
  const [inApp, setInApp] = useState<string | null>(null);
  const [otherBrowser, setOtherBrowser] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setInApp(inAppBrowserName());
    setOtherBrowser(otherIosBrowser());
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  };

  const step = "flex gap-3 items-start";
  const num = "grid place-items-center w-7 h-7 shrink-0 rounded-full bg-ink text-onInk text-sm font-bold";
  const mock = "mt-2 rounded-2xl bg-[#F2F1EC] text-[#0B0B0C] border border-black/10 overflow-hidden";

  return (
    <div className="space-y-4">
      {(inApp || otherBrowser) && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-ink text-sm">
          <p className="font-semibold">
            {inApp ? `Vous êtes dans ${inApp} : ouvrez d’abord ce lien dans Safari.` : "Ouvrez d’abord ce lien dans Safari."}
          </p>
          <p className="mt-0.5">Copiez le lien, ouvrez Safari et collez-le dans la barre d’adresse.</p>
          <button
            type="button"
            onClick={copyLink}
            className="mt-2 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full bg-[#0B0B0C] text-white text-sm font-semibold"
          >
            {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
            {copied ? "Lien copié" : "Copier le lien"}
          </button>
        </div>
      )}

      <ol className="space-y-4">
        <li className={step}>
          <span className={num}>1</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-ink">
              Touchez le bouton <b>Partager</b> en bas de Safari.
            </p>
            <div className={mock} aria-hidden="true">
              <div className="flex items-center justify-around h-12 px-2 text-[#007AFF]">
                <ChevronLeft className="w-6 h-6 opacity-40" />
                <ChevronRight className="w-6 h-6 opacity-40" />
                <span className="relative grid place-items-center w-10 h-10">
                  <span className="absolute inset-0 rounded-full bg-[#007AFF]/20 motion-safe:animate-ping" />
                  <span className="absolute inset-0 rounded-full ring-2 ring-[#007AFF]" />
                  <Share className="w-6 h-6 relative" />
                </span>
                <BookOpen className="w-6 h-6 opacity-40" />
                <Tabs className="w-6 h-6 opacity-40" />
              </div>
            </div>
            <p className="mt-1.5 text-xs text-muted">
              Vous ne le voyez pas ? Touchez <Ellipsis className="inline w-4 h-4 -mt-0.5" aria-label="les trois points" /> en bas à
              droite, puis <b>Partager</b>.
            </p>
          </div>
        </li>

        <li className={step}>
          <span className={num}>2</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-ink">
              Touchez <b>En voir plus</b> (⌄) en bas du menu, puis <b>Sur l’écran d’accueil</b> et <b>Ajouter</b>.
            </p>
            <div className={mock} aria-hidden="true">
              <div className="flex items-center justify-between px-4 h-11 text-[15px] border-b border-black/10 text-[#5E5D58]">
                Ajouter aux favoris <BookOpen className="w-5 h-5" />
              </div>
              <div className="flex items-center justify-between px-4 h-11 text-[15px] font-semibold bg-[#007AFF]/10 ring-2 ring-inset ring-[#007AFF]">
                Sur l’écran d’accueil <SquarePlus className="w-5 h-5" />
              </div>
              <div className="flex items-center justify-between px-4 h-11 text-[15px] text-[#5E5D58]">
                Imprimer <span className="w-5" />
              </div>
            </div>
          </div>
        </li>

        <li className={step}>
          <span className={num}>3</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-ink">{after}</p>
            <div className={`${mock} bg-gradient-to-br from-[#4B2582] to-[#45A6EA] grid grid-cols-4 gap-3 p-4`} aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span key={i} className="aspect-square rounded-[22%] bg-white/25" />
              ))}
              <span className="flex flex-col items-center gap-1">
                <span className="rounded-[22%] ring-2 ring-white shadow-lg overflow-hidden">
                  <BrandMark size={52} />
                </span>
                <span className="text-[10px] font-semibold text-white truncate max-w-[64px]">{appName}</span>
              </span>
            </div>
          </div>
        </li>
      </ol>
    </div>
  );
}
