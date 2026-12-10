"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronRight,
  Euro,
  EyeOff,
  Link2,
  Mail,
  MessageCircle,
  Plus,
  Upload,
  Wrench,
} from "lucide-react";
import type { TrackProject } from "@/lib/types";
import { brandStyle, type StudioBrand } from "@/lib/brand";
import { StudioLogo } from "@/components/StudioBrand";
import { sinceLabel, summarizeActivity } from "@/lib/activity";
import { buildTasks, summarize, totals, type DashboardTask, type FocusTarget, type Stage, type TaskKind } from "@/lib/dashboard";

interface CreatorDashboardProps {
  projects: TrackProject[];
  onOpen: (projectId: string, focus?: FocusTarget) => void;
  onCopyLink: (project: TrackProject) => void;
  onNew: () => void;
  studio?: StudioBrand;
  onEditStudio?: () => void;
  /** « Mes alertes » : e-mails au studio quand un client agit. */
  onEditAlerts?: () => void;
  alertsOn?: boolean;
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
  preview_failed: { Icon: AlertTriangle, tone: "text-vermilionInk" },
  master_missing: { Icon: Upload, tone: "text-vermilionInk" },
  message: { Icon: Mail, tone: "text-vermilionInk" },
  reply: { Icon: MessageCircle, tone: "text-sky-700" },
  fix: { Icon: Wrench, tone: "text-muted" },
  reapprove: { Icon: BadgeCheck, tone: "text-amber-700" },
  collect: { Icon: Euro, tone: "text-emeraldDeep" },
  nudge: { Icon: EyeOff, tone: "text-amber-700" },
};

const STAGE_DOT: Record<Stage, string> = { review: "bg-vermilion", approved: "bg-amber-500", paid: "bg-emerald-500" };
const STAGE_TEXT: Record<Stage, string> = { review: "text-muted", approved: "text-amber-800", paid: "text-emerald-800" };

type Filter = "all" | Stage;

export default function CreatorDashboard({
  projects,
  onOpen,
  onCopyLink,
  onNew,
  studio,
  onEditStudio,
  onEditAlerts,
  alertsOn = true,
}: CreatorDashboardProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [showAllTasks, setShowAllTasks] = useState(false);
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
      <section className="max-w-xl mx-auto text-center bg-surface border border-stone rounded-2xl p-8">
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
    { label: "Encaissé", value: euros(t.paidCents) },
    { label: "À encaisser", value: euros(t.pendingCents) },
    { label: "Notes à traiter", value: String(t.openNotes) },
    { label: "Validés", value: `${t.approved}/${t.total}` },
  ];
  const shownTasks = showAllTasks ? tasks : tasks.slice(0, 3);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight whitespace-nowrap">Tableau de bord</h1>
          <p className="mt-1 text-sm text-muted">
            {tasks.length === 0 ? "Tout est à jour." : `${tasks.length} chose${tasks.length > 1 ? "s" : ""} à faire`}
          </p>
        </div>
        <div className="shrink-0 flex items-center gap-1 -ml-2.5 sm:ml-0">
        {onEditAlerts && (
          <button
            type="button"
            onClick={onEditAlerts}
            aria-label={alertsOn ? "Mes alertes e-mail (activées)" : "Mes alertes e-mail (désactivées)"}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-sm font-semibold text-ink hover:bg-surface transition"
          >
            {alertsOn ? <Bell className="w-5 h-5" aria-hidden="true" /> : <BellOff className="w-5 h-5 text-muted" aria-hidden="true" />}
            <span>Alertes</span>
          </button>
        )}
        {studio && onEditStudio && (
          <button
            type="button"
            onClick={onEditStudio}
            style={brandStyle(studio.accent)}
            className="shrink-0 inline-flex items-center gap-2 min-h-[44px] pl-1.5 pr-3 rounded-xl text-sm font-semibold text-ink hover:bg-surface transition"
          >
            <StudioLogo studio={studio} size="sm" />
            <span>Ma page client</span>
          </button>
        )}
        </div>
      </div>

      {/* Chiffres clés */}
      <section aria-label="Chiffres clés" className="bg-surface border border-stone rounded-2xl">
        <dl className="grid grid-cols-2 lg:grid-cols-4">
          {kpis.map(({ label, value }, i) => (
            <div
              key={label}
              className={`px-4 py-4 sm:px-5 ${i % 2 === 1 ? "border-l border-stone" : ""} ${i >= 2 ? "border-t lg:border-t-0 border-stone" : ""} ${i === 2 ? "lg:border-l" : ""}`}
            >
              <dt className="text-xs font-medium text-muted">{label}</dt>
              <dd className="mt-1 font-mono text-xl sm:text-2xl font-bold text-ink tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">
        {/* À faire */}
        <section aria-labelledby="todo-title" className="min-w-0 lg:col-span-2 h-fit">
          <h2 id="todo-title" className="text-base font-bold text-ink">
            À faire {tasks.length > 0 && <span className="text-muted font-semibold">{tasks.length}</span>}
          </h2>
          {tasks.length === 0 ? (
            <p className="mt-3 flex items-center gap-2 px-4 py-4 rounded-2xl bg-surface border border-stone text-sm text-ink">
              <CheckCircle2 className="w-5 h-5 text-emeraldDeep shrink-0" aria-hidden="true" />
              Rien d’urgent : retours, validations et paiements sont à jour.
            </p>
          ) : (
            <>
              <ul className="mt-3 bg-surface border border-stone rounded-2xl divide-y divide-stone">
                {shownTasks.map((task) => {
                  const { Icon, tone } = TASK_META[task.kind];
                  return (
                    <li key={task.id} className="flex items-center gap-3 px-3 py-3 sm:px-4">
                      <Icon className={`w-5 h-5 shrink-0 ${tone}`} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink leading-snug">{task.title}</p>
                        <p className="text-sm text-muted truncate">{task.projectTitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => runTask(task)}
                        className="shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-stone text-sm font-semibold text-ink hover:border-stoneStrong hover:bg-alabaster"
                      >
                        {(task.kind === "collect" || task.kind === "reapprove") && <Link2 className="w-4 h-4" aria-hidden="true" />}
                        {task.action}
                        <span className="sr-only"> : {task.projectTitle}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {tasks.length > 3 && (
                <button
                  type="button"
                  aria-expanded={showAllTasks}
                  onClick={() => setShowAllTasks(!showAllTasks)}
                  className="mt-1 min-h-[44px] px-1 text-sm font-semibold text-ink underline underline-offset-2"
                >
                  {showAllTasks ? "Afficher moins" : `Voir les ${tasks.length - 3} autres`}
                </button>
              )}
            </>
          )}
        </section>

        {/* Projets */}
        <section aria-labelledby="projects-title" className="min-w-0 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="projects-title" className="text-base font-bold text-ink">Projets</h2>
            <div role="group" aria-label="Filtrer les projets" className="flex max-w-full overflow-x-auto gap-1">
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
                  className={`min-h-[40px] px-3 rounded-full text-sm font-semibold whitespace-nowrap transition ${
                    filter === id ? "bg-ink text-onInk" : "text-muted hover:text-ink hover:bg-surface"
                  }`}
                >
                  {label} <span className={filter === id ? "text-onInk/70" : ""}>{count(id)}</span>
                </button>
              ))}
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="mt-3 py-8 text-center text-sm text-muted bg-surface rounded-2xl border border-dashed border-stoneStrong/60">
              Aucun projet dans cette catégorie.
            </p>
          ) : (
            <ul className="mt-3 bg-surface border border-stone rounded-2xl divide-y divide-stone overflow-hidden">
              {visible.map((s) => {
                const p = s.project;
                const flags = [
                  (p.unread_messages || 0) > 0 ? `${p.unread_messages} message${(p.unread_messages || 0) > 1 ? "s" : ""} non lu${(p.unread_messages || 0) > 1 ? "s" : ""}` : "",
                  s.awaitingReply > 0 ? `${s.awaitingReply} réponse${s.awaitingReply > 1 ? "s" : ""} attendue${s.awaitingReply > 1 ? "s" : ""}` : "",
                  s.openNotes > 0 ? `${s.openNotes} note${s.openNotes > 1 ? "s" : ""} ouverte${s.openNotes > 1 ? "s" : ""}` : "",
                  p.price_cents > 0 && p.has_master === false ? "master manquant" : "",
                ].filter(Boolean);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(p.id)}
                      className="w-full text-left flex items-center gap-3 px-4 py-3.5 hover:bg-alabaster transition"
                    >
                      <span className={`w-2 h-2 shrink-0 rounded-full ${STAGE_DOT[s.stage]}`} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold text-ink truncate">{p.title}</span>
                        <span className="block text-sm text-muted truncate">
                          {p.price_cents === 0 ? "Gratuit" : euros(p.price_cents)}
                          {s.lastActivity && ` · ${relativeDay(s.lastActivity)}`}
                          {p.activity && (() => {
                            const seen = summarizeActivity(p);
                            return seen.lastSeen ? ` · vu ${sinceLabel(seen.lastSeen)}` : " · lien jamais ouvert";
                          })()}
                          {flags.length > 0 && <span className="text-vermilionInk"> · {flags.join(" · ")}</span>}
                        </span>
                      </span>
                      <span className={`shrink-0 text-xs font-semibold ${STAGE_TEXT[s.stage]}`}>{s.stageLabel}</span>
                      <ChevronRight className="w-4 h-4 shrink-0 text-muted" aria-hidden="true" />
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
