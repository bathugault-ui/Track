"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ChevronRight,
  Euro,
  Hourglass,
  Link2,
  MessageCircle,
  MessagesSquare,
  Palette,
  Plus,
  Upload,
  Wrench,
} from "lucide-react";
import type { TrackProject } from "@/lib/types";
import { brandStyle, type StudioBrand } from "@/lib/brand";
import { StudioLogo } from "@/components/StudioBrand";
import { buildTasks, summarize, totals, type DashboardTask, type FocusTarget, type Stage, type TaskKind } from "@/lib/dashboard";

interface CreatorDashboardProps {
  projects: TrackProject[];
  onOpen: (projectId: string, focus?: FocusTarget) => void;
  onCopyLink: (project: TrackProject) => void;
  onNew: () => void;
  studio?: StudioBrand;
  onEditStudio?: () => void;
}

const euros = (cents: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(cents / 100);

function relativeDay(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0) return "aujourd’hui";
  if (days === 1) return "hier";
  if (days < 7) return `il y a ${days} jours`;
  return `le ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
}

const TASK_META: Record<TaskKind, { Icon: typeof AlertTriangle; tone: string }> = {
  preview_failed: { Icon: AlertTriangle, tone: "bg-orange-50 border-orange-200 text-vermilionInk" },
  master_missing: { Icon: Upload, tone: "bg-orange-50 border-orange-200 text-vermilionInk" },
  reply: { Icon: MessageCircle, tone: "bg-sky-50 border-sky-200 text-sky-800" },
  fix: { Icon: Wrench, tone: "bg-alabaster border-stone text-ink" },
  reapprove: { Icon: BadgeCheck, tone: "bg-amber-50 border-amber-200 text-amber-800" },
  collect: { Icon: Euro, tone: "bg-emerald-50 border-emerald-200 text-emerald-800" },
};

const STAGE_TONE: Record<Stage, string> = {
  review: "bg-alabaster text-ink border-stone",
  approved: "bg-amber-50 text-amber-800 border-amber-200",
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

const STEPS: { stage: Stage; label: string }[] = [
  { stage: "review", label: "Retours" },
  { stage: "approved", label: "Validé" },
  { stage: "paid", label: "Payé" },
];
const STAGE_ORDER: Record<Stage, number> = { review: 0, approved: 1, paid: 2 };

type Filter = "all" | Stage;

export default function CreatorDashboard({ projects, onOpen, onCopyLink, onNew, studio, onEditStudio }: CreatorDashboardProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const summaries = useMemo(
    () => projects.map(summarize).sort((a, b) => b.lastActivity.localeCompare(a.lastActivity)),
    [projects]
  );
  const tasks = useMemo(() => buildTasks(projects), [projects]);
  const t = useMemo(() => totals(projects), [projects]);
  const visible = summaries.filter((s) => filter === "all" || s.stage === filter);
  const count = (f: Filter) => (f === "all" ? summaries.length : summaries.filter((s) => s.stage === f).length);

  const runTask = (task: DashboardTask) => {
    const project = projects.find((p) => p.id === task.projectId);
    if (!project) return;
    if (task.kind === "collect" || task.kind === "reapprove") onCopyLink(project);
    else onOpen(project.id, task.focus);
  };

  if (projects.length === 0) {
    return (
      <section className="max-w-xl mx-auto text-center bg-white border border-stone rounded-3xl p-8 shadow-card">
        <h1 className="text-2xl font-extrabold text-ink">Bienvenue sur TrackPin</h1>
        <p className="mt-2 text-base text-muted">Déposez un premier mix pour le faire écouter à votre client.</p>
        <button
          type="button"
          onClick={onNew}
          className="mt-6 inline-flex items-center gap-2 min-h-[52px] px-6 rounded-xl bg-vermilionDeep text-white text-base font-bold hover:bg-vermilionInk"
        >
          <Plus className="w-5 h-5" aria-hidden="true" /> Créer mon premier projet
        </button>
      </section>
    );
  }

  const kpis = [
    { label: "Encaissé", value: euros(t.paidCents), Icon: CheckCircle2, tone: "text-emeraldDeep" },
    { label: "À encaisser", value: euros(t.pendingCents), Icon: Hourglass, tone: "text-amber-700" },
    { label: "Notes à traiter", value: String(t.openNotes), Icon: MessagesSquare, tone: "text-vermilionDeep" },
    { label: "Projets validés", value: `${t.approved} / ${t.total}`, Icon: BadgeCheck, tone: "text-ink" },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Tableau de bord</h1>
          <p className="mt-1 text-base text-muted">
            {tasks.length === 0 ? "Tout est à jour." : `${tasks.length} chose${tasks.length > 1 ? "s" : ""} à faire sur ${t.total} projet${t.total > 1 ? "s" : ""}.`}
          </p>
        </div>
        {studio && onEditStudio && (
          <button
            type="button"
            onClick={onEditStudio}
            style={brandStyle(studio.accent)}
            className="w-full sm:w-auto flex items-center gap-3 p-2.5 pr-4 rounded-2xl bg-white border border-stone shadow-card hover:border-stoneStrong text-left"
          >
            <StudioLogo studio={studio} />
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted">Ma page client</span>
              <span className="block text-sm font-semibold text-ink truncate">{studio.name}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Palette className="w-4 h-4" aria-hidden="true" /> Personnaliser
            </span>
          </button>
        )}
      </div>

      {/* Chiffres clés */}
      <section aria-label="Chiffres clés">
        <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {kpis.map(({ label, value, Icon, tone }) => (
            <li key={label} className="bg-white border border-stone rounded-2xl p-4 shadow-card">
              <Icon className={`w-5 h-5 ${tone}`} aria-hidden="true" />
              <p className="mt-2 font-mono text-2xl font-bold text-ink tabular-nums">{value}</p>
              <p className="text-sm text-muted">{label}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* À faire */}
        <section aria-labelledby="todo-title" className="min-w-0 lg:col-span-2 bg-white border border-stone rounded-3xl p-4 sm:p-6 shadow-card h-fit">
          <h2 id="todo-title" className="text-lg font-bold text-ink">
            À faire {tasks.length > 0 && <span className="text-muted font-semibold">({tasks.length})</span>}
          </h2>
          {tasks.length === 0 ? (
            <div className="mt-4 py-8 text-center rounded-2xl bg-emerald-50 border border-emerald-200">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emeraldDeep" aria-hidden="true" />
              <p className="mt-2 text-base font-semibold text-ink">Rien d’urgent</p>
              <p className="text-sm text-muted">Les retours, validations et paiements sont à jour.</p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {tasks.map((task) => {
                const { Icon, tone } = TASK_META[task.kind];
                return (
                  <li key={task.id} className="flex items-start gap-3 p-3 rounded-2xl border border-stone">
                    <span className={`w-10 h-10 shrink-0 rounded-xl border grid place-items-center ${tone}`} aria-hidden="true">
                      <Icon className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">{task.title}</p>
                      <p className="text-sm text-muted truncate">{task.projectTitle}</p>
                      <p className="text-xs text-muted mt-0.5">{task.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => runTask(task)}
                      className="shrink-0 inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl bg-ink text-white text-sm font-semibold hover:bg-black"
                    >
                      {(task.kind === "collect" || task.kind === "reapprove") && <Link2 className="w-4 h-4" aria-hidden="true" />}
                      {task.action}
                      <span className="sr-only"> : {task.projectTitle}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Projets */}
        <section aria-labelledby="projects-title" className="min-w-0 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="projects-title" className="text-lg font-bold text-ink">Projets</h2>
            <div role="group" aria-label="Filtrer les projets" className="flex max-w-full overflow-x-auto bg-white p-1 rounded-xl border border-stone">
              {(
                [
                  ["all", "Tous"],
                  ["review", "En révision"],
                  ["approved", "À encaisser"],
                  ["paid", "Terminés"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                  className={`min-h-[44px] px-3 rounded-lg text-sm font-semibold whitespace-nowrap transition ${
                    filter === id ? "bg-ink text-white" : "text-muted hover:text-ink"
                  }`}
                >
                  {label} <span className={filter === id ? "text-white/80" : ""}>{count(id)}</span>
                </button>
              ))}
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="mt-4 py-8 text-center text-sm text-muted bg-white rounded-2xl border border-dashed border-stoneStrong/60">
              Aucun projet dans cette catégorie.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {visible.map((s) => {
                const p = s.project;
                const step = STAGE_ORDER[s.stage];
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(p.id)}
                      className="w-full text-left p-4 rounded-2xl bg-white border border-stone shadow-card hover:border-stoneStrong transition"
                    >
                      <span className="flex items-start gap-3">
                        <span className="min-w-0 flex-1">
                          <span className="block text-base font-semibold text-ink truncate">{p.title}</span>
                          <span className="mt-0.5 block text-sm text-muted">
                            {p.price_cents === 0 ? "Gratuit" : euros(p.price_cents)} · {p.versions.length} version{p.versions.length > 1 ? "s" : ""}
                            {s.lastActivity && ` · ${relativeDay(s.lastActivity)}`}
                          </span>
                        </span>
                        <span className={`shrink-0 px-2.5 py-1 rounded-lg border text-xs font-semibold ${STAGE_TONE[s.stage]}`}>{s.stageLabel}</span>
                        <ChevronRight className="w-5 h-5 mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                      </span>

                      {/* Étapes : Retours → Validé → Payé */}
                      <span className="mt-3 flex items-center gap-1.5" aria-hidden="true">
                        {STEPS.map((st, i) => (
                          <span key={st.stage} className="flex-1">
                            <span className={`block h-1.5 rounded-full ${i <= step ? (s.stage === "paid" ? "bg-emerald-500" : i === step ? "bg-vermilion" : "bg-emerald-500") : "bg-stone"}`} />
                            <span className={`mt-1 block text-[11px] font-semibold ${i <= step ? "text-ink" : "text-muted"}`}>{st.label}</span>
                          </span>
                        ))}
                      </span>

                      {(s.openNotes > 0 || s.awaitingReply > 0 || (p.price_cents > 0 && p.has_master === false)) && (
                        <span className="mt-2 flex flex-wrap gap-2">
                          {s.awaitingReply > 0 && (
                            <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-sky-50 border border-sky-200 text-sky-800">
                              {s.awaitingReply} en attente de réponse
                            </span>
                          )}
                          {s.openNotes > 0 && (
                            <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-orange-50 border border-orange-200 text-vermilionInk">
                              {s.openNotes} note{s.openNotes > 1 ? "s" : ""} ouverte{s.openNotes > 1 ? "s" : ""}
                            </span>
                          )}
                          {p.price_cents > 0 && p.has_master === false && (
                            <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-alabaster border border-stone text-ink">Master manquant</span>
                          )}
                        </span>
                      )}
                      <span className="sr-only">
                        Étape : {s.stageLabel}. Ouvrir le projet.
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
