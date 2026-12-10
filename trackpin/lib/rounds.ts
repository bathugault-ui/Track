import type { TrackProject } from "@/lib/types";

/** Choix proposés au studio pour le nombre de tours inclus (null = sans limite). */
export const ROUND_CHOICES = [null, 1, 2, 3, 4, 5, 10] as const;
export const roundChoiceLabel = (n: number | null) => (n === null ? "Sans limite" : `${n} tour${n > 1 ? "s" : ""}`);

export interface RoundInfo {
  /** Tours inclus dans le prix. */
  total: number;
  /** Tour en cours : retours du client sur la dernière version (V1 → tour 1). */
  current: number;
  /** Dernier tour inclus. */
  isLast: boolean;
  /** Tous les tours inclus sont utilisés : un nouveau retour serait un tour supplémentaire. */
  exceeded: boolean;
  /** Le client a envoyé ses retours sur la dernière version. */
  sent: boolean;
  sentAt: string | null;
  latestLabel: string;
  /** Notes du client ouvertes sur la dernière version. */
  openClientNotes: number;
  /** Notes du client épinglées après l'envoi (à envoyer aussi). */
  newSinceSent: number;
}

/**
 * Un tour = les retours du client sur une version, auxquels le studio répond par la version suivante.
 * Avec 2 tours : retours sur V1 (tour 1), retours sur V2 (tour 2), V3 = version finale à valider.
 */
export function roundInfo(p: TrackProject): RoundInfo | null {
  const total = p.revision_rounds;
  if (!total || total < 1 || p.versions.length === 0) return null;
  const current = p.versions.length;
  const latestLabel = p.versions[p.versions.length - 1].label;
  const sent = Boolean(p.feedback_sent_at) && p.feedback_sent_version === latestLabel;
  const sentAt = sent ? p.feedback_sent_at ?? null : null;
  const clientRoots = p.comments.filter((c) => c.author_role === "client" && !c.parent_id && c.version_label === latestLabel);
  return {
    total,
    current,
    isLast: current === total,
    exceeded: current > total,
    sent,
    sentAt,
    latestLabel,
    openClientNotes: clientRoots.filter((c) => !c.resolved).length,
    newSinceSent: sentAt ? clientRoots.filter((c) => c.created_at && c.created_at > sentAt).length : 0,
  };
}

/** Pastille courte : « Tour 1 sur 2 », ou « Tours inclus utilisés ». */
export function roundBadge(r: RoundInfo) {
  return r.exceeded ? `${r.total} tour${r.total > 1 ? "s" : ""} inclus utilisé${r.total > 1 ? "s" : ""}` : `Tour ${r.current} sur ${r.total}`;
}
