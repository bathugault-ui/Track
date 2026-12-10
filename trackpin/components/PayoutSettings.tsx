"use client";

import React, { useEffect, useId, useState } from "react";
import { CheckCircle2, Clock, ExternalLink, Landmark, RefreshCw } from "lucide-react";
import Dialog from "@/components/Dialog";
import { PAYOUT_COUNTRY_LABELS, type PayoutStatus } from "@/lib/payouts";

interface PayoutSettingsProps {
  open: boolean;
  onClose: () => void;
  status: PayoutStatus;
  /** Ouvre (ou reprend) l'inscription Stripe. */
  onConnect: (country: string) => Promise<void>;
  /** Ouvre l'espace Stripe du studio (versements, remboursements). */
  onOpenStripe: () => Promise<void>;
  /** Relit l'état du compte chez Stripe. */
  onRefresh: () => Promise<void>;
  /** Mode démo : rien n'est envoyé à Stripe. */
  demo?: boolean;
}

const STEPS = [
  "Stripe vous demande votre identité et l’IBAN de votre compte pro (environ 5 minutes).",
  "Vos clients paient le master par carte, sur une page Stripe à votre nom.",
  "L’argent arrive sur votre compte bancaire ; TrackPin débloque le master tout seul.",
];

/** « Recevoir les paiements » : chaque studio relie son propre compte Stripe. */
export default function PayoutSettings({ open, onClose, status, onConnect, onOpenStripe, onRefresh, demo }: PayoutSettingsProps) {
  const [country, setCountry] = useState(status.country || "FR");
  const [busy, setBusy] = useState<"" | "connect" | "stripe" | "refresh">("");
  const [error, setError] = useState("");
  const countryId = useId();

  useEffect(() => {
    if (!open) return;
    setError("");
    setBusy("");
    setCountry(status.country || "FR");
  }, [open, status.country]);

  const run = async (kind: "connect" | "stripe" | "refresh", fn: () => Promise<void>) => {
    setBusy(kind);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Stripe n’a pas répondu. Réessayez dans un instant.");
    } finally {
      setBusy("");
    }
  };

  const fee =
    status.feePercent && status.feePercent > 0
      ? `Commission TrackPin : ${status.feePercent.toLocaleString("fr-FR")} % par paiement, plus les frais Stripe.`
      : "Aucune commission TrackPin : seuls les frais de carte de Stripe s’appliquent.";

  const primary = "inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-ink text-onInk text-sm font-semibold hover:bg-ink/90 disabled:opacity-60";
  const secondary =
    "inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-stone text-sm font-semibold text-ink hover:border-stoneStrong hover:bg-alabaster disabled:opacity-60";

  const stripeButton = (label: string) => (
    <button type="button" className={primary} disabled={Boolean(busy)} onClick={() => run("connect", () => onConnect(country))}>
      {busy === "connect" ? "Ouverture de Stripe…" : label}
      <ExternalLink className="w-4 h-4" aria-hidden="true" />
    </button>
  );
  const refreshButton = (
    <button type="button" className={secondary} disabled={Boolean(busy)} onClick={() => run("refresh", onRefresh)}>
      <RefreshCw className={`w-4 h-4 ${busy === "refresh" ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
      {busy === "refresh" ? "Vérification…" : "Actualiser"}
    </button>
  );

  let body: React.ReactNode;
  if (status.configured === false) {
    body = (
      <p className="text-sm text-ink">
        Le paiement en ligne n’est pas encore branché sur TrackPin. Vous pouvez déjà fixer vos prix : vos clients pourront payer dès
        qu’il sera ouvert.
      </p>
    );
  } else if (status.state === "active") {
    body = (
      <div className="space-y-4">
        <p className="flex items-start gap-3 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emeraldDeep" aria-hidden="true" />
          <span>
            <strong className="block">Paiements activés</strong>
            Vos clients peuvent régler leur master par carte
            {status.country && PAYOUT_COUNTRY_LABELS[status.country] ? ` · compte ${PAYOUT_COUNTRY_LABELS[status.country]}` : ""}.
          </span>
        </p>
        {!status.payoutsEnabled && (
          <p className="text-sm text-muted">
            Les virements vers votre banque s’ouvriront dès que Stripe aura fini ses vérifications. Les paiements reçus d’ici là vous
            attendent.
          </p>
        )}
        <p className="text-sm text-muted">{fee}</p>
        <button type="button" className={primary} disabled={Boolean(busy)} onClick={() => run("stripe", onOpenStripe)}>
          {busy === "stripe" ? "Ouverture…" : "Mes versements sur Stripe"}
          <ExternalLink className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    );
  } else if (status.state === "review") {
    body = (
      <div className="space-y-4">
        <p className="flex items-start gap-3 p-4 rounded-2xl bg-surface border border-stone text-sm text-ink">
          <Clock className="w-5 h-5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            <strong className="block">Stripe vérifie vos informations</strong>
            Cela prend en général quelques minutes. Vous recevrez un e-mail de Stripe si quelque chose manque.
          </span>
        </p>
        <div className="flex flex-wrap gap-2">{refreshButton}</div>
      </div>
    );
  } else if (status.state === "incomplete" || status.state === "restricted") {
    body = (
      <div className="space-y-4">
        <p className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
          <Clock className="w-5 h-5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            <strong className="block">
              {status.state === "incomplete" ? "Inscription à terminer" : "Stripe a besoin d’informations"}
            </strong>
            {status.state === "incomplete"
              ? "Reprenez là où vous vous êtes arrêté : vos réponses sont gardées."
              : "Tant qu’elles manquent, vos clients ne peuvent pas payer."}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          {stripeButton(status.state === "incomplete" ? "Reprendre sur Stripe" : "Compléter sur Stripe")}
          {refreshButton}
        </div>
      </div>
    );
  } else {
    body = (
      <div className="space-y-5">
        <ol className="space-y-3">
          {STEPS.map((s, i) => (
            <li key={s} className="flex gap-3 text-sm text-ink">
              <span
                aria-hidden="true"
                className="shrink-0 w-6 h-6 grid place-items-center rounded-full bg-alabaster border border-stone font-mono text-xs font-bold"
              >
                {i + 1}
              </span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <div>
          <label htmlFor={countryId} className="block text-sm font-semibold text-ink">
            Pays de votre activité
          </label>
          <select
            id={countryId}
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            aria-describedby={`${countryId}-hint`}
            className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl bg-surface border border-stoneStrong text-base text-ink"
          >
            {Object.entries(PAYOUT_COUNTRY_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
          <p id={`${countryId}-hint`} className="mt-1 text-xs text-muted">
            Il ne pourra plus être changé ensuite.
          </p>
        </div>
        <p className="text-sm text-muted">{fee}</p>
        {stripeButton("Continuer sur Stripe")}
      </div>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Recevoir les paiements"
      description="Vos clients vous paient directement : TrackPin ne garde jamais votre argent ni les cartes bancaires."
    >
      <div className="space-y-4">
        {(status.testMode || demo) && status.configured !== false && (
          <p className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-alabaster border border-stone text-xs font-semibold text-muted">
            <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
            {demo ? "Démo : rien n’est envoyé à Stripe" : "Mode test : aucun vrai paiement"}
          </p>
        )}
        {body}
        {error && (
          <p role="alert" className="text-sm text-vermilionInk">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
