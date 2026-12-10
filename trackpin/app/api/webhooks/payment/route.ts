import crypto from "crypto";
import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { appUrl, notifyClient, PROJECT_FIELDS, type NotifyProject } from "@/lib/server/notifications";
import { notifyStudio } from "@/lib/server/studioAlerts";

/** Comparaison à temps constant : ne révèle pas, via le temps de réponse, combien de caractères sont corrects. */
function isValidSignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;

  // Sans secret, impossible de prouver que l'appel vient de Lemon Squeezy : on refuse tout.
  if (!secret) {
    return NextResponse.json({ error: "Webhook non configuré" }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-signature") || "";

  if (!isValidSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Signature invalide" }, { status: 401 });
  }

  let payload: {
    meta?: { event_name?: string; custom_data?: { share_token?: string } };
    data?: { id?: string | number; attributes?: { status?: string; total?: number; currency?: string } };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Payload invalide" }, { status: 400 });
  }

  const eventName = payload.meta?.event_name;
  const shareToken = payload.meta?.custom_data?.share_token;
  const attributes = payload.data?.attributes || {};

  if (eventName !== "order_created" || attributes.status !== "paid" || !shareToken) {
    return NextResponse.json({ received: true, ignored: true });
  }

  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  }

  const { data: project } = await supabaseAdmin
    .from("projects")
    .select("id, price_cents, currency, is_paid")
    .eq("share_token", shareToken)
    .single();

  if (!project) {
    return NextResponse.json({ received: true, ignored: true });
  }

  // Le montant payé doit couvrir le prix du coffret, dans la bonne devise.
  const paidCents = Number(attributes.total ?? 0);
  const sameCurrency =
    !attributes.currency || attributes.currency.toLowerCase() === project.currency.toLowerCase();

  if (!sameCurrency || paidCents < project.price_cents) {
    return NextResponse.json({ received: true, ignored: true, reason: "montant insuffisant" });
  }

  if (!project.is_paid) {
    const orderId = String(payload.data?.id || "ls_order");
    const { data: updated } = await supabaseAdmin
      .from("projects")
      .update({ is_paid: true, payment_reference: orderId })
      .eq("id", project.id)
      .eq("is_paid", false)
      .select(PROJECT_FIELDS)
      .maybeSingle();

    // Le client reçoit son lien de téléchargement par e-mail (une seule fois par commande).
    // Un échec d'e-mail ne doit jamais faire échouer le webhook : le paiement est déjà enregistré.
    if (updated) {
      try {
        await notifyClient(supabaseAdmin, updated as NotifyProject, "paid", `order-${orderId}`, { baseUrl: appUrl(req) });
      } catch {
        /* journalisé dans client_notifications quand c'est possible */
      }
    }
    // Le studio est prévenu aussi (s'il a gardé l'alerte « Paiement reçu »)
    if (updated) {
      try {
        const u = updated as NotifyProject;
        const amountLabel = new Intl.NumberFormat("fr-FR", { style: "currency", currency: (u.currency || "eur").toUpperCase() }).format(
          u.price_cents / 100
        );
        await notifyStudio(supabaseAdmin, u, "paid", `order-${orderId}`, { baseUrl: appUrl(req), clientName: "Votre client", amountLabel });
      } catch {
        /* journalisé dans studio_notifications quand c'est possible */
      }
    }
  }

  return NextResponse.json({ received: true });
}
