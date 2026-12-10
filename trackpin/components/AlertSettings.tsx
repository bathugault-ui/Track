"use client";

import PhoneNotifications from "@/components/PhoneNotifications";
import React, { useEffect, useId, useMemo, useState } from "react";
import { Eye } from "lucide-react";
import Dialog from "@/components/Dialog";
import { isEmailAddress } from "@/lib/emailTemplates";
import {
  STUDIO_ALERT_KINDS,
  STUDIO_ALERT_LABELS,
  buildStudioAlert,
  studioLinks,
  type StudioAlertKind,
} from "@/lib/studioAlertTemplates";

export interface AlertPrefs {
  /** Adresse de réception ; null = adresse du compte. */
  email: string | null;
  kinds: StudioAlertKind[];
}

export const DEFAULT_ALERT_PREFS: AlertPrefs = { email: null, kinds: [...STUDIO_ALERT_KINDS] };

interface AlertSettingsProps {
  open: boolean;
  onClose: () => void;
  prefs: AlertPrefs;
  /** Adresse du compte (utilisée si aucune autre n'est choisie). */
  accountEmail?: string | null;
  onSave: (prefs: AlertPrefs) => Promise<void>;
}

const SAMPLE: Record<StudioAlertKind, { body?: string; timecode?: string; versionLabel?: string; amountLabel?: string }> = {
  note: { body: "Sur le refrain, la voix est un peu en retrait, on peut la remonter ?", timecode: "1:42", versionLabel: "V2 · Master" },
  message: { body: "Hello ! Tu peux m’envoyer aussi une version instrumentale pour les lives ?" },
  approved: { versionLabel: "V3 · Final" },
  paid: { amountLabel: "150,00 €" },
};

/** « Te prévenir toi aussi » : choix des alertes e-mail du studio et aperçu de chaque e-mail. */
export default function AlertSettings({ open, onClose, prefs, accountEmail, onSave }: AlertSettingsProps) {
  const [kinds, setKinds] = useState<StudioAlertKind[]>(prefs.kinds);
  const [email, setEmail] = useState(prefs.email || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [previewKind, setPreviewKind] = useState<StudioAlertKind | null>(null);
  const emailId = useId();

  useEffect(() => {
    if (!open) return;
    setKinds(prefs.kinds);
    setEmail(prefs.email || "");
    setError("");
    setPreviewKind(null);
  }, [open, prefs]);

  const preview = useMemo(() => {
    if (!previewKind) return null;
    const origin = typeof window !== "undefined" ? window.location.origin : "https://trackpin.app";
    return buildStudioAlert({
      kind: previewKind,
      projectTitle: "Nuit Blanche — Single",
      clientName: "Lucas",
      ...SAMPLE[previewKind],
      ...studioLinks(origin, "exemple", previewKind === "message" ? "messages" : previewKind === "note" ? "notes" : "approval"),
    });
  }, [previewKind]);

  const toggle = (k: StudioAlertKind) =>
    setKinds((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : STUDIO_ALERT_KINDS.filter((x) => x === k || prev.includes(x))));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (value && !isEmailAddress(value)) {
      setError("Adresse e-mail invalide.");
      document.getElementById(emailId)?.focus();
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({ email: value || null, kinds });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "L’enregistrement a échoué.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Mes alertes"
      description="Soyez prévenu quand un client agit sur vos projets : notification sur le téléphone et e-mail. Plusieurs retours rapprochés arrivent en une seule alerte."
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <PhoneNotifications />
        <fieldset>
          <legend className="block text-sm font-semibold text-ink mb-2">M’alerter quand…</legend>
          <ul className="bg-surface border border-stone rounded-2xl divide-y divide-stone">
            {STUDIO_ALERT_KINDS.map((k) => {
              const on = kinds.includes(k);
              const id = `alert-${k}`;
              return (
                <li key={k} className="flex items-center gap-3 px-3.5 py-2.5">
                  <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                    <span className="block text-sm font-semibold text-ink">{STUDIO_ALERT_LABELS[k].label}</span>
                    <span className="block text-xs text-muted">{STUDIO_ALERT_LABELS[k].hint}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setPreviewKind(previewKind === k ? null : k)}
                    aria-pressed={previewKind === k}
                    aria-label={`Voir l’e-mail « ${STUDIO_ALERT_LABELS[k].label} »`}
                    className={`w-11 h-11 shrink-0 grid place-items-center rounded-full hover:bg-alabaster ${previewKind === k ? "text-ink bg-alabaster" : "text-muted"}`}
                  >
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <label htmlFor={id} className="relative inline-flex shrink-0 cursor-pointer p-2.5 -m-2.5">
                    <input
                      id={id}
                      type="checkbox"
                      role="switch"
                      checked={on}
                      onChange={() => toggle(k)}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`w-11 h-6 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-[var(--focus)] ${
                        on ? "bg-brandStrong" : "bg-stoneStrong"
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`absolute top-3 left-3 w-5 h-5 rounded-full bg-white shadow transition ${on ? "translate-x-5" : ""}`}
                    />
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>

        {preview && previewKind && (
          <div>
            <p className="text-sm text-muted">
              <span className="font-semibold text-ink">Objet :</span> {preview.subject}
            </p>
            <iframe
              title={`Aperçu de l’e-mail « ${STUDIO_ALERT_LABELS[previewKind].label} »`}
              srcDoc={preview.html}
              sandbox=""
              className="mt-2 w-full h-[360px] rounded-2xl border border-stone bg-white"
            />
          </div>
        )}

        <div>
          <label htmlFor={emailId} className="block text-sm font-semibold text-ink">
            Recevoir les alertes sur
          </label>
          <input
            id={emailId}
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            maxLength={254}
            placeholder={accountEmail || "vous@studio.fr"}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={`${emailId}-hint`}
            className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl bg-surface border border-stoneStrong text-base text-ink placeholder:text-muted"
          />
          <p id={`${emailId}-hint`} className="mt-1 text-xs text-muted">
            {accountEmail ? `Laissez vide pour utiliser l’adresse du compte (${accountEmail}).` : "Laissez vide pour utiliser l’adresse du compte."}
            {" "}Elle n’est jamais montrée à vos clients.
          </p>
        </div>

        {kinds.length === 0 && (
          <p className="text-sm text-muted">Aucune alerte : vous verrez les nouveautés seulement dans votre tableau de bord.</p>
        )}
        {error && (
          <p role="alert" className="text-sm text-vermilionInk">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-[44px] px-4 rounded-full text-sm font-semibold text-muted hover:text-ink">
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90 disabled:opacity-60"
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
