"use client";

import React from "react";
import { ArrowRight, Mail, UserX } from "lucide-react";
import { BrandMark } from "@/components/BrandLogo";
import { contactHref, initials, type StudioBrand } from "@/lib/brand";
import Link from "next/link";
import { LEGAL_ROUTES } from "@/lib/legal";

/** Logo du studio : image déposée, sinon initiales sur la couleur du studio. */
export function StudioLogo({ studio, size = "md" }: { studio: StudioBrand; size?: "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "w-14 h-14 text-lg rounded-2xl" : size === "sm" ? "w-8 h-8 text-xs rounded-lg" : "w-11 h-11 text-base rounded-2xl";
  if (studio.logo_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={studio.logo_url} alt="" className={`${box} object-contain bg-white border border-stone shrink-0`} />
    );
  }
  return (
    <span aria-hidden="true" className={`${box} bg-brandStrong text-white font-extrabold grid place-items-center shrink-0`}>
      {initials(studio.name)}
    </span>
  );
}

/** En-tête de la page client aux couleurs du studio. */
export function StudioHeader({ studio, actions }: { studio: StudioBrand; actions?: React.ReactNode }) {
  return (
    <header className="bg-surface border-b border-stone">
      <div className="h-1 bg-brand" aria-hidden="true" />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <StudioLogo studio={studio} />
          <div className="leading-tight min-w-0">
            <span className="block font-bold text-lg text-ink truncate">{studio.name}</span>
            <span className="block text-xs text-muted truncate">{studio.tagline || "Espace d’écoute et de validation"}</span>
          </div>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 text-sm text-muted">
          <UserX className="w-4 h-4" aria-hidden="true" />
          Aucun compte requis
        </span>
        {actions}
      </div>
    </header>
  );
}

/** Pied de page client : contact du studio et mention discrète de .wave. */
/** « Envoyé avec .wave » : invitation discrète, en bas de la page d'écoute, à essayer .wave (vers /testeur). */
export function SentWithWave() {
  return (
    <aside aria-label="Envoyé avec .wave" data-sent-with-wave="" className="max-w-5xl mx-auto px-4 sm:px-6 pt-2 pb-6">
      <Link
        href="/testeur?via=client"
        className="group flex items-center gap-3 p-4 rounded-2xl border border-stone bg-surface hover:border-stoneStrong transition"
      >
        <BrandMark size={40} />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-wide text-muted">Envoyé avec .wave</span>
          <span className="block text-sm font-semibold text-ink">Tu es ingé son ou beatmaker ? Reçois les retours de tes clients à la seconde près.</span>
        </span>
        <span className="shrink-0 inline-flex items-center gap-1 min-h-[40px] px-3 rounded-full bg-ink text-onInk text-sm font-bold">
          Essayer
          <ArrowRight className="tp-arrow w-4 h-4" aria-hidden="true" />
        </span>
      </Link>
    </aside>
  );
}

export function StudioFooter({ studio, className = "" }: { studio: StudioBrand; className?: string }) {
  const href = contactHref(studio.contact);
  return (
    <footer className={`border-t border-stone bg-surface ${className}`}>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-3 text-sm">
        {studio.contact ? (
          <p className="flex items-center gap-2 text-ink min-w-0">
            <Mail className="w-4 h-4 text-brandText shrink-0" aria-hidden="true" />
            <span className="text-muted">Une question ?</span>
            {href ? (
              <a href={href} className="font-semibold text-brandText underline underline-offset-2 break-all" target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">
                {studio.contact}
              </a>
            ) : (
              <span className="font-semibold break-all">{studio.contact}</span>
            )}
          </p>
        ) : (
          <span />
        )}
        <p className="text-xs text-muted">
          Propulsé par .wave ·{" "}
          <Link href={LEGAL_ROUTES.privacy} className="underline underline-offset-2 hover:text-ink">
            Confidentialité
          </Link>
        </p>
      </div>
    </footer>
  );
}
