import type { FeedbackKind } from "@/lib/feedback";

/** Étape la plus avancée atteinte par un testeur. */
export type TesterStage = "inscrit" | "projet" | "client" | "retours" | "valide";

export interface AdminTester {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  /** Inscrit avec le lien d'invitation bêta. */
  beta: boolean;
  studio_name: string;
  /** Compte propriétaire (exclu des statistiques). */
  is_admin: boolean;
  projects: number;
  versions: number;
  client_opens: number;
  client_notes: number;
  client_messages: number;
  studio_replies: number;
  approved: number;
  paid: number;
  last_activity: string | null;
  stage: TesterStage;
  /** Pourquoi le relancer (null : rien à faire). */
  nudge: "sans-projet" | "sans-client" | "inactif" | null;
}

export interface AdminFeedback {
  id: string;
  user_id: string | null;
  email: string;
  kind: FeedbackKind;
  message: string;
  page: string;
  context: Record<string, string | number>;
  screenshot_url: string | null;
  status: "new" | "done";
  created_at: string;
}

/** Place occupée par les fichiers (offre gratuite Supabase : 1 Go partagé par tout .wave). */
export interface AdminStorage {
  limit_bytes: number;
  used_bytes: number;
  by_kind: { kind: StorageKind; bytes: number; files: number }[];
  by_user: { user_id: string | null; bytes: number; files: number }[];
}

export type StorageKind = "mixes" | "ecoutes" | "masters" | "vocal" | "autres";

export const STORAGE_KINDS: Record<StorageKind, string> = {
  mixes: "Mixs et versions",
  ecoutes: "Copies d’écoute",
  masters: "Masters et stems",
  vocal: "Notes vocales",
  autres: "Autres (logos, captures, références)",
};

/** Seuils de la jauge : orange à 70 %, rouge à 90 %. */
export const storageLevel = (used: number, limit: number): "ok" | "warn" | "full" =>
  limit > 0 && used / limit >= 0.9 ? "full" : limit > 0 && used / limit >= 0.7 ? "warn" : "ok";

export interface AdminApplication {
  id: string;
  created_at: string;
  name: string;
  email: string;
  role: string;
  handle: string;
  volume: string;
  current_tool: string;
  message: string;
  status: "new" | "invited" | "archived";
  invited_at: string | null;
  /** Déjà inscrit avec cet e-mail. */
  joined: boolean;
  /** Provenance : « client » = bouton « Envoyé avec .wave » d'une page d'écoute. */
  source?: string;
}

export interface AdminOverview {
  generated_at: string;
  /** Null tant que la migration de la jauge n'est pas appliquée. */
  storage?: AdminStorage | null;
  testers: AdminTester[];
  feedback: AdminFeedback[];
  /** La table des avis existe (migration appliquée). */
  feedback_ready: boolean;
  /** Candidatures reçues via /testeur (absent tant que la migration n'est pas appliquée). */
  applications?: AdminApplication[];
  applications_ready?: boolean;
  /** Lien d'installation à envoyer aux candidats retenus (/installer/<code>). */
  invite_url?: string | null;
  /** Relances automatiques des testeurs (absent tant que la migration n'est pas appliquée). */
  nudges?: { ready: boolean; enabled: boolean; log: AdminNudge[] };
}

export type NudgeKind = NonNullable<AdminTester["nudge"]>;

/** Relance envoyée (ou tentée) à un testeur. « stop » : le testeur a demandé à ne plus en recevoir. */
export interface AdminNudge {
  user_id: string;
  kind: NudgeKind | "stop";
  status: "sent" | "failed" | "stop";
  error: string | null;
  sent_at: string;
}

/** Une relance par étape et par testeur, au plus. Le propriétaire n'est jamais relancé. */
export function pendingNudges(testers: AdminTester[], log: AdminNudge[]) {
  const done = new Set(log.filter((n) => n.status !== "failed").map((n) => `${n.user_id}:${n.kind}`));
  const stopped = new Set(log.filter((n) => n.kind === "stop").map((n) => n.user_id));
  return testers.filter((t) => t.nudge && !t.is_admin && t.email && !stopped.has(t.id) && !done.has(`${t.id}:${t.nudge}`)) as (AdminTester & { nudge: NudgeKind })[];
}

/** Nombre maximum de relances par passage (Brevo gratuit : 300 e-mails par jour pour tout .wave). */
export const NUDGES_PER_RUN = 20;

export const STAGES: { id: TesterStage; label: string; short: string }[] = [
  { id: "inscrit", label: "Inscrits", short: "Inscrit" },
  { id: "projet", label: "Ont créé un projet", short: "Projet créé" },
  { id: "client", label: "Lien ouvert par un client", short: "Client venu" },
  { id: "retours", label: "Retours client reçus", short: "Retours reçus" },
  { id: "valide", label: "Projet validé ou payé", short: "Validé" },
];

export const NUDGES: Record<NonNullable<AdminTester["nudge"]>, { label: string; subject: string; body: string }> = {
  "sans-projet": {
    label: "Pas encore de projet",
    subject: "Ton accès .wave",
    body:
      "Salut ! Tu as eu le temps de jeter un œil à .wave ? Le plus simple pour tester : dépose un mix en cours avec « + Nouveau », puis envoie le lien à ton client. Si tu bloques quelque part, dis-le-moi, ça m’aide énormément 🙏",
  },
  "sans-client": {
    label: "Lien jamais ouvert par un client",
    subject: ".wave : envoie le lien à ton client",
    body:
      "Salut ! J’ai vu que tu as créé un projet sur .wave, merci ! L’étape qui fait la différence : envoyer le lien à ton client (bouton « Partager »). Il écoute et laisse ses notes sans créer de compte. Tu me diras ce qu’il en pense ?",
  },
  inactif: {
    label: "Inactif depuis 7 jours",
    subject: "Ton avis sur .wave",
    body:
      "Salut ! Ça fait quelques jours que tu n’es pas repassé sur .wave. Trois petites questions, deux minutes max :\n1. Qu’est-ce qui t’a bloqué ou agacé ?\n2. Ton client a-t-il compris tout seul comment laisser ses notes ?\n3. Si c’était payant, tu paierais combien par mois, et pourquoi ?",
  },
};
