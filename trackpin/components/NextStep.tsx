"use client";

import React from "react";
import { ArrowRight, CheckCircle2, Share2 } from "lucide-react";
import { buildTasks, type DashboardTask } from "@/lib/dashboard";
import type { TrackProject } from "@/lib/types";

interface Props {
  project: TrackProject;
  /** Nom de l'artiste (« Lucas attend… »). */
  artistName?: string;
  onTask: (task: DashboardTask) => void;
  onShare: () => void;
}

/**
 * « Prochaine étape » en haut d'un projet : une phrase, un bouton.
 * Reprend la tâche la plus urgente du tableau de bord pour ce projet.
 */
export default function NextStep({ project, artistName, onTask, onShare }: Props) {
  if (project.versions.length === 0) return null; // la carte « Premier mix » s'en charge
  const tasks = buildTasks([project]);
  const task = tasks[0];
  const others = tasks.length - 1;
  const done = Boolean(project.approved_at) && (project.price_cents === 0 || project.is_paid);

  if (!task) {
    return (
      <section aria-label="Prochaine étape" className="mb-4 flex items-center gap-3 rounded-2xl border border-stone bg-surface px-4 py-3">
        <CheckCircle2 className="w-5 h-5 shrink-0 text-emeraldDeep" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm text-ink">
          {done ? (
            <strong className="font-semibold">Projet terminé{project.price_cents > 0 ? " et réglé" : ""}.</strong>
          ) : (
            <>
              <strong className="font-semibold">Rien à faire pour l’instant.</strong>{" "}
              <span className="text-muted">{artistName ? `${artistName} a` : "Votre client a"} son lien ; vous serez prévenu dès qu’il réagit.</span>
            </>
          )}
        </p>
        <button
          type="button"
          onClick={onShare}
          aria-label="Renvoyer le lien"
          className="shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full text-sm font-semibold text-ink hover:bg-alabaster"
        >
          <Share2 className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">Renvoyer le lien</span>
        </button>
      </section>
    );
  }

  return (
    <section aria-label="Prochaine étape" className="mb-4 rounded-2xl bg-pop/90 text-jet px-4 py-3.5">
      <p className="text-xs font-bold uppercase tracking-wide text-jet/70">Prochaine étape</p>
      <div className="mt-1 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">{task.title}</p>
          <p className="text-sm text-jet/80">
            {task.detail}
            {others > 0 && ` · Puis ${others} autre${others > 1 ? "s" : ""} chose${others > 1 ? "s" : ""}.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onTask(task)}
          className="shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-jet text-white text-sm font-bold"
        >
          {task.kind === "collect" || task.kind === "reapprove" ? "Relancer" : task.action} <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
