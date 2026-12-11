"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowDown,
  CheckCircle2,
  Download,
  EllipsisVertical,
  Share,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { BrandLogo, BrandMark } from "@/components/BrandLogo";
import IosInstallGuide from "@/components/IosInstallGuide";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { isBetaCodeShape, saveBetaCode, skipInstallThisVisit } from "@/lib/beta";
import { isIOS, isStandalone } from "@/lib/pushClient";
import { LEGAL } from "@/lib/legal";
import { ROUTES } from "@/lib/routes";

type Device = "ios" | "android" | "desktop";

/**
 * Lien direct « Installer .wave » : /installer ou /installer/<code d'invitation>.
 * La page ne sert qu'à installer l'app ; l'inscription se fait ensuite dans l'app,
 * qui s'ouvre sur l'invitation (manifeste ?beta=<code>).
 */
export default function InstallerPage() {
  const params = useParams<{ code?: string | string[] }>();
  const raw = params?.code;
  const code = String((Array.isArray(raw) ? raw[0] : raw) || "");
  const hasCode = code !== "";
  const next = hasCode ? `/beta/${code}` : ROUTES.signup;
  const router = useRouter();
  const demo = !isSupabaseConfigured;

  const [device, setDevice] = useState<Device | null>(null);
  const [state, setState] = useState<"checking" | "ok" | "invalid">(
    hasCode ? "checking" : "ok",
  );
  const [canPrompt, setCanPrompt] = useState(false);
  const [steps, setSteps] = useState(false);
  const [done, setDone] = useState(false);
  // iPhone : aucun site ne peut ouvrir « Sur l'écran d'accueil » (absent du menu Partager ouvert par une page).
  // Les gestes s'affichent donc d'emblée, avec un rappel qui pointe le bouton Partager de Safari.

  useEffect(() => {
    // Déjà dans l'app installée : on continue directement.
    if (isStandalone()) {
      router.replace(next);
      return;
    }
    setDevice(
      isIOS()
        ? "ios"
        : /android/i.test(navigator.userAgent)
          ? "android"
          : "desktop",
    );
    const sync = () => setCanPrompt(Boolean(window.__waveInstall));
    sync();
    window.addEventListener("wave-install-ready", sync);
    return () => window.removeEventListener("wave-install-ready", sync);
  }, [next, router]);

  useEffect(() => {
    if (!hasCode) return;
    let cancelled = false;
    const done = (ok: boolean) => {
      if (cancelled) return;
      if (ok) saveBetaCode(code);
      setState(ok ? "ok" : "invalid");
    };
    if (!isBetaCodeShape(code)) return done(false);
    if (!isSupabaseConfigured || !supabase) return done(true);
    supabase.rpc("check_beta_code", { p_code: code }).then(
      ({ data }) => done(data === true),
      () => done(false),
    );
    return () => {
      cancelled = true;
    };
  }, [code, hasCode]);

  const install = async () => {
    const ev = window.__waveInstall;
    if (ev && !demo) {
      await ev.prompt();
      const choice = await ev.userChoice.catch(() => ({
        outcome: "dismissed",
      }));
      window.__waveInstall = null;
      setCanPrompt(false);
      if (choice.outcome === "accepted") return setDone(true);
    }
    setSteps(true);
  };

  const after = hasCode
    ? "Ouvrez .wave depuis la nouvelle icône : votre invitation vous y attend, créez votre compte."
    : "Ouvrez .wave depuis la nouvelle icône.";

  return (
    <div className="min-h-screen flex flex-col">
      <header className="max-w-xl w-full mx-auto px-4 pt-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center min-h-[44px]"
          aria-label=".wave, accueil"
        >
          <BrandLogo markSize={40} />
        </Link>
        <ThemeToggle />
      </header>

      <main
        id="contenu"
        className={`flex-1 max-w-xl w-full mx-auto px-4 pt-8 ${device === "ios" ? "pb-40" : "pb-8"}`}
        data-installer
      >
        {state === "checking" || !device ? (
          <p role="status" className="text-base text-muted">
            Préparation de l’installation…
          </p>
        ) : state === "invalid" ? (
          <section className="bg-surface border border-stone rounded-2xl p-6">
            <h1 className="font-display uppercase text-4xl leading-[0.95] text-ink">
              Lien expiré
            </h1>
            <p className="mt-2 text-base text-muted">
              Ce lien d’installation n’est plus valable. Demandez le nouveau
              lien à la personne qui vous l’a envoyé, ou écrivez à{" "}
              <a
                className="font-semibold text-ink underline underline-offset-2"
                href={`mailto:${LEGAL.contactEmail}`}
              >
                {LEGAL.contactEmail}
              </a>
              .
            </p>
          </section>
        ) : (
          <>
            {hasCode && (
              <p className="inline-flex items-center px-3 py-1 rounded-full bg-pop text-jet text-sm font-bold">
                Bêta privée · gratuite
              </p>
            )}
            <h1 className="mt-4 font-display uppercase text-5xl sm:text-6xl leading-[0.92] text-ink tracking-tight">
              Installer .wave
            </h1>
            <p className="mt-3 font-serif text-xl text-muted">
              {device === "ios"
                ? "Depuis Safari, en deux gestes."
                : device === "android"
                  ? "Une icône sur votre écran d’accueil, en un geste."
                  : "Une fenêtre à part sur votre ordinateur, en un clic."}
            </p>

            <div
              role="group"
              aria-label="Votre appareil"
              className="mt-6 grid grid-cols-3 gap-1 p-1 rounded-full bg-surface border border-stone"
            >
              {(
                [
                  ["ios", "iPhone"],
                  ["android", "Android"],
                  ["desktop", "Ordinateur"],
                ] as const
              ).map(([d, label]) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={device === d}
                  onClick={() => {
                    setDevice(d);
                    setSteps(false);
                  }}
                  className={`min-h-[44px] rounded-full text-sm font-semibold ${device === d ? "bg-ink text-onInk" : "text-muted hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <section aria-label="Installation" className="mt-5">
              {device === "ios" ? (
                <>
                  <IosInstallGuide appName=".wave" after={after} />
                  <div className="fixed z-40 inset-x-0 bottom-3 flex justify-center px-4 pointer-events-none">
                    <p
                      role="status"
                      className="w-full max-w-sm flex items-center gap-2 px-4 py-3 rounded-2xl bg-pop text-jet text-sm font-semibold shadow-lg motion-safe:animate-bounce"
                    >
                      <Share className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span className="flex-1">
                        Touchez <b>Partager</b> dans la barre de Safari, juste
                        en dessous (ou <b>•••</b> puis Partager).
                      </span>
                      <ArrowDown
                        className="w-5 h-5 shrink-0"
                        aria-hidden="true"
                      />
                    </p>
                  </div>
                </>
              ) : done ? (
                <div
                  role="status"
                  className="flex gap-3 p-4 rounded-2xl bg-surface border border-stone"
                >
                  <CheckCircle2
                    className="w-6 h-6 shrink-0 text-emeraldDeep"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-base font-bold text-ink">
                      .wave est installée
                    </p>
                    <p className="text-sm text-muted">{after}</p>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={install}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[60px] px-6 rounded-full bg-ink text-onInk text-lg font-bold hover:bg-ink/90"
                  >
                    <Download className="w-5 h-5" aria-hidden="true" />{" "}
                    Installer .wave
                  </button>
                  {(steps || (!canPrompt && !demo)) && (
                    <ol
                      className="mt-4 space-y-3"
                      aria-label="Si la fenêtre d’installation ne s’ouvre pas"
                    >
                      {(device === "android"
                        ? [
                            {
                              icon: (
                                <EllipsisVertical
                                  className="w-5 h-5"
                                  aria-hidden="true"
                                />
                              ),
                              text: (
                                <>
                                  Touchez le menu <b>⋮</b> en haut à droite de
                                  Chrome.
                                </>
                              ),
                            },
                            {
                              icon: (
                                <Download
                                  className="w-5 h-5"
                                  aria-hidden="true"
                                />
                              ),
                              text: (
                                <>
                                  Choisissez <b>Installer l’application</b> (ou
                                  « Ajouter à l’écran d’accueil »).
                                </>
                              ),
                            },
                            {
                              icon: <BrandMark size={22} />,
                              text: <>{after}</>,
                            },
                          ]
                        : [
                            {
                              icon: (
                                <Download
                                  className="w-5 h-5"
                                  aria-hidden="true"
                                />
                              ),
                              text: (
                                <>
                                  Cliquez sur l’icône d’installation à droite de
                                  la barre d’adresse (Chrome ou Edge).
                                </>
                              ),
                            },
                            {
                              icon: <BrandMark size={22} />,
                              text: <>{after}</>,
                            },
                          ]
                      ).map((s, i) => (
                        <li
                          key={i}
                          className="flex items-center gap-3 p-3 rounded-2xl border border-stone bg-surface"
                        >
                          <span className="grid place-items-center w-8 h-8 shrink-0 rounded-full bg-ink text-onInk text-sm font-bold">
                            {i + 1}
                          </span>
                          <span className="flex-1 text-sm text-ink">
                            {s.text}
                          </span>
                          <span className="shrink-0 text-ink">{s.icon}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </>
              )}
              {demo && (
                <p className="mt-3 text-xs text-muted">
                  Aperçu : l’installation se fera depuis le vrai site .wave, une
                  fois en ligne.
                </p>
              )}
            </section>

            <Link
              href={next}
              onClick={skipInstallThisVisit}
              className="mt-8 inline-flex items-center min-h-[44px] text-sm font-semibold text-muted underline underline-offset-2 hover:text-ink"
            >
              Continuer sans installer
            </Link>
          </>
        )}
      </main>
    </div>
  );
}
