"use client";

import InstallApp from "@/components/InstallApp";
import { showUndo } from "@/components/Undo";
import GuideSlideshow from "@/components/GuideSlideshow";
import WhatsNew from "@/components/WhatsNew";
import { isSupabaseConfigured } from "@/lib/supabase";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Settings,
  AlertTriangle,
  BadgeCheck,
  Bell,
  ListTodo,
  BellOff,
  CheckCircle2,
  CreditCard,
  ChevronRight,
  Euro,
  EyeOff,
  Link2,
  Check,
  Hourglass,
  Eye,
  MessageSquareText,
  Disc3,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  X,
  Send,
  Upload,
  Wrench,
} from "lucide-react";
import type { TrackProject } from "@/lib/types";
import { brandStyle, type StudioBrand } from "@/lib/brand";
import { StudioLogo } from "@/components/StudioBrand";
import { CountUp } from "@/components/Motion";
import type { DashSection } from "@/components/BottomNav";
import { sinceLabel, summarizeActivity } from "@/lib/activity";
import { PAYOUT_STATE_LABELS, type PayoutState } from "@/lib/payouts";
import { hiddenTaskKey, type StudioTodo } from "@/lib/studioTasks";
import { buildTasks, byTurn, projectStatus, summarize, totals, type DashboardTask, type FocusTarget, type ProjectStatus, type Stage, type TaskKind } from "@/lib/dashboard";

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
  /** « Recevoir les paiements » : compte Stripe du studio. */
  onEditPayouts?: () => void;
  payoutState?: PayoutState;
  /** Crayon sur une carte projet : nom, BPM, e-mail client, suppression. */
  onEditProject?: (project: TrackProject) => void;
  /** Remplace l'accueil « aucun projet » (ex. par « Bien démarrer », affiché au-dessus). */
  emptyState?: React.ReactNode;
  /** Tâches perso du studio + tâches automatiques masquées. */
  taskStore?: TaskStore;
  /** « Artistes » : un espace par client qui regroupe ses projets. */
  artistsPanel?: React.ReactNode;
  artistsCount?: number;
  /** Nom de l'artiste de chaque projet (client_id → nom). */
  artistNames?: Record<string, string>;
  /** Barre d'onglets en bas (téléphone) : elle pilote la section affichée à la place des onglets du haut. */
  section?: DashSection;
  onTaskCount?: (n: number) => void;
  /** Onglet « Messages » : ouvre la conversation d'un projet. */
  onOpenMessages?: (projectId: string) => void;
}

export interface TaskStore {
  todos: StudioTodo[];
  hidden: string[];
  addTodo: (title: string, projectId: string | null) => Promise<void>;
  updateTodo: (id: string, changes: { title?: string; project_id?: string | null }) => Promise<void>;
  removeTodo: (id: string) => Promise<void>;
  hideTask: (key: string) => Promise<void>;
  showAll: (keys: string[]) => Promise<void>;
}

type Row = { type: "auto"; task: DashboardTask } | { type: "todo"; todo: StudioTodo };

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
  first_mix: { Icon: Upload, tone: "text-vermilionInk" },
  preview_failed: { Icon: AlertTriangle, tone: "text-vermilionInk" },
  master_missing: { Icon: Upload, tone: "text-vermilionInk" },
  message: { Icon: Mail, tone: "text-vermilionInk" },
  reply: { Icon: MessageCircle, tone: "text-sky-700" },
  fix: { Icon: Wrench, tone: "text-muted" },
  reapprove: { Icon: BadgeCheck, tone: "text-amber-700" },
  collect: { Icon: Euro, tone: "text-emeraldDeep" },
  nudge: { Icon: EyeOff, tone: "text-amber-700" },
  feedback: { Icon: Send, tone: "text-sky-700" },
};

// Pastille d'état : aplat vif, texte noir (lisible dans les deux thèmes)
const STAGE_CHIP: Record<Stage, string> = { review: "bg-pop", approved: "bg-sun", paid: "bg-lime" };

type Filter = "all" | "mine" | Stage;

export default function CreatorDashboard({
  projects,
  onOpen,
  onCopyLink,
  onNew,
  studio,
  onEditStudio,
  onEditAlerts,
  alertsOn = true,
  onEditPayouts,
  payoutState,
  onEditProject,
  emptyState,
  taskStore,
  artistsPanel,
  artistsCount = 0,
  artistNames,
  section: controlledSection,
  onTaskCount,
  onOpenMessages,
}: CreatorDashboardProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [guideOpen, setGuideOpen] = useState(false);
  const [showAllTasks, setShowAllTasks] = useState(false);
  // Sur téléphone : « À faire » et « Projets » en onglets (côte à côte sur grand écran)
  const [section, setSection] = useState<"todo" | "projects" | "artists" | null>(null);
  const summaries = useMemo(
    () => projects.map(summarize).sort((a, b) => b.lastActivity.localeCompare(a.lastActivity)),
    [projects]
  );
  // Cartes projet : « à toi de jouer » d'abord, puis chez le client, puis terminés
  const cards = useMemo(() => summaries.map((summary) => ({ summary, status: projectStatus(summary) })).sort(byTurn), [summaries]);
  const allTasks = useMemo(() => buildTasks(projects), [projects]);
  const removeTodoWithUndo = async (todo: { id: string; title: string; project_id?: string | null }, message: string) => {
    if (!taskStore) return;
    if (await attempt(() => taskStore.removeTodo(todo.id)))
      showUndo({ message, onUndo: () => attempt(() => taskStore.addTodo(todo.title, todo.project_id || null)) });
  };
  const hiddenSet = useMemo(() => new Set(taskStore?.hidden || []), [taskStore?.hidden]);
  const autoTasks = allTasks.filter((task) => !hiddenSet.has(hiddenTaskKey(task)));
  const hiddenNow = allTasks.filter((task) => hiddenSet.has(hiddenTaskKey(task))).map(hiddenTaskKey);
  const todos = (taskStore?.todos || []).filter((t) => !t.project_id || projects.some((p) => p.id === t.project_id));
  const rows: Row[] = [...autoTasks.map((task) => ({ type: "auto" as const, task })), ...todos.map((todo) => ({ type: "todo" as const, todo }))];
  const tasks = rows;
  // Pastille « à faire » de la barre du bas (avant tout retour anticipé : règle des hooks)
  useEffect(() => onTaskCount?.(tasks.length), [tasks.length, onTaskCount]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ title: "", projectId: "" });
  const [editing, setEditing] = useState<{ id: string; title: string; projectId: string } | null>(null);
  const [taskError, setTaskError] = useState("");
  const projectTitle = (id: string | null) => (id ? projects.find((p) => p.id === id)?.title || "" : "");
  const attempt = async (fn: () => Promise<void>) => {
    setTaskError("");
    try {
      await fn();
      return true;
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "Action impossible. Réessayez.");
      return false;
    }
  };
  const submitDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskStore || !draft.title.trim()) return;
    if (await attempt(() => taskStore.addTodo(draft.title, draft.projectId || null))) {
      setDraft({ title: "", projectId: draft.projectId });
      setShowAllTasks(true);
    }
  };
  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskStore || !editing) return;
    if (await attempt(() => taskStore.updateTodo(editing.id, { title: editing.title, project_id: editing.projectId || null }))) setEditing(null);
  };
  const t = useMemo(() => totals(projects), [projects]);
  const keep = (c: (typeof cards)[number], f: Filter) => f === "all" || (f === "mine" ? c.status.turn === "studio" : c.summary.stage === f);
  const visible = cards.filter((c) => keep(c, filter));
  const count = (f: Filter) => cards.filter((c) => keep(c, f)).length;

  const runTask = (task: DashboardTask) => {
    const project = projects.find((p) => p.id === task.projectId);
    if (!project) return;
    if (task.kind === "collect" || task.kind === "reapprove") onCopyLink(project);
    else onOpen(project.id, task.focus);
  };

  if (projects.length === 0) {
    if (emptyState !== undefined) return <>{emptyState}</>;
    return (
      <section className="max-w-xl mx-auto text-center bg-surface border border-stone rounded-2xl p-8">
        <h1 className="font-display uppercase text-5xl leading-[0.95] text-ink">Bienvenue sur <span className="normal-case">.wave</span></h1>
        <p className="mt-2 text-base text-muted">Déposez un premier mix pour le faire écouter à votre client.</p>
        <button
          type="button"
          onClick={onNew}
          className="mt-6 inline-flex items-center gap-2 min-h-[52px] px-6 rounded-full bg-pop text-jet text-base font-bold hover:bg-popSoft"
        >
          <Plus className="w-5 h-5" aria-hidden="true" /> Créer mon premier projet
        </button>
      </section>
    );
  }

  const shownTasks = showAllTasks ? tasks : tasks.slice(0, 3);
  const activeSection: DashSection = controlledSection ?? section ?? (tasks.length > 0 ? "todo" : "projects");
  const bottomNav = controlledSection !== undefined;
  // Bandeau « paiements » : seulement s'il y a quelque chose à encaisser ou une inscription en cours
  const payoutBanner =
    onEditPayouts && payoutState && payoutState !== "active" && (payoutState !== "none" || t.pendingCents > 0)
      ? {
          none: {
            title: "Activez les paiements pour être payé",
            text: `${euros(t.pendingCents)} en attente : reliez votre compte Stripe pour que vos clients puissent régler.`,
            action: "Activer",
          },
          incomplete: { title: "Terminez votre inscription Stripe", text: "Vos clients ne peuvent pas encore payer.", action: "Reprendre" },
          restricted: { title: "Stripe demande des informations", text: "Les paiements sont en pause en attendant.", action: "Compléter" },
          review: { title: "Stripe vérifie votre compte", text: "En général quelques minutes. Rien à faire de votre côté.", action: "Voir" },
        }[payoutState]
      : null;

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display uppercase text-[2.5rem] sm:text-6xl leading-[0.95] text-ink tracking-tight">Tableau de bord</h1>
          <p className="mt-2 font-serif text-xl text-muted">
            {tasks.length === 0 ? "Tout est à jour." : `${tasks.length} chose${tasks.length > 1 ? "s" : ""} à faire`}
          </p>
        </div>
        <SettingsMenu
          items={[
            ...(studio && onEditStudio
              ? [{ label: "Ma page client", hint: "Nom, logo, couleur", icon: <span style={brandStyle(studio.accent)}><StudioLogo studio={studio} size="sm" /></span>, onClick: onEditStudio }]
              : []),
            ...(onEditAlerts
              ? [{ label: "Alertes", hint: alertsOn ? "Activées" : "Désactivées", icon: alertsOn ? <Bell className="w-5 h-5" aria-hidden="true" /> : <BellOff className="w-5 h-5 text-muted" aria-hidden="true" />, onClick: onEditAlerts }]
              : []),
            ...(onEditPayouts
              ? [{ label: "Paiements", hint: PAYOUT_STATE_LABELS[payoutState || "none"], icon: <CreditCard className="w-5 h-5" aria-hidden="true" />, onClick: onEditPayouts, dot: Boolean(payoutState && payoutState !== "active") }]
              : []),
            { label: "Mode d’emploi", hint: "Le tour de .wave en 1 minute", icon: <BookOpen className="w-5 h-5" aria-hidden="true" />, onClick: () => setGuideOpen(true) },
          ]}
        />
      </div>

      {payoutBanner && (
        <section
          aria-label="Paiements"
          className={`flex flex-wrap items-center gap-3 px-4 py-3.5 rounded-2xl border ${
            payoutState === "review" ? "bg-surface border-stone" : "bg-amber-50 border-amber-200"
          }`}
        >
          <CreditCard className={`w-5 h-5 shrink-0 ${payoutState === "review" ? "text-muted" : "text-amber-700"}`} aria-hidden="true" />
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-sm font-semibold text-ink">{payoutBanner.title}</p>
            <p className="text-sm text-muted">{payoutBanner.text}</p>
          </div>
          <button
            type="button"
            onClick={onEditPayouts}
            className="shrink-0 min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90"
          >
            {payoutBanner.action}
          </button>
        </section>
      )}

      <GuideSlideshow open={guideOpen} onClose={() => setGuideOpen(false)} audience="studio" />

      {/* Chiffres clés : une ligne */}
      {(t.paidCents > 0 || t.pendingCents > 0) && (
        <p aria-label="Chiffres clés" className="!mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-ink">
          <span>
            <span className="font-display text-2xl tabular-nums"><CountUp value={t.paidCents} format={euros} /></span> <span className="text-sm text-muted">encaissés</span>
          </span>
          <span>
            <span className="font-display text-2xl tabular-nums"><CountUp value={t.pendingCents} format={euros} /></span> <span className="text-sm text-muted">à encaisser</span>
          </span>
        </p>
      )}

      <div
        role="tablist"
        aria-label="Affichage"
        className={`${bottomNav ? "hidden" : "lg:hidden flex"} w-full gap-1 p-1 rounded-full bg-surface border border-stone`}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          const order = artistsPanel ? (["todo", "projects", "artists"] as const) : (["todo", "projects"] as const);
          const i = order.indexOf(activeSection as never);
          const next = order[(i + (e.key === "ArrowRight" ? 1 : order.length - 1)) % order.length];
          setSection(next);
          document.getElementById(`dash-tab-${next}`)?.focus();
        }}
      >
        {(
          [
            ["todo", "À faire", tasks.length],
            ["projects", "Projets", summaries.length],
            ...(artistsPanel ? ([["artists", "Artistes", artistsCount]] as const) : []),
          ] as const
        ).map(([id, label, n]) => (
          <button
            key={id}
            id={`dash-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={activeSection === id}
            aria-controls={`dash-panel-${id}`}
            tabIndex={activeSection === id ? 0 : -1}
            onClick={() => setSection(id)}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] ${artistsPanel ? "px-2" : "px-4"} rounded-full text-sm font-semibold whitespace-nowrap transition ${
              activeSection === id ? "bg-ink text-onInk" : "text-muted hover:text-ink"
            }`}
          >
            {label}
            <span className={`min-w-[22px] h-[22px] px-1.5 rounded-full grid place-items-center text-xs font-bold ${activeSection === id ? "bg-pop text-jet" : "bg-alabaster text-ink"}`}>
              {n}
            </span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-5 !mt-4 lg:!mt-8">
        {/* À faire */}
        <section
          id="dash-panel-todo"
          aria-labelledby="todo-title"
          className={`min-w-0 lg:col-span-2 h-fit ${activeSection === "todo" ? "" : "hidden lg:block"}`}
        >
          <h2 id="todo-title" className="sr-only lg:not-sr-only font-display uppercase text-3xl leading-none text-ink">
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
                {shownTasks.map((row) => {
                  if (row.type === "auto") {
                    const task = row.task;
                    const { Icon, tone } = TASK_META[task.kind];
                    return (
                      <li key={task.id} className="flex items-center gap-2 pl-3 pr-1.5 py-3 sm:pl-4">
                        <Icon className={`w-5 h-5 shrink-0 ${tone}`} aria-hidden="true" />
                        <div className="min-w-0 flex-1 ml-1">
                          <p className="text-sm font-semibold text-ink leading-snug">{task.title}</p>
                          <p className="text-sm text-muted truncate">{task.projectTitle}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => runTask(task)}
                          className="shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full border border-stone text-sm font-semibold text-ink hover:border-stoneStrong hover:bg-alabaster"
                        >
                          {(task.kind === "collect" || task.kind === "reapprove") && <Link2 className="w-4 h-4" aria-hidden="true" />}
                          {task.action}
                          <span className="sr-only"> : {task.projectTitle}</span>
                        </button>
                        {taskStore && (
                          <button
                            type="button"
                            onClick={async () => {
                              const key = hiddenTaskKey(task);
                              if (await attempt(() => taskStore.hideTask(key)))
                                showUndo({ message: "Tâche masquée", onUndo: () => attempt(() => taskStore.showAll([key])) });
                            }}
                            aria-label={`Masquer : ${task.title} (${task.projectTitle})`}
                            title="Masquer"
                            className="shrink-0 w-11 h-11 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-alabaster"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    );
                  }
                  const todo = row.todo;
                  const subtitle = projectTitle(todo.project_id);
                  if (editing?.id === todo.id) {
                    return (
                      <li key={todo.id} className="px-3 py-3 sm:px-4">
                        <form onSubmit={submitEdit} className="space-y-2">
                          <label className="sr-only" htmlFor={`todo-edit-${todo.id}`}>Texte de la tâche</label>
                          <input
                            id={`todo-edit-${todo.id}`}
                            autoFocus
                            value={editing.title}
                            maxLength={200}
                            onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                            onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                            className="w-full min-h-[44px] px-3 rounded-xl bg-canvas border border-stoneStrong/70 text-base text-ink focus:outline-none focus:ring-2 focus:ring-ink"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="sr-only" htmlFor={`todo-project-${todo.id}`}>Projet lié</label>
                            <select
                              id={`todo-project-${todo.id}`}
                              value={editing.projectId}
                              onChange={(e) => setEditing({ ...editing, projectId: e.target.value })}
                              className="min-w-0 flex-1 min-h-[44px] px-3 rounded-xl bg-canvas border border-stoneStrong/70 text-sm text-ink"
                            >
                              <option value="">Aucun projet</option>
                              {projects.map((p) => (
                                <option key={p.id} value={p.id}>{p.title}</option>
                              ))}
                            </select>
                            <button type="button" onClick={() => setEditing(null)} className="min-h-[44px] px-3 rounded-full text-sm font-semibold text-muted hover:text-ink">
                              Annuler
                            </button>
                            <button type="submit" className="min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90">
                              Enregistrer
                            </button>
                          </div>
                        </form>
                      </li>
                    );
                  }
                  return (
                    <li key={todo.id} className="flex items-center gap-1 pl-1.5 pr-1.5 py-2 sm:pl-2">
                      <button
                        type="button"
                        onClick={() => removeTodoWithUndo(todo, "Tâche faite")}
                        aria-label={`Marquer comme fait : ${todo.title}`}
                        title="C’est fait"
                        className="group shrink-0 w-11 h-11 grid place-items-center rounded-full hover:bg-alabaster"
                      >
                        <span className="w-5 h-5 rounded-full border-2 border-stoneStrong grid place-items-center group-hover:border-emeraldDeep">
                          <Check className="w-3 h-3 text-emeraldDeep opacity-0 group-hover:opacity-100" aria-hidden="true" />
                        </span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink leading-snug break-words">{todo.title}</p>
                        <p className="text-sm text-muted truncate">{subtitle || "Tâche perso"}</p>
                      </div>
                      {todo.project_id && subtitle && (
                        <button
                          type="button"
                          onClick={() => onOpen(todo.project_id!)}
                          className="shrink-0 min-h-[44px] px-3 rounded-full border border-stone text-sm font-semibold text-ink hover:border-stoneStrong hover:bg-alabaster"
                        >
                          Ouvrir<span className="sr-only"> : {subtitle}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditing({ id: todo.id, title: todo.title, projectId: todo.project_id || "" })}
                        aria-label={`Modifier : ${todo.title}`}
                        title="Modifier"
                        className="shrink-0 w-11 h-11 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-alabaster"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTodoWithUndo(todo, "Tâche supprimée")}
                        aria-label={`Supprimer : ${todo.title}`}
                        title="Supprimer"
                        className="shrink-0 w-11 h-11 grid place-items-center rounded-full text-muted hover:text-vermilionInk hover:bg-alabaster"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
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

          {taskStore && (
            <div className="mt-2">
              {adding ? (
                <form onSubmit={submitDraft} className="p-3 rounded-2xl bg-surface border border-stone space-y-2">
                  <label htmlFor="todo-new" className="block text-sm font-semibold text-ink">Nouvelle tâche</label>
                  <input
                    id="todo-new"
                    autoFocus
                    value={draft.title}
                    maxLength={200}
                    placeholder="Ex. : envoyer la facture à Lucas"
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-canvas border border-stoneStrong/70 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ink"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="sr-only" htmlFor="todo-new-project">Projet lié</label>
                    <select
                      id="todo-new-project"
                      value={draft.projectId}
                      onChange={(e) => setDraft({ ...draft, projectId: e.target.value })}
                      className="min-w-0 flex-1 min-h-[44px] px-3 rounded-xl bg-canvas border border-stoneStrong/70 text-sm text-ink"
                    >
                      <option value="">Aucun projet</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                    <button type="button" onClick={() => setAdding(false)} className="min-h-[44px] px-3 rounded-full text-sm font-semibold text-muted hover:text-ink">
                      Fermer
                    </button>
                    <button
                      type="submit"
                      disabled={!draft.title.trim()}
                      className="min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90 disabled:opacity-50"
                    >
                      Ajouter
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-1 text-sm font-semibold text-ink hover:underline underline-offset-2"
                >
                  <ListTodo className="w-4 h-4" aria-hidden="true" /> Ajouter une tâche
                </button>
              )}
              {hiddenNow.length > 0 && (
                <button
                  type="button"
                  onClick={() => attempt(() => taskStore.showAll(hiddenNow))}
                  className="block min-h-[44px] px-1 text-sm text-muted underline underline-offset-2 hover:text-ink"
                >
                  {hiddenNow.length} tâche{hiddenNow.length > 1 ? "s" : ""} masquée{hiddenNow.length > 1 ? "s" : ""} · Réafficher
                </button>
              )}
              {taskError && (
                <p role="alert" className="mt-1 text-sm font-semibold text-vermilionInk">{taskError}</p>
              )}
            </div>
          )}
        </section>

        {/* Projets */}
        <section
          id="dash-panel-projects"
          aria-labelledby="projects-title"
          className={`min-w-0 lg:col-span-3 ${activeSection === "projects" ? "" : "hidden lg:block"}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="projects-title" className="sr-only lg:not-sr-only font-display uppercase text-3xl leading-none text-ink">Projets</h2>
            <div role="group" aria-label="Filtrer les projets" className="flex max-w-full overflow-x-auto gap-1">
              {(
                [
                  ["all", "Tous"],
                  ["mine", "À toi"],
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
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:gap-3 sm:grid-cols-2">
              {visible.map(({ summary: s, status: st }, idx) => {
                const p = s.project;
                const mine = st.turn === "studio";
                const notes = s.openNotes;
                return (
                  <li key={p.id} className="wv-in relative min-w-0" style={{ animationDelay: `${Math.min(idx, 8) * 60}ms` }} data-project-card={st.turn}>
                    <button
                      type="button"
                      onClick={() => onOpen(p.id)}
                      className={`relative w-full h-full text-left flex flex-col gap-3 p-4 sm:p-5 rounded-2xl bg-surface border transition overflow-hidden ${
                        mine ? "border-vermilion/60 hover:border-vermilion" : "border-stone hover:border-stoneStrong"
                      }`}
                    >
                      {mine && <span aria-hidden="true" className="absolute left-0 top-0 bottom-0 w-1.5 bg-vermilion" />}
                      <span className="flex flex-wrap items-center gap-1.5 pr-10">
                        <TurnBadge turn={st.turn} />
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold text-jet ${STAGE_CHIP[s.stage]}`}>{s.stageLabel}</span>
                      </span>
                      <span className="min-w-0 w-full">
                        <span className="block font-display uppercase text-[1.7rem] leading-[1.05] text-ink truncate">{p.title}</span>
                        <span className="mt-1 block text-sm text-muted truncate">
                          {p.client_id && artistNames?.[p.client_id] && <span className="font-semibold text-ink">{artistNames[p.client_id]} · </span>}
                          {p.price_cents === 0 ? "Gratuit" : euros(p.price_cents)}
                          {s.lastActivity && ` · ${relativeDay(s.lastActivity)}`}
                        </span>
                        <span className={`mt-1.5 block text-sm font-semibold ${mine ? "text-vermilionInk" : "text-ink"}`}>{st.reason}</span>
                      </span>
                      <StepBar status={st} />
                      {(st.version || notes > 0 || st.tracked) && (
                        <span className="flex flex-wrap gap-1.5 text-xs font-semibold text-muted">
                          {st.version && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-alabaster">
                              <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                              {st.version}
                              <span className="sr-only"> (dernière version)</span>
                            </span>
                          )}
                          {notes > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-alabaster">
                              <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
                              {notes} note{notes > 1 ? "s" : ""} ouverte{notes > 1 ? "s" : ""}
                            </span>
                          )}
                          {(p.unread_messages || 0) > 0 && !st.aboutMessages && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-vermilionDeep text-white">
                              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                              {p.unread_messages} non lu{(p.unread_messages || 0) > 1 ? "s" : ""}
                            </span>
                          )}
                          {st.tracked && p.versions.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-alabaster">
                              {st.lastSeen ? <Eye className="w-3.5 h-3.5" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
                              {st.lastSeen ? `Vu ${sinceLabel(st.lastSeen)}` : "Jamais ouvert"}
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                    {onEditProject ? (
                      <button
                        type="button"
                        onClick={() => onEditProject(p)}
                        aria-label={`Modifier ou supprimer : ${p.title}`}
                        title="Modifier"
                        className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 w-11 h-11 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-alabaster"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                    ) : (
                      <ChevronRight className="absolute top-5 right-4 w-5 h-5 text-muted pointer-events-none" aria-hidden="true" />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {artistsPanel && (
          <section
            id="dash-panel-artists"
            aria-labelledby="artists-title"
            className={`min-w-0 lg:col-span-5 ${activeSection === "artists" ? "" : "hidden lg:block"}`}
          >
            {artistsPanel}
          </section>
        )}

        {/* Onglet « Messages » (téléphone) : les conversations, les non lues d'abord */}
        {bottomNav && activeSection === "messages" && (
          <section id="dash-panel-messages" aria-labelledby="inbox-title" className="min-w-0 lg:hidden">
            <h2 id="inbox-title" className="font-display uppercase text-3xl leading-none text-ink">Messages</h2>
            <ul className="mt-3 divide-y divide-stone rounded-2xl border border-stone bg-surface overflow-hidden">
              {[...summaries]
                .sort((a, b) => (b.project.unread_messages || 0) - (a.project.unread_messages || 0) || b.lastActivity.localeCompare(a.lastActivity))
                .map((s, idx) => {
                  const p = s.project;
                  const unread = p.unread_messages || 0;
                  const who = (p.client_id && artistNames?.[p.client_id]) || "Votre client";
                  return (
                    <li key={p.id} className="wv-in" style={{ animationDelay: `${Math.min(idx, 8) * 50}ms` }}>
                      <button
                        type="button"
                        onClick={() => (onOpenMessages ? onOpenMessages(p.id) : onOpen(p.id))}
                        className="w-full flex items-center gap-3 min-h-[64px] px-4 py-3 text-left hover:bg-alabaster"
                      >
                        <span className={`shrink-0 grid place-items-center w-10 h-10 rounded-full font-bold ${unread ? "bg-pop text-jet" : "bg-alabaster text-ink"}`} aria-hidden="true">
                          {(who.trim()[0] || "?").toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-base ${unread ? "font-bold text-ink" : "font-semibold text-ink"}`}>{who}</span>
                          <span className="block truncate text-sm text-muted">
                            {p.title} · {relativeDay(s.lastActivity)}
                          </span>
                        </span>
                        {unread > 0 ? (
                          <span className="shrink-0 min-w-[24px] h-6 px-2 rounded-full grid place-items-center bg-vermilionDeep text-white text-xs font-bold">
                            {unread}
                            <span className="sr-only"> message{unread > 1 ? "s" : ""} non lu{unread > 1 ? "s" : ""}</span>
                          </span>
                        ) : (
                          <ChevronRight className="w-5 h-5 shrink-0 text-muted" aria-hidden="true" />
                        )}
                      </button>
                    </li>
                  );
                })}
            </ul>
            <p className="mt-2 text-sm text-muted">Une conversation par projet, avec le client du projet.</p>
          </section>
        )}
      </div>

      {/* Nouveautés et installation : après l'essentiel (tâches, projets) */}
      <WhatsNew always={!isSupabaseConfigured} />
      <InstallApp />
    </div>
  );
}

interface SettingsItem {
  label: string;
  hint?: string;
  icon: React.ReactNode;
  onClick: () => void;
  dot?: boolean;
}

/** « Réglages » : un seul bouton pour la page client, les alertes, les paiements et le mode d'emploi. */
function TurnBadge({ turn }: { turn: ProjectStatus["turn"] }) {
  if (turn === "studio")
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-vermilionDeep text-white">
        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
        À toi de jouer
      </span>
    );
  if (turn === "client")
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border border-stoneStrong text-ink">
        <Hourglass className="w-3.5 h-3.5" aria-hidden="true" />
        Chez le client
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border border-stone text-emeraldDeep">
      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
      Terminé
    </span>
  );
}

/** Progression en 4 étapes : mix, retours, validé, payé ou livré. */
function StepBar({ status }: { status: ProjectStatus }) {
  const { step, steps, turn } = status;
  const current = Math.min(step, 3);
  return (
    <span className="block w-full">
      <span className="sr-only">
        Étape {Math.min(step + 1, 4)} sur 4 : {steps[current]}
        {step >= 4 ? ", terminée" : ""}
      </span>
      <span aria-hidden="true" className="grid grid-cols-4 gap-1">
        {steps.map((label, i) => {
          const done = i < step;
          const now = i === step && step < 4;
          return (
            <span key={label} className="min-w-0">
              <span
                className={`block h-1.5 rounded-full ${
                  done ? (step >= 4 ? "bg-emeraldDeep" : "bg-ink") : now ? (turn === "studio" ? "bg-vermilion" : "bg-stoneStrong") : "bg-stone"
                }`}
              />
              <span className={`mt-1 block truncate text-[11px] ${done || now ? "font-semibold text-ink" : "text-muted"}`}>{label}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

function SettingsMenu({ items }: { items: SettingsItem[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const dot = items.some((i) => i.dot);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="settings-menu"
        aria-label="Réglages"
        onClick={() => setOpen(!open)}
        className="relative inline-flex items-center justify-center gap-2 min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 rounded-full border border-stone bg-surface text-sm font-semibold text-ink hover:border-stoneStrong"
      >
        <Settings className="w-5 h-5" aria-hidden="true" />
        <span className="hidden sm:inline">Réglages</span>
        {dot && <span aria-hidden="true" className="absolute top-1.5 left-7 w-2.5 h-2.5 rounded-full bg-vermilion ring-2 ring-[rgb(var(--c-surface))]" />}
      </button>
      {open && (
        <ul
          id="settings-menu"
          className="absolute right-0 top-full mt-2 z-30 w-72 max-w-[calc(100vw-2rem)] p-1.5 rounded-2xl border border-stone bg-surface shadow-xl"
        >
          {items.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
                className="w-full flex items-center gap-3 min-h-[52px] px-3 rounded-xl text-left hover:bg-alabaster"
              >
                <span className="relative shrink-0 w-8 grid place-items-center text-ink">
                  {item.icon}
                  {item.dot && <span aria-hidden="true" className="absolute -top-0.5 right-0 w-2.5 h-2.5 rounded-full bg-vermilion" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{item.label}</span>
                  {item.hint && <span className="block text-xs text-muted truncate">{item.hint}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
