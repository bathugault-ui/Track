"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import { CHANGELOG, LATEST_CHANGE } from "@/lib/changelog";

const KEY = "wave-news-seen";

const dateLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

/**
 * Bandeau « Nouveau » : la dernière mise à jour, affichée une fois par appareil.
 * `always` : démo, le bandeau s'affiche à chaque visite.
 */
export default function WhatsNew({ always = false }: { always?: boolean }) {
  const [show, setShow] = useState(false);
  const [allOpen, setAllOpen] = useState(false);

  useEffect(() => {
    if (!LATEST_CHANGE) return;
    if (always) return setShow(true);
    try {
      if (localStorage.getItem(KEY) !== LATEST_CHANGE.id) setShow(true);
    } catch {
      /* stockage indisponible : pas de bandeau */
    }
  }, [always]);

  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(KEY, LATEST_CHANGE.id);
    } catch {
      /* stockage indisponible */
    }
  };

  if (!show || !LATEST_CHANGE) return null;
  const preview = LATEST_CHANGE.items.slice(0, 2);

  return (
    <section aria-labelledby="news-title" className="relative px-4 py-4 sm:px-5 rounded-2xl bg-pop/15 border border-pop/60">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Fermer les nouveautés"
        className="absolute top-1.5 right-1.5 w-11 h-11 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-surface"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
      <p className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-pop text-jet text-xs font-bold">
        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Nouveau · {dateLabel(LATEST_CHANGE.date)}
      </p>
      <h2 id="news-title" className="mt-2 pr-10 text-base font-bold text-ink">
        {LATEST_CHANGE.title}
      </h2>
      <ul className="mt-1.5 space-y-1 text-sm text-ink list-disc pl-5">
        {preview.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setAllOpen(true)}
          className="min-h-[44px] px-4 rounded-full border border-stone bg-surface text-sm font-semibold text-ink hover:bg-alabaster"
        >
          Tout voir
        </button>
        <button type="button" onClick={dismiss} className="min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90">
          OK, compris
        </button>
      </div>

      <Dialog open={allOpen} onClose={() => setAllOpen(false)} title="Nouveautés">
        <div className="space-y-5">
          {CHANGELOG.map((c) => (
            <article key={c.id}>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{dateLabel(c.date)}</p>
              <h3 className="mt-0.5 text-base font-bold text-ink">{c.title}</h3>
              <ul className="mt-1.5 space-y-1.5 text-sm text-ink list-disc pl-5">
                {c.items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setAllOpen(false);
              dismiss();
            }}
            className="min-h-[44px] px-5 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90"
          >
            OK, compris
          </button>
        </div>
      </Dialog>
    </section>
  );
}
