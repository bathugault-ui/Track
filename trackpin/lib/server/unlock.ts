import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyClient, PROJECT_FIELDS, type NotifyProject } from "@/lib/server/notifications";
import { notifyStudio } from "@/lib/server/studioAlerts";

export interface PaidSession {
  id?: string;
  payment_status?: string;
  status?: string;
  amount_total?: number;
  currency?: string;
  metadata?: { project_id?: string; share_token?: string };
}

/** Le paiement Stripe correspond-il exactement à ce projet (lien, montant, devise) ? */
export function sessionPaysProject(
  s: PaidSession,
  project: { id: string; share_token: string; price_cents: number; currency?: string | null }
): boolean {
  return (
    s.payment_status === "paid" &&
    s.metadata?.project_id === project.id &&
    s.metadata?.share_token === project.share_token &&
    Number(s.amount_total ?? 0) >= project.price_cents &&
    (s.currency || "").toLowerCase() === (project.currency || "eur").toLowerCase()
  );
}

/**
 * Débloque le master (une seule fois) et prévient le client et le studio.
 * Utilisé par le webhook Stripe ET par la vérification au retour du client : le premier arrivé gagne,
 * l'autre ne fait rien (mise à jour conditionnée à is_paid = false).
 */
export async function markProjectPaid(
  admin: SupabaseClient,
  projectId: string,
  orderId: string,
  baseUrl: string,
  opts: { alertStudio?: boolean } = {}
): Promise<boolean> {
  const { data: updated } = await admin
    .from("projects")
    .update({ is_paid: true, payment_reference: orderId })
    .eq("id", projectId)
    .eq("is_paid", false)
    .select(PROJECT_FIELDS)
    .maybeSingle();
  if (!updated) return false;

  const u = updated as NotifyProject;
  // Un échec d'e-mail ne doit jamais annuler le déblocage : le paiement est enregistré.
  try {
    await notifyClient(admin, u, "paid", `order-${orderId}`, { baseUrl });
  } catch {
    /* journalisé dans client_notifications quand c'est possible */
  }
  // Déblocage fait par le studio lui-même : inutile de lui envoyer une alerte
  if (opts.alertStudio === false) return true;
  try {
    const amountLabel = new Intl.NumberFormat("fr-FR", { style: "currency", currency: (u.currency || "eur").toUpperCase() }).format(
      u.price_cents / 100
    );
    await notifyStudio(admin, u, "paid", `order-${orderId}`, { baseUrl, clientName: "Votre client", amountLabel });
  } catch {
    /* journalisé dans studio_notifications quand c'est possible */
  }
  return true;
}
