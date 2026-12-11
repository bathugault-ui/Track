"use client";

import { useEffect, useState } from "react";
import { Quote } from "lucide-react";
import type { TrackProject } from "@/lib/types";

/** Sans nouvelle du studio depuis plus longtemps, on n'affiche plus rien. */
const WORKING_NOW_MS = 12 * 60 * 1000;
const WORKED_RECENTLY_MS = 24 * 3600 * 1000;

const ago = (ms: number) => {
  const min = Math.round(ms / 60000);
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  return `il y a ${h} h`;
};

const shortLabel = (v: string) => v.split("·")[0].trim();

/**
 * Haut de la page client :
 *  - « Studio Lumen travaille sur votre V3 en ce moment » (ou « a travaillé… il y a 2 h ») ;
 *  - le mot du studio pour la dernière version, à lire avant d'écouter.
 */
export default function StudioUpdate({ project, studioName, studioHere }: { project: TrackProject; studioName: string; studioHere: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(t);
  }, []);

  const latest = project.versions[project.versions.length - 1];
  const note = latest?.studio_note?.trim();

  // Le client a fini son tour sur la dernière version : le studio prépare la suivante
  const nextLabel =
    latest && project.feedback_sent_version && shortLabel(project.feedback_sent_version) === shortLabel(latest.label)
      ? `votre V${project.versions.length + 1}`
      : "votre projet";
  const since = project.studio_working_at ? now - new Date(project.studio_working_at).getTime() : Infinity;
  let working: string | null = null;
  if (!project.approved_at) {
    if (studioHere || since < WORKING_NOW_MS) working = `${studioName} travaille sur ${nextLabel} en ce moment`;
    else if (since < WORKED_RECENTLY_MS) working = `${studioName} a travaillé sur ${nextLabel} ${ago(since)}`;
  }
  const live = working?.endsWith("en ce moment");

  if (!working && !note) return null;
  return (
    <div className="mb-5 grid gap-3" data-studio-update="">
      {working && (
        <p role="status" className="inline-flex items-center gap-2.5 self-start px-3.5 py-2 rounded-full bg-surface border border-stone text-sm text-ink">
          <span className="relative flex w-2.5 h-2.5" aria-hidden="true">
            {live && <span className="motion-safe:animate-ping absolute inset-0 rounded-full bg-emerald-500 opacity-60" />}
            <span className={`relative w-2.5 h-2.5 rounded-full ${live ? "bg-emerald-500" : "bg-stoneStrong"}`} />
          </span>
          <span>
            <span className="font-semibold">{working.slice(0, studioName.length)}</span>
            {working.slice(studioName.length)}
          </span>
        </p>
      )}
      {note && latest && (
        <figure data-studio-note="" className="relative p-4 pl-5 rounded-2xl bg-surface border border-stone">
          <span className="absolute left-0 top-4 bottom-4 w-1 rounded-full bg-brandStrong" aria-hidden="true" />
          <figcaption className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
            <Quote className="w-3.5 h-3.5" aria-hidden="true" />
            Le mot du studio · {shortLabel(latest.label)}
          </figcaption>
          <blockquote className="mt-1.5 text-base leading-relaxed text-ink whitespace-pre-line">{note}</blockquote>
          <p className="mt-1.5 text-sm text-muted">— {studioName}</p>
        </figure>
      )}
    </div>
  );
}
