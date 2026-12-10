import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isStripeConfigured, listCompletedCheckoutSessions, retrieveCheckoutSession } from "@/lib/server/stripe";
import { markProjectPaid, sessionPaysProject, type PaidSession } from "@/lib/server/unlock";
import { appUrl } from "@/lib/server/notifications";

export const runtime = "nodejs";

/**
 * Vérification au retour du client (filet de sécurité si le webhook tarde ou échoue).
 * Body : { shareToken, sessionId? }
 *
 * Le navigateur ne fait que DEMANDER : c'est le serveur qui interroge Stripe avec la clé secrète
 * et ne débloque que si Stripe confirme un paiement de ce projet, au bon montant et dans la bonne devise.
 */
export async function POST(req: Request) {
  let body: { shareToken?: unknown; sessionId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const { shareToken, sessionId } = body;
  if (typeof shareToken !== "string" || shareToken.length < 6 || shareToken.length > 64) {
    return NextResponse.json({ error: "Lien de partage invalide" }, { status: 400 });
  }
  if (!isAdminConfigured || !supabaseAdmin || !isStripeConfigured()) {
    return NextResponse.json({ paid: false });
  }
  const admin = supabaseAdmin;

  const { data: project } = await admin
    .from("projects")
    .select("id, share_token, price_cents, currency, is_paid")
    .eq("share_token", shareToken)
    .maybeSingle();
  if (!project) return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  if (project.is_paid) return NextResponse.json({ paid: true });
  if (project.price_cents <= 0) return NextResponse.json({ paid: false });

  let found: PaidSession | null = null;
  if (typeof sessionId === "string" && /^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(sessionId)) {
    const res = await retrieveCheckoutSession(sessionId);
    if (res.ok && sessionPaysProject(res.data as PaidSession, project)) found = res.data as PaidSession;
  } else {
    // Identifiant inconnu (ancien lien, autre appareil) : on cherche parmi les derniers paiements terminés
    const res = await listCompletedCheckoutSessions();
    if (res.ok) found = ((res.data.data || []) as PaidSession[]).find((s) => sessionPaysProject(s, project)) || null;
    else console.error(`[confirm] liste des paiements refusée par Stripe (${res.status}) : ${res.error}`);
  }

  if (!found) return NextResponse.json({ paid: false });
  await markProjectPaid(admin, project.id, String(found.id || "stripe"), appUrl(req));
  return NextResponse.json({ paid: true });
}
