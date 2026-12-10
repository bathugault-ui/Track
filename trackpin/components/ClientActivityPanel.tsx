"use client";

import React from "react";
import { CheckCircle2, Circle, Eye } from "lucide-react";
import type { TrackProject } from "@/lib/types";
import { sinceLabel, summarizeActivity } from "@/lib/activity";

/** « Vu par le client » : dernière visite et versions réellement écoutées. Visible du studio seulement. */
export default function ClientActivityPanel({ project }: { project: TrackProject }) {
  const seen = summarizeActivity(project);
  const versions = [...project.versions].reverse();

  return (
    <section aria-labelledby="activity-title" className="p-4 sm:p-6">
      <h2 id="activity-title" className="flex items-center gap-2 text-base font-bold text-ink">
        <Eye className="w-5 h-5 text-muted" aria-hidden="true" /> Vu par le client
      </h2>

      {seen.lastSeen ? (
        <p className="mt-1.5 text-sm text-ink">
          <span className="font-semibold">Dernière visite {sinceLabel(seen.lastSeen)}</span>
          <span className="text-muted">
            {" "}
            · {seen.opens} visite{seen.opens > 1 ? "s" : ""}
          </span>
        </p>
      ) : (
        <p className="mt-1.5 text-sm text-muted">Lien pas encore ouvert. Le suivi commence à sa première visite.</p>
      )}

      {seen.needsNudge && (
        <p className="mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
          {seen.lastSeen
            ? `Pas revenu depuis ${seen.lastStudioAction?.kind === "version" ? "votre nouvelle version" : "votre réponse"}. Relancez-le avec le bouton ci-dessous.`
            : "Envoyez-lui le lien par e-mail ou copiez-le avec « Partager »."}
        </p>
      )}

      <ul className="mt-3 space-y-1.5" aria-label="Écoute des versions">
        {versions.map((v) => {
          const at = seen.heardAt[v.label];
          return (
            <li key={v.id} className="flex items-center gap-2 text-sm">
              {at ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emeraldDeep" aria-hidden="true" />
              ) : (
                <Circle className="w-4 h-4 shrink-0 text-muted" aria-hidden="true" />
              )}
              <span className="min-w-0 truncate font-medium text-ink">{v.label}</span>
              <span className={`ml-auto shrink-0 ${at ? "text-emerald-800" : "text-muted"}`}>
                {at ? `écoutée ${sinceLabel(at)}` : "pas encore écoutée"}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2.5 text-xs text-muted">Une écoute compte après 10 secondes. Vos propres visites ne sont pas comptées.</p>
    </section>
  );
}
