import type { ClientActivity, TrackProject } from "@/lib/types";

/** Au-delà, une action du studio restée sans visite du client mérite une relance. */
export const NUDGE_AFTER_MS = 12 * 3600 * 1000;

export interface ActivitySummary {
  opens: number;
  lastSeen: string | null;
  firstSeen: string | null;
  /** Versions écoutées au moins 10 secondes. */
  heard: Set<string>;
  /** Dernière écoute de chaque version. */
  heardAt: Record<string, string>;
  latestLabel: string | null;
  latestHeard: boolean;
  /** Dernière action du studio que le client devrait voir (version ou réponse). */
  lastStudioAction: { kind: "version" | "reply"; at: string; label?: string } | null;
  /** Le client n'est pas revenu depuis cette action (et elle date de plus de 12 h). */
  needsNudge: boolean;
}

const latest = (dates: (string | null | undefined)[]) => (dates.filter(Boolean) as string[]).sort().pop() || null;

export function summarizeActivity(p: TrackProject, now = Date.now()): ActivitySummary {
  const events: ClientActivity[] = p.activity || [];
  const opens = events.filter((e) => e.kind === "open");
  const heardAt: Record<string, string> = {};
  for (const e of events) {
    if (e.kind === "listen" && e.version_label && (!heardAt[e.version_label] || heardAt[e.version_label] < e.created_at)) {
      heardAt[e.version_label] = e.created_at;
    }
  }
  const lastSeen = latest(events.map((e) => e.created_at));
  const firstSeen = (events.map((e) => e.created_at).sort()[0] as string | undefined) || null;
  const latestVersion = p.versions[p.versions.length - 1];
  const latestLabel = latestVersion?.label || null;

  const lastVersionAt = latestVersion?.created_at || null;
  const lastReplyAt = latest(p.comments.filter((c) => c.author_role === "creator" && c.parent_id).map((c) => c.created_at));
  const lastStudioAction =
    lastVersionAt && (!lastReplyAt || lastVersionAt >= lastReplyAt)
      ? { kind: "version" as const, at: lastVersionAt, label: latestLabel || undefined }
      : lastReplyAt
      ? { kind: "reply" as const, at: lastReplyAt }
      : null;

  const inReview = !p.approved_at && !(p.price_cents > 0 && p.is_paid);
  const needsNudge =
    inReview &&
    Boolean(lastStudioAction) &&
    now - new Date(lastStudioAction!.at).getTime() > NUDGE_AFTER_MS &&
    (!lastSeen || lastSeen < lastStudioAction!.at);

  return {
    opens: opens.length,
    lastSeen,
    firstSeen,
    heard: new Set(Object.keys(heardAt)),
    heardAt,
    latestLabel,
    latestHeard: latestLabel ? Boolean(heardAt[latestLabel]) : false,
    lastStudioAction,
    needsNudge,
  };
}

/** « il y a 5 min », « il y a 3 h », « hier », « il y a 4 jours », « le 2 décembre ». */
export function sinceLabel(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "";
  const diff = Math.max(0, now - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return "à l’instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return "hier";
  if (d < 7) return `il y a ${d} jours`;
  return `le ${new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
}

/** Version courte d'un libellé : « V2 · Master Final » → « V2 ». */
export const shortLabel = (label?: string | null) => (label || "").split("·")[0].trim() || label || "";
