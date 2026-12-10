"use client";

import React, { useState } from "react";
import { BellOff, BellRing } from "lucide-react";

/**
 * Bandeau ouvert par le lien « Ne plus recevoir d'e-mails » (?emails=stop).
 * Le désabonnement demande un clic de confirmation : les messageries qui ouvrent
 * automatiquement les liens (anti-spam) ne désabonnent donc personne par erreur.
 */
export default function EmailPreferenceBanner({
  projectTitle,
  initiallyEnabled,
  onChange,
  onClose,
}: {
  projectTitle: string;
  initiallyEnabled: boolean;
  onChange: (enabled: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [state, setState] = useState<"ask" | "off" | "on">(initiallyEnabled ? "ask" : "off");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const apply = async (enabled: boolean) => {
    setBusy(true);
    setError("");
    try {
      await onChange(enabled);
      setState(enabled ? "on" : "off");
    } catch {
      setError("La modification n’a pas pu être enregistrée. Réessayez dans un instant.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="email-pref-title" className="mb-5 p-4 rounded-2xl bg-surface border border-stone">
      <div className="flex items-start gap-3">
        {state === "on" ? (
          <BellRing className="w-5 h-5 mt-0.5 shrink-0 text-emeraldDeep" aria-hidden="true" />
        ) : (
          <BellOff className="w-5 h-5 mt-0.5 shrink-0 text-muted" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1" aria-live="polite">
          <h2 id="email-pref-title" className="text-base font-bold text-ink">
            {state === "ask" ? "Ne plus recevoir d’e-mails ?" : state === "off" ? "E-mails désactivés" : "E-mails réactivés"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {state === "ask"
              ? `Vous ne serez plus prévenu des nouvelles versions et réponses pour « ${projectTitle} ». Le lien d’écoute reste valable.`
              : state === "off"
              ? `C’est noté : plus aucun e-mail pour « ${projectTitle} ». Votre lien d’écoute reste valable.`
              : "Vous serez de nouveau prévenu des nouveautés de ce projet."}
          </p>
          {error && (
            <p role="alert" className="mt-2 text-sm text-vermilionInk">
              {error}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {state === "ask" && (
              <>
                <button
                  type="button"
                  onClick={() => apply(false)}
                  disabled={busy}
                  className="min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90 disabled:opacity-50"
                >
                  {busy ? "…" : "Me désabonner"}
                </button>
                <button type="button" onClick={onClose} className="min-h-[44px] px-3 rounded-full text-sm font-semibold text-muted hover:text-ink">
                  Annuler
                </button>
              </>
            )}
            {state === "off" && (
              <button
                type="button"
                onClick={() => apply(true)}
                disabled={busy}
                className="min-h-[44px] px-4 rounded-full border border-stone text-sm font-semibold text-ink hover:border-stoneStrong disabled:opacity-50"
              >
                {busy ? "…" : "Réactiver les e-mails"}
              </button>
            )}
            {state !== "ask" && (
              <button type="button" onClick={onClose} className="min-h-[44px] px-3 rounded-full text-sm font-semibold text-muted hover:text-ink">
                Fermer
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
