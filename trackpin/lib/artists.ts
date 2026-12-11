import type { TrackProject } from "@/lib/types";

/** Artiste (client) d'un studio : regroupe ses projets derrière un lien unique. */
export interface StudioClient {
  id: string;
  name: string;
  email: string | null;
  token: string;
  created_at: string;
}

/** Projet tel que l'artiste le voit dans son espace (champs sûrs uniquement). */
export interface ArtistSpaceProject {
  title: string;
  share_token: string;
  created_at: string;
  price_cents: number;
  currency: string;
  is_paid: boolean;
  has_master: boolean;
  approved_at: string | null;
  approved_version: string | null;
  feedback_sent_version: string | null;
  versions: number;
  last_version: string | null;
  last_version_at: string | null;
  open_notes: number;
  unread_from_studio: number;
}

export const artistPath = (token: string) => `/artiste/${token}`;

const euros = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 ? 2 : 0 });

export type ArtistStatusTone = "action" | "wait" | "pay" | "done";

/** Où en est le projet, du point de vue de l'artiste. */
export function artistStatus(p: Pick<ArtistSpaceProject, "versions" | "last_version" | "approved_at" | "price_cents" | "is_paid" | "has_master" | "feedback_sent_version">): {
  label: string;
  tone: ArtistStatusTone;
} {
  const shortV = (p.last_version || "").split("·")[0].trim();
  if (p.versions === 0) return { label: "En préparation par le studio", tone: "wait" };
  if (p.approved_at) {
    if (p.price_cents > 0 && !p.is_paid) return { label: `Validé · à régler ${euros(p.price_cents)}`, tone: "pay" };
    return { label: p.has_master ? "Terminé · master disponible" : "Validé · master en préparation", tone: "done" };
  }
  if (p.feedback_sent_version && p.feedback_sent_version === p.last_version) return { label: "Retours envoyés · le studio corrige", tone: "wait" };
  return { label: `${shortV || "Nouvelle version"} à écouter`, tone: "action" };
}

/** Résumé d'un artiste pour le studio (nombre de projets, montant à régler). */
export function artistSummary(client: StudioClient, projects: TrackProject[]) {
  const own = projects.filter((p) => p.client_id === client.id);
  const toPay = own.filter((p) => p.price_cents > 0 && !p.is_paid).reduce((s, p) => s + p.price_cents, 0);
  const last = own
    .map((p) => p.versions[p.versions.length - 1]?.created_at || p.created_at || "")
    .sort()
    .pop();
  return { projects: own, count: own.length, toPay, toPayLabel: toPay ? euros(toPay) : "", last: last || null };
}

export const DEMO_ARTISTS: StudioClient[] = [
  { id: "artist-lucas", name: "Lucas", email: "lucas@exemple.fr", token: "demo", created_at: "2026-11-20T10:00:00Z" },
  { id: "artist-ines", name: "Inès", email: "ines@exemple.fr", token: "demo-ines", created_at: "2026-11-28T10:00:00Z" },
];

/** Démo : projets rattachés à chaque artiste. */
export const DEMO_PROJECT_ARTIST: Record<string, string> = {
  "demo-project-1": "artist-lucas",
  "demo-project-3": "artist-lucas",
  "demo-project-2": "artist-ines",
};
