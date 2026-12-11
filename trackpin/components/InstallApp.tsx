"use client";

import { useEffect, useState } from "react";
import { Download, EllipsisVertical, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import { BrandMark } from "@/components/BrandLogo";
import { isSupabaseConfigured } from "@/lib/supabase";
import { isIOS, isStandalone } from "@/lib/pushClient";
import IosInstallGuide from "@/components/IosInstallGuide";

const DISMISS_KEY = "wave-install-dismissed";

type Device = "ios" | "android" | "desktop";
const detectDevice = (): Device => {
  if (typeof navigator === "undefined") return "desktop";
  if (isIOS()) return "ios";
  if (/android/i.test(navigator.userAgent)) return "android";
  return "desktop";
};

/**
 * Bandeau « Installer l'app » du tableau de bord.
 * Android / ordinateur (Chrome, Edge) : ouvre la vraie fenêtre d'installation.
 * iPhone : Apple n'autorise pas d'installer depuis un bouton, on montre les 2 gestes à faire.
 * Caché une fois l'app installée ou si le studio a choisi « Plus tard ».
 */
export default function InstallApp({
  variant = "studio",
  appLabel = ".wave",
  demo: forceDemo,
  className = "",
  compact = false,
  autoGuide = false,
}: {
  className?: string;
  /** Une seule ligne discrète (page client, sous le lecteur). */
  compact?: boolean;
  /** « client » : sur la page d'écoute, l'écoute s'ajoute à l'écran d'accueil (téléphones seulement). */
  /** « beta » : lien testeur, l'installation est l'étape 1 avant l'inscription. */
  variant?: "studio" | "client" | "beta";
  /** Sur iPhone, ouvre tout de suite les 2 gestes d'installation (Apple n'a pas de bouton). */
  autoGuide?: boolean;
  appLabel?: string;
  demo?: boolean;
} = {}) {
  const demo = forceDemo || !isSupabaseConfigured;
  const client = variant === "client";
  const beta = variant === "beta";
  const dismissKey = client ? `${DISMISS_KEY}-client` : DISMISS_KEY;
  const [visible, setVisible] = useState(false);
  const [device, setDevice] = useState<Device>("desktop");
  const [guide, setGuide] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const d = detectDevice();
    setDevice(d);
    let dismissed = false;
    try {
      dismissed = !beta && localStorage.getItem(dismissKey) === "1";
    } catch {}
    const show = !isStandalone() && !dismissed && !(client && d === "desktop");
    setVisible(show);
    if (show && autoGuide && d === "ios") setGuide(true);
    const onInstalled = () => {
      if (!window.__waveInstall) setDone(true);
    };
    window.addEventListener("wave-install-ready", onInstalled);
    return () => window.removeEventListener("wave-install-ready", onInstalled);
  }, [client, beta, autoGuide, dismissKey]);

  const later = () => {
    try {
      if (!beta) localStorage.setItem(dismissKey, "1");
    } catch {}
    setVisible(false);
  };

  const install = async () => {
    const ev = typeof window !== "undefined" ? window.__waveInstall : null;
    if (ev && !demo) {
      await ev.prompt();
      const choice = await ev.userChoice.catch(() => ({ outcome: "dismissed" }));
      window.__waveInstall = null;
      if (choice.outcome === "accepted") setDone(true);
      return;
    }
    setGuide(true);
  };

  const guideDialog = (
      <Dialog
        open={guide}
        onClose={() => setGuide(false)}
        title={client ? "Ajouter à l’écran d’accueil" : "Installer .wave"}
        description={
          device === "ios"
            ? "Sur iPhone, ça se fait depuis Safari en deux gestes. Ensuite, les notifications peuvent être activées."
            : device === "android"
            ? "Depuis Chrome, en deux gestes."
            : "Depuis Chrome ou Edge, en un clic."
        }
      >
        {device === "ios" ? (
          <IosInstallGuide
            appName={appLabel}
            after={
              client
                ? "Ouvrez l’écoute depuis la nouvelle icône, puis touchez la cloche."
                : beta
                ? "Ouvrez .wave depuis la nouvelle icône : votre invitation vous y attend, créez votre compte."
                : "Ouvrez .wave depuis la nouvelle icône."
            }
          />
        ) : (
        <ol className="space-y-3">
          {(device === "android"
            ? [
                { icon: <EllipsisVertical className="w-5 h-5" aria-hidden="true" />, text: <>Touchez le menu <b>⋮</b> en haut à droite de Chrome.</> },
                { icon: <Download className="w-5 h-5" aria-hidden="true" />, text: <>Choisissez <b>Installer l’application</b> (ou « Ajouter à l’écran d’accueil »).</> },
                { icon: <BrandMark size={22} />, text: <>Ouvrez {client ? "l’écoute" : ".wave"} depuis la nouvelle icône{beta ? ", puis créez votre compte" : ""}.</> },
              ]
            : [
                { icon: <Download className="w-5 h-5" aria-hidden="true" />, text: <>Cliquez sur l’icône d’installation à droite de la barre d’adresse.</> },
                { icon: <BrandMark size={22} />, text: <>.wave s’ouvre dans sa propre fenêtre, comme une app.</> },
              ]
          ).map((s, i) => (
            <li key={i} className="flex items-center gap-3 p-3 rounded-2xl border border-stone bg-surface">
              <span className="grid place-items-center w-8 h-8 shrink-0 rounded-full bg-ink text-onInk text-sm font-bold">{i + 1}</span>
              <span className="flex-1 text-sm text-ink">{s.text}</span>
              <span className="shrink-0 text-ink">{s.icon}</span>
            </li>
          ))}
        </ol>
        )}
        {demo && (
          <p className="mt-3 text-xs text-muted">Aperçu : l’installation se fera depuis le vrai site .wave, une fois en ligne.</p>
        )}
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setGuide(false)}
            className="min-h-[44px] px-5 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90"
          >
            J’ai compris
          </button>
        </div>
      </Dialog>
  );

  if (!visible) return null;
  if (compact && !done) {
    return (
      <>
        <section
          aria-label="Ajouter à l’écran d’accueil"
          className={`flex items-center gap-2 pl-3 pr-1 py-1 rounded-2xl border border-stone bg-surface ${className}`}
        >
          <BrandMark size={28} />
          <p className="min-w-0 flex-1 text-sm text-ink leading-tight">Retrouvez ce mix en un geste</p>
          <button
            type="button"
            onClick={install}
            className="shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full bg-ink text-onInk text-sm font-semibold"
          >
            <Download className="w-4 h-4" aria-hidden="true" /> Ajouter
          </button>
          <button
            type="button"
            onClick={later}
            aria-label="Plus tard"
            title="Plus tard"
            className="shrink-0 grid place-items-center w-11 h-11 rounded-full text-muted hover:text-ink"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </section>
        {guideDialog}
      </>
    );
  }
  const where = device === "desktop" ? "cet ordinateur" : "votre téléphone";

  return (
    <>
      <section
        aria-label={client ? "Ajouter à l’écran d’accueil" : "Installer l’app"}
        className={`relative flex flex-wrap items-center gap-3 pl-3 pr-12 py-3 rounded-2xl bg-pop text-jet ${className}`}
      >
        <BrandMark size={44} />
        <div className="min-w-0 flex-1 basis-48">
          {done ? (
            <>
              <p className="text-sm font-bold">{client ? "C’est ajouté" : ".wave est installée"}</p>
              <p className="text-sm text-jet/75">
                {client
                  ? "Ouvrez l’écoute depuis son icône, puis touchez la cloche pour être prévenu."
                  : beta
                  ? "Ouvrez-la depuis son icône : votre invitation vous y attend, créez votre compte."
                  : "Ouvrez-la depuis son icône, puis activez les notifications dans « Alertes »."}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-bold">
                {beta ? `Étape 1 · Installez .wave sur ${where}` : client ? "Ajoutez cette écoute à votre écran d’accueil" : `Installez .wave sur ${where}`}
              </p>
              <p className="text-sm text-jet/75">
                {client
                  ? "Revenez à votre mix en un geste et soyez prévenu à chaque nouvelle version."
                  : beta
                  ? "Puis ouvrez-la et créez votre compte : votre invitation suit. Vous serez prévenu à chaque note d’un client."
                  : "Une icône sur l’écran d’accueil, plein écran, et les notifications des clients."}
              </p>
            </>
          )}
        </div>
        {!done && (
          <button
            type="button"
            onClick={install}
            className="shrink-0 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full bg-jet text-white text-sm font-bold hover:bg-jet/85"
          >
            <Download className="w-4 h-4" aria-hidden="true" /> {client ? "Ajouter" : "Installer l’app"}
          </button>
        )}
        <button
          type="button"
          onClick={later}
          aria-label={done ? "Fermer" : "Plus tard"}
          title={done ? "Fermer" : "Plus tard"}
          className="absolute top-1 right-1 grid place-items-center w-11 h-11 rounded-full text-jet/70 hover:text-jet"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </section>

      {guideDialog}
    </>
  );
}
