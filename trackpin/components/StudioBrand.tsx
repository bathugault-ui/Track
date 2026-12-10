"use client";

import React from "react";
import { Mail, UserX } from "lucide-react";
import { contactHref, initials, type StudioBrand } from "@/lib/brand";

/** Logo du studio : image déposée, sinon initiales sur la couleur du studio. */
export function StudioLogo({ studio, size = "md" }: { studio: StudioBrand; size?: "md" | "lg" }) {
  const box = size === "lg" ? "w-14 h-14 text-lg" : "w-11 h-11 text-base";
  if (studio.logo_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={studio.logo_url} alt="" className={`${box} rounded-2xl object-contain bg-white border border-stone shrink-0`} />
    );
  }
  return (
    <span aria-hidden="true" className={`${box} rounded-2xl bg-brandStrong text-white font-extrabold grid place-items-center shrink-0`}>
      {initials(studio.name)}
    </span>
  );
}

/** En-tête de la page client aux couleurs du studio. */
export function StudioHeader({ studio }: { studio: StudioBrand }) {
  return (
    <header className="bg-white border-b border-stone">
      <div className="h-1.5 bg-brand" aria-hidden="true" />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <StudioLogo studio={studio} />
          <div className="leading-tight min-w-0">
            <span className="block font-bold text-lg text-ink truncate">{studio.name}</span>
            <span className="block text-xs text-muted truncate">{studio.tagline || "Espace d’écoute et de validation"}</span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-alabaster border border-stone text-sm text-ink">
          <UserX className="w-4 h-4 text-muted" aria-hidden="true" />
          Aucun compte requis
        </span>
      </div>
    </header>
  );
}

/** Pied de page client : contact du studio et mention discrète de TrackPin. */
export function StudioFooter({ studio }: { studio: StudioBrand }) {
  const href = contactHref(studio.contact);
  return (
    <footer className="border-t border-stone bg-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-3 text-sm">
        {studio.contact ? (
          <p className="flex items-center gap-2 text-ink min-w-0">
            <Mail className="w-4 h-4 text-brandStrong shrink-0" aria-hidden="true" />
            <span className="text-muted">Une question ?</span>
            {href ? (
              <a href={href} className="font-semibold text-brandStrong underline underline-offset-2 break-all" target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">
                {studio.contact}
              </a>
            ) : (
              <span className="font-semibold break-all">{studio.contact}</span>
            )}
          </p>
        ) : (
          <span />
        )}
        <p className="text-xs text-muted">Propulsé par TrackPin</p>
      </div>
    </footer>
  );
}
