"use client";

import { useEffect, useState } from "react";
import { BellRing, Download, Share, Smartphone } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase";
import { disablePush, enablePush, getPushState, isIOS, isStandalone, testPush, type PushState } from "@/lib/pushClient";
import { BrandMark } from "@/components/BrandLogo";
import IosInstallGuide from "@/components/IosInstallGuide";

interface Props {
  /** Page d'écoute d'un client : les notifications concernent ce projet. */
  clientToken?: string;
  /** Force la simulation (projet de démonstration). */
  demo?: boolean;
  /** Ce que la notification annonce, sous le titre. */
  description?: string;
  /** Notification simulée (aperçu). */
  fake?: { title: string; body: string };
  /** Message affiché après l'activation. */
  enabledInfo?: string;
  /** Nom sous l'icône de l'écran d'accueil (guide iPhone). */
  appLabel?: string;
}

const isPhone = () =>
  typeof navigator !== "undefined" && (isIOS() || /Android|Mobile/i.test(navigator.userAgent));

/**
 * « Notifications sur cet appareil » (téléphone ou ordinateur) : installer l'app et activer les notifications push.
 * Pour le studio (session) ou pour le client d'un projet (lien d'écoute).
 * Hors ligne de production (aperçu de démonstration), tout est simulé.
 */
export default function PhoneNotifications({
  clientToken,
  demo: forceDemo,
  description = "Notes, messages, retours envoyés, validation et paiement : vous êtes prévenu tout de suite, même app fermée.",
  fake: fakeMsg = { title: ".wave · Nuit Blanche", body: "Lucas a envoyé ses retours · tour 1 sur 2" },
  enabledInfo = "Notifications activées. Une notification d’essai arrive.",
  appLabel = ".wave",
}: Props) {
  const [showIosGuide, setShowIosGuide] = useState(false);
  const demo = forceDemo || !isSupabaseConfigured;
  const [phone, setPhone] = useState(true);
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [canInstall, setCanInstall] = useState(false);
  const [fake, setFake] = useState(false);

  useEffect(() => {
    setPhone(isPhone());
    if (demo) {
      setState("off");
      return;
    }
    getPushState(clientToken).then(setState).catch(() => setState("unsupported"));
    const sync = () => setCanInstall(Boolean(window.__waveInstall) && !isStandalone());
    sync();
    window.addEventListener("wave-install-ready", sync);
    return () => window.removeEventListener("wave-install-ready", sync);
  }, [demo, clientToken]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ça n’a pas marché. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const showFake = () => {
    setFake(true);
    setTimeout(() => setFake(false), 4000);
  };

  const enable = () =>
    run(async () => {
      if (demo) {
        setState("on");
        showFake();
        return;
      }
      const next = await enablePush(clientToken);
      setState(next);
      if (next === "on") {
        setInfo(enabledInfo);
        await testPush(clientToken).catch(() => null);
      }
    });
  const disable = () => run(async () => setState(demo ? "off" : await disablePush(clientToken)));
  const test = () =>
    run(async () => {
      if (demo) return showFake();
      await testPush(clientToken);
      setInfo(`Notification envoyée : regardez ${phone ? "votre téléphone" : "le coin de votre écran"}.`);
    });
  const install = () =>
    run(async () => {
      const ev = window.__waveInstall;
      if (!ev) return;
      await ev.prompt();
      await ev.userChoice;
      window.__waveInstall = null;
      setCanInstall(false);
    });

  const btn = "inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full text-sm font-semibold transition disabled:opacity-60";

  return (
    <section aria-labelledby="phone-notif-title" className="rounded-2xl border border-stone bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="grid place-items-center w-10 h-10 shrink-0 rounded-xl bg-pop text-jet">
          <BellRing className="w-5 h-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 id="phone-notif-title" className="text-sm font-semibold text-ink">
            Notifications sur {phone ? "ce téléphone" : "cet ordinateur"}
          </h3>
          <p className="text-xs text-muted">{description}</p>
        </div>
      </div>

      <div className="mt-3">
        {state === "loading" && <p className="text-sm text-muted">Vérification…</p>}

        {(state === "ios-install" || showIosGuide) && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-ink">
              Sur iPhone, Apple demande d’ajouter d’abord {clientToken ? "cette écoute" : ".wave"} à l’écran d’accueil. C’est rapide :
            </p>
            <IosInstallGuide
              appName={appLabel}
              after={`Ouvrez ${clientToken ? "l’écoute" : ".wave"} depuis la nouvelle icône, touchez la cloche et activez les notifications.`}
            />
          </div>
        )}

        {state === "unsupported" && (
          <p className="text-sm text-muted">
            Ce navigateur ne gère pas les notifications. Sur Android, utilisez Chrome ; sur iPhone, Safari (iOS 16.4 ou plus) ; sur ordinateur, Chrome, Edge, Firefox ou Safari.
          </p>
        )}

        {state === "unconfigured" && (
          <p className="text-sm text-muted">Les notifications seront disponibles très bientôt.</p>
        )}

        {state === "denied" && (
          <p className="text-sm text-muted">
            {phone
              ? "Les notifications sont bloquées pour .wave. Autorisez-les dans les réglages du téléphone (Notifications › .wave), puis revenez ici."
              : "Les notifications sont bloquées pour ce site. Cliquez sur le cadenas à gauche de l’adresse, autorisez « Notifications », puis rechargez la page."}
          </p>
        )}

        {state === "off" && (
          <button type="button" onClick={enable} disabled={busy} className={`${btn} w-full bg-pop text-jet hover:bg-popSoft font-bold`}>
            <BellRing className="w-4 h-4" aria-hidden="true" /> {busy ? "Activation…" : "Activer les notifications"}
          </button>
        )}

        {state === "on" && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" /> Activées sur cet appareil
            </span>
            <span className="flex-1" />
            <span className="flex items-center gap-1">
            <button type="button" onClick={test} disabled={busy} className={`${btn} border border-stone text-ink hover:border-stoneStrong`}>
              Tester
            </button>
            <button type="button" onClick={disable} disabled={busy} className={`${btn} px-3 text-muted hover:text-ink`}>
              Désactiver
            </button>
            </span>
          </div>
        )}

        {canInstall && (
          <button type="button" onClick={install} disabled={busy} className={`${btn} mt-2 w-full border border-stone text-ink hover:border-stoneStrong`}>
            <Download className="w-4 h-4" aria-hidden="true" /> Installer l’app sur {phone ? "ce téléphone" : "cet ordinateur"}
          </button>
        )}
        {demo && state !== "ios-install" && (
          <button
            type="button"
            aria-expanded={showIosGuide}
            onClick={() => setShowIosGuide((v) => !v)}
            className="mt-2 block min-h-[44px] text-sm font-semibold text-ink underline underline-offset-4"
          >
            {showIosGuide ? "Masquer le guide iPhone" : "Sur iPhone : voir comment faire"}
          </button>
        )}
        {demo && (
          <p className="mt-2 text-xs text-muted inline-flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" /> Aperçu : la notification est simulée ici.
          </p>
        )}
        {info && <p className="mt-2 text-sm text-muted" role="status">{info}</p>}
        {error && (
          <p role="alert" className="mt-2 text-sm text-vermilionInk">
            {error}
          </p>
        )}
      </div>

      {fake && (
        <div
          role="status"
          className="fixed z-[80] left-3 right-3 top-3 sm:left-auto sm:w-[380px] flex items-center gap-3 p-3 rounded-2xl bg-[#F2F1EC] text-[#0B0B0C] shadow-2xl"
        >
          <BrandMark size={38} />
          <span className="text-sm leading-snug">
            <b>{fakeMsg.title}</b> <span className="text-[#5E5D58]">· maintenant</span>
            <br />
            {fakeMsg.body}
          </span>
        </div>
      )}
    </section>
  );
}
