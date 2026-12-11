import type { TrackProject } from "@/lib/types";
import { roundInfo } from "@/lib/rounds";
import { shortLabel, sinceLabel, summarizeActivity } from "@/lib/activity";

export type Stage = "review" | "approved" | "paid";
export type TaskKind = "first_mix" | "preview_failed" | "master_missing" | "message" | "reply" | "fix" | "nudge" | "reapprove" | "collect" | "feedback";
export type FocusTarget = "notes" | "master" | "approval" | "player" | "messages" | "client";

export interface DashboardTask {
  id: string;
  projectId: string;
  projectTitle: string;
  kind: TaskKind;
  title: string;
  detail: string;
  action: string;
  focus: FocusTarget;
  /** Plus petit = plus urgent. */
  priority: number;
}

export interface ProjectSummary {
  project: TrackProject;
  stage: Stage;
  stageLabel: string;
  openNotes: number;
  awaitingReply: number;
  lastActivity: string;
}

const rootNotes = (p: TrackProject) => p.comments.filter((c) => !c.parent_id);

/** Notes ouvertes dont le dernier message (note ou réponse) vient du client : il attend une réponse. */
export function awaitingReplyCount(p: TrackProject) {
  return rootNotes(p).filter((n) => {
    if (n.resolved) return false;
    const thread = [n, ...p.comments.filter((c) => c.parent_id === n.id)].sort((a, b) =>
      (a.created_at || "").localeCompare(b.created_at || "")
    );
    return thread[thread.length - 1].author_role === "client";
  }).length;
}

export function isNewerSinceApproval(p: TrackProject) {
  if (!p.approved_at || !p.approved_version) return false;
  const idx = p.versions.findIndex((v) => v.label === p.approved_version);
  return idx >= 0 && idx < p.versions.length - 1;
}

export function lastActivity(p: TrackProject) {
  const dates = [
    p.created_at,
    p.approved_at,
    ...p.versions.map((v) => v.created_at),
    ...p.comments.map((c) => c.created_at),
  ].filter(Boolean) as string[];
  return dates.sort().pop() || "";
}

export function summarize(p: TrackProject): ProjectSummary {
  const paid = p.price_cents > 0 && p.is_paid;
  const approved = Boolean(p.approved_at) && !isNewerSinceApproval(p);
  const stage: Stage = paid || (p.price_cents === 0 && approved) ? "paid" : approved ? "approved" : "review";
  const stageLabel =
    stage === "paid"
      ? p.price_cents === 0
        ? "Livré"
        : "Payé"
      : stage === "approved"
      ? p.price_cents > 0
        ? "Validé · à encaisser"
        : "Validé"
      : p.versions.length === 0
      ? "En attente du 1er mix"
      : "En révision";
  return {
    project: p,
    stage,
    stageLabel,
    openNotes: rootNotes(p).filter((c) => !c.resolved).length,
    awaitingReply: awaitingReplyCount(p),
    lastActivity: lastActivity(p),
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export function buildTasks(projects: TrackProject[]): DashboardTask[] {
  const tasks: DashboardTask[] = [];
  for (const p of projects) {
    const s = summarize(p);
    const base = { projectId: p.id, projectTitle: p.title };
    if (p.versions.some((v) => v.preview_status === "failed")) {
      tasks.push({ ...base, id: `${p.id}-preview`, kind: "preview_failed", priority: 0, focus: "master",
        title: "Écoute protégée en échec", detail: "Le client ne peut pas écouter cette version.", action: "Régénérer" });
    }
    if (p.versions.length === 0) {
      tasks.push({ ...base, id: `${p.id}-first-mix`, kind: "first_mix", priority: 1.2, focus: "player",
        title: "Premier mix à déposer", detail: "Votre client a déjà son lien : il verra le morceau dès qu’il est déposé.", action: "Déposer" });
      continue;
    }
    if (p.price_cents > 0 && !p.is_paid && p.has_master === false) {
      tasks.push({ ...base, id: `${p.id}-master`, kind: "master_missing", priority: 1, focus: "master",
        title: "Master à déposer", detail: "Sans master, le client ne peut pas payer.", action: "Déposer" });
    }
    if ((p.unread_messages || 0) > 0) {
      const n = p.unread_messages || 0;
      tasks.push({ ...base, id: `${p.id}-message`, kind: "message", priority: 1.5, focus: "messages",
        title: plural(n, "nouveau message", "nouveaux messages"), detail: "Votre client vous a écrit.", action: "Lire" });
    }
    if (s.awaitingReply > 0) {
      tasks.push({ ...base, id: `${p.id}-reply`, kind: "reply", priority: 2, focus: "notes",
        title: plural(s.awaitingReply, "note attend votre réponse", "notes attendent votre réponse"),
        detail: "Le client a écrit en dernier.", action: "Répondre" });
    }
    const toFix = s.openNotes - s.awaitingReply;
    const r = roundInfo(p);
    if (r?.sent && s.stage === "review") {
      tasks.push({ ...base, id: `${p.id}-feedback`, kind: "feedback", priority: 1.8, focus: "notes",
        title: `Retours reçus · ${r.exceeded ? "tour supplémentaire" : `tour ${r.current} sur ${r.total}`}`,
        detail: toFix > 0 ? `${plural(toFix, "note à corriger", "notes à corriger")}, puis déposez la version suivante.` : "Déposez la version suivante.",
        action: "Voir" });
    } else if (toFix > 0) {
      tasks.push({ ...base, id: `${p.id}-fix`, kind: "fix", priority: 3, focus: "notes",
        title: plural(toFix, "note à corriger", "notes à corriger"),
        detail: "Corrigez-les dans une nouvelle version.", action: "Voir" });
    }
    const seen = summarizeActivity(p);
    if (seen.needsNudge && seen.lastStudioAction) {
      const what = seen.lastStudioAction.kind === "version" ? `la ${shortLabel(seen.lastStudioAction.label)}` : "votre réponse";
      tasks.push({ ...base, id: `${p.id}-nudge`, kind: "nudge", priority: 3.5, focus: "client",
        title: seen.lastSeen ? `Pas encore vu ${what}` : "Lien jamais ouvert",
        detail: seen.lastSeen ? `Dernière visite du client ${sinceLabel(seen.lastSeen)}.` : "Votre client n’a pas encore ouvert son lien d’écoute.",
        action: "Relancer" });
    }
    if (isNewerSinceApproval(p)) {
      tasks.push({ ...base, id: `${p.id}-reapprove`, kind: "reapprove", priority: 4, focus: "approval",
        title: "Nouvelle version depuis la validation", detail: `Validé en ${p.approved_version} : demandez au client de revalider.`, action: "Partager" });
    }
    if (s.stage === "approved" && p.price_cents > 0 && p.has_master !== false) {
      tasks.push({ ...base, id: `${p.id}-collect`, kind: "collect", priority: 5, focus: "approval",
        title: "Validé, pas encore réglé",
        detail: seen.lastSeen ? `Dernière visite du client ${sinceLabel(seen.lastSeen)}. Renvoyez-lui le lien.` : "Renvoyez le lien au client pour qu’il règle.",
        action: "Copier le lien" });
    }
  }
  return tasks.sort((a, b) => a.priority - b.priority);
}

export function totals(projects: TrackProject[]) {
  const paidCents = projects.filter((p) => p.price_cents > 0 && p.is_paid).reduce((a, p) => a + p.price_cents, 0);
  const pendingCents = projects.filter((p) => p.price_cents > 0 && !p.is_paid).reduce((a, p) => a + p.price_cents, 0);
  const openNotes = projects.reduce((a, p) => a + rootNotes(p).filter((c) => !c.resolved).length, 0);
  const approved = projects.filter((p) => summarize(p).stage !== "review").length;
  return { paidCents, pendingCents, openNotes, approved, total: projects.length };
}
