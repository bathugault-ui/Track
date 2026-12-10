import React from "react";
import Link from "next/link";
import { ArrowLeft, Disc3 } from "lucide-react";
import { LEGAL, LEGAL_ROUTES, type LegalField } from "@/lib/legal";

/** Valeur légale, ou repère « à compléter » bien visible tant qu'elle manque. */
export function L({ field, fallback }: { field: LegalField; fallback?: string }) {
  const value = LEGAL[field];
  if (value) return <>{value}</>;
  if (fallback) return <>{fallback}</>;
  return <mark className="px-1 rounded bg-amber-100 text-amber-900 font-semibold">[à compléter]</mark>;
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-ink/90">{children}</div>
    </section>
  );
}

export default function LegalPage({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  const links = [
    [LEGAL_ROUTES.notice, "Mentions légales"],
    [LEGAL_ROUTES.privacy, "Confidentialité"],
    [LEGAL_ROUTES.terms, "Conditions d’utilisation"],
  ] as const;
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-stone bg-surface">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2.5 min-h-[44px]" aria-label="TrackPin, retour à l’accueil">
            <span className="w-9 h-9 rounded-xl bg-vermilion text-white grid place-items-center" aria-hidden="true">
              <Disc3 className="w-[18px] h-[18px]" />
            </span>
            <span className="font-bold text-ink">TrackPin</span>
          </Link>
          <Link href="/" className="inline-flex items-center gap-1.5 min-h-[44px] px-2 text-sm font-semibold text-muted hover:text-ink">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Accueil
          </Link>
        </div>
      </header>
      <main id="contenu" className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink">{title}</h1>
        <p className="mt-2 text-sm text-muted">Dernière mise à jour : {LEGAL.updatedAt}</p>
        {intro && <p className="mt-4 text-base text-ink/90 leading-relaxed">{intro}</p>}
        {children}
      </main>
      <footer className="border-t border-stone">
        <nav aria-label="Documents légaux" className="max-w-3xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap gap-x-4 text-sm">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className="min-h-[44px] inline-flex items-center text-muted hover:text-ink underline-offset-2 hover:underline">
              {label}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}
