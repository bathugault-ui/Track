import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { createLemonCheckout, isLemonApiConfigured } from "@/lib/server/lemonsqueezy";

/**
 * Démarre le paiement du coffret de livraison.
 *
 * Sécurité : cette route ne débloque JAMAIS un projet réel par elle-même en production.
 * Le passage à is_paid = true se fait uniquement via le webhook signé Lemon Squeezy
 * (/api/webhooks/payment). Le déblocage direct n'existe que :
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
    .select("id, title, price_cents, is_paid, master_file_path")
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

  // 2. Paiement réel : page Lemon Squeezy au prix exact du projet ; le webhook signé débloquera le projet.
  if (isLemonApiConfigured) {
    const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
    const checkoutUrl = await createLemonCheckout({
      priceCents: project.price_cents,
      title: project.title || "TrackPin",
      shareToken,
      redirectUrl: `${origin.replace(/\/$/, "")}/share/${shareToken}?paiement=ok`,
    });
    if (!checkoutUrl) {
      return NextResponse.json({ error: "Le paiement n'a pas pu démarrer. Réessayez dans un instant." }, { status: 502 });
    }
    return NextResponse.json({ checkoutUrl });
  }

  // 2 bis. Ancien mode : lien de paiement fixe (le prix du produit doit couvrir celui du projet).
  const externalCheckout = process.env.NEXT_PUBLIC_LEMONSQUEEZY_CHECKOUT_URL;
  if (externalCheckout) {
    const url = new URL(externalCheckout);
    url.searchParams.set("checkout[custom][share_token]", shareToken);
    return NextResponse.json({ checkoutUrl: url.toString() });
  }

  // 3. Mode test explicite, interdit en production.
  const testModeAllowed =
    process.env.PAYMENT_TEST_MODE === "true" && process.env.VERCEL_ENV !== "production";

  if (!testModeAllowed) {
    return NextResponse.json(
      { error: "Le paiement en ligne n'est pas encore configuré pour ce studio." },
      { status: 503 }
    );
  }

  const { error } = await supabaseAdmin
    .from("projects")
    .update({ is_paid: true, payment_reference: `test_pay_${Date.now()}` })
    .eq("id", project.id);

  if (error) {
    return NextResponse.json({ error: "Échec du déblocage test" }, { status: 500 });
  }

  return NextResponse.json({ unlocked: true, test: true });
}
