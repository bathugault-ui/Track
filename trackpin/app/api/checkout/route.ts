import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { createCheckoutSession, isStripeConfigured, isUnknownAccountError, MIN_CHARGE_CENTS } from "@/lib/server/stripe";
import { appUrl } from "@/lib/server/notifications";
import { CARD_PAYMENTS } from "@/lib/paymentMode";

export const runtime = "nodejs";

/**
 * Démarre le paiement du master par le client.
 *
 * L'argent va au studio propriétaire du projet (son compte Stripe Connect), jamais ailleurs.
 * Sécurité : cette route ne débloque JAMAIS un projet réel par elle-même en production.
 * Le passage à is_paid = true se fait uniquement via le webhook signé Stripe (/api/webhooks/payment).
 * Le déblocage direct n'existe que :
 *  - en Mode Démo (aucune base Supabase configurée : il n'y a rien de réel à débloquer) ;
 *  - en mode test explicite (PAYMENT_TEST_MODE=true), jamais sur l'environnement production de Vercel.
 */
export async function POST(req: Request) {
  let shareToken: unknown;
  try {
    ({ shareToken } = await req.json());
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  if (typeof shareToken !== "string" || shareToken.length < 6 || shareToken.length > 64) {
    return NextResponse.json({ error: "Lien de partage invalide" }, { status: 400 });
  }

  // 1. Mode Démo : pas de base de données, rien de réel à protéger.
  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ unlocked: true, demo: true });
  }

  const { data: project } = await supabaseAdmin
    .from("projects")
    .select("id, user_id, title, price_cents, currency, is_paid, master_file_path, client_email")
    .eq("share_token", shareToken)
    .single();

  if (!project) {
    return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  }

  if (project.is_paid || project.price_cents <= 0) {
    return NextResponse.json({ unlocked: true });
  }

  // On n'encaisse jamais un paiement si le master à livrer n'est pas déposé
  if (!project.master_file_path) {
    return NextResponse.json(
      { error: "Le master final est en préparation : le paiement ouvrira dès qu'il sera déposé." },
      { status: 409 }
    );
  }

  // 2. Mode test explicite, interdit en production (utile avant d'avoir Stripe).
  const testModeAllowed = process.env.PAYMENT_TEST_MODE === "true" && process.env.VERCEL_ENV !== "production";
  if (!isStripeConfigured() && testModeAllowed) {
    const { error } = await supabaseAdmin
      .from("projects")
      .update({ is_paid: true, payment_reference: `test_pay_${Date.now()}` })
      .eq("id", project.id);
    if (error) return NextResponse.json({ error: "Échec du déblocage test" }, { status: 500 });
    return NextResponse.json({ unlocked: true, test: true });
  }

  // Bêta : pas de paiement par carte, le client règle le studio directement
  if (!CARD_PAYMENTS) {
    return NextResponse.json(
      { error: "Le paiement par carte n'est pas ouvert : réglez le studio directement, il débloquera le master." },
      { status: 409 }
    );
  }

  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "Le paiement en ligne n'est pas encore configuré sur .wave." }, { status: 503 });
  }

  // 3. Le studio doit avoir activé ses paiements : c'est lui qui encaisse.
  const [{ data: account }, { data: profile }] = await Promise.all([
    supabaseAdmin
      .from("studio_payment_accounts")
      .select("stripe_account_id, charges_enabled")
      .eq("user_id", project.user_id)
      .maybeSingle(),
    supabaseAdmin.from("profiles").select("studio_name").eq("id", project.user_id).maybeSingle(),
  ]);
  const studioName = (profile?.studio_name || "").trim() || "votre studio";

  if (!account?.charges_enabled) {
    return NextResponse.json(
      { error: `Le paiement en ligne n'est pas encore ouvert par ${studioName}. Prévenez-le : il l'active en quelques minutes.` },
      { status: 409 }
    );
  }

  if (project.price_cents < MIN_CHARGE_CENTS) {
    return NextResponse.json({ error: "Montant trop faible pour un paiement par carte." }, { status: 409 });
  }

  const origin = appUrl(req).replace(/\/$/, "");
  const page = `${origin}/share/${encodeURIComponent(shareToken)}`;
  const session = await createCheckoutSession({
    accountId: account.stripe_account_id,
    projectId: project.id,
    shareToken,
    title: project.title || ".wave",
    studioName,
    amountCents: project.price_cents,
    currency: project.currency || "eur",
    customerEmail: project.client_email,
    successUrl: `${page}?paiement=ok`,
    cancelUrl: page,
  });

  if (!session.ok && isUnknownAccountError(session.status, session.error)) {
    // Le compte du studio a été ouvert avec une autre clé Stripe : il doit le réactiver.
    console.error(`[checkout] compte studio inconnu de Stripe (${session.error}) : réinitialisé`);
    await supabaseAdmin.from("studio_payment_accounts").delete().eq("user_id", project.user_id);
    return NextResponse.json(
      { error: `Le paiement en ligne doit être réactivé par ${studioName}. Prévenez-le : il le fait en quelques minutes.` },
      { status: 409 }
    );
  }
  if (!session.ok || !session.data.url) {
    console.error(`[checkout] refus de Stripe (${session.status}) : ${session.error || "sans message"}`);
    return NextResponse.json({ error: "Le paiement n'a pas pu démarrer. Réessayez dans un instant." }, { status: 502 });
  }
  return NextResponse.json({ checkoutUrl: session.data.url });
}
