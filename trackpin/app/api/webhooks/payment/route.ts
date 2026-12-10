import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { appUrl, notifyClient, PROJECT_FIELDS, type NotifyProject } from "@/lib/server/notifications";
import { notifyStudio } from "@/lib/server/studioAlerts";
import { accountSnapshot, retrieveAccount, stripeConfig, verifyStripeSignature } from "@/lib/server/stripe";

export const runtime = "nodejs";

interface CheckoutSession {
  id?: string;
  payment_status?: string;
  amount_total?: number;
  currency?: string;
  metadata?: { project_id?: string; share_token?: string };
}

/**
 * Webhook Stripe (signé). Deux sources possibles, chacune avec son secret :
 *  - les paiements (checkout.session.completed / async_payment_succeeded) → débloque le master ;
 *  - les comptes des studios (événements « légers » v2.core.account…, destination « comptes connectés »)
 *    → relit le compte chez Stripe et met à jour son statut.
 */
export async function POST(req: Request) {
  const secrets = [stripeConfig.webhookSecret, stripeConfig.connectWebhookSecret].filter(Boolean);

  // Sans secret, impossible de prouver que l'appel vient de Stripe : on refuse tout.
  if (secrets.length === 0) {
    return NextResponse.json({ error: "Webhook non configuré" }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature") || "";
  if (!secrets.some((s) => verifyStripeSignature(rawBody, signature, s))) {
    return NextResponse.json({ error: "Signature invalide" }, { status: 401 });
  }

  let event: { id?: string; type?: string; data?: { object?: unknown }; related_object?: { id?: string } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Payload invalide" }, { status: 400 });
  }

  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  }
  const admin = supabaseAdmin;

  // --- Statut d'un compte studio (Accounts v2 : l'événement ne contient que l'identifiant, on relit le compte)
  const accountId =
    event.type?.startsWith("v2.core.account") ? event.related_object?.id
    : event.type === "account.updated" ? (event.data?.object as { id?: string } | undefined)?.id
    : undefined;
  if (event.type?.startsWith("v2.core.account") || event.type === "account.updated") {
    if (accountId && /^acct_[A-Za-z0-9]{6,64}$/.test(accountId)) {
      const { data: known } = await admin.from("studio_payment_accounts").select("user_id").eq("stripe_account_id", accountId).maybeSingle();
      if (known) {
        const fresh = await retrieveAccount(accountId);
        if (fresh.ok) await admin.from("studio_payment_accounts").update(accountSnapshot(fresh.data)).eq("stripe_account_id", accountId);
      }
    }
    return NextResponse.json({ received: true });
  }

  // --- Paiement d'un master
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return NextResponse.json({ received: true, ignored: true });
  }
  const session = (event.data?.object || {}) as CheckoutSession;
  const projectId = session.metadata?.project_id;
  const shareToken = session.metadata?.share_token;
  // Paiement différé pas encore arrivé : on attendra async_payment_succeeded
  if (session.payment_status !== "paid" || !projectId || !shareToken) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const { data: project } = await admin
    .from("projects")
    .select("id, price_cents, currency, is_paid")
    .eq("id", projectId)
    .eq("share_token", shareToken)
    .maybeSingle();

  if (!project) {
    return NextResponse.json({ received: true, ignored: true });
  }

  // Le montant payé doit couvrir le prix du master, dans la bonne devise.
  const paidCents = Number(session.amount_total ?? 0);
  const sameCurrency = (session.currency || "").toLowerCase() === (project.currency || "eur").toLowerCase();
  if (!sameCurrency || paidCents < project.price_cents) {
    return NextResponse.json({ received: true, ignored: true, reason: "montant insuffisant" });
  }

  if (!project.is_paid) {
    const orderId = String(session.id || event.id || "stripe");
    const { data: updated } = await admin
      .from("projects")
      .update({ is_paid: true, payment_reference: orderId })
      .eq("id", project.id)
      .eq("is_paid", false)
      .select(PROJECT_FIELDS)
      .maybeSingle();

    // Le client reçoit son lien de téléchargement par e-mail (une seule fois par commande).
    // Un échec d'e-mail ne doit jamais faire échouer le webhook : le paiement est déjà enregistré.
    if (updated) {
      const u = updated as NotifyProject;
      try {
        await notifyClient(admin, u, "paid", `order-${orderId}`, { baseUrl: appUrl(req) });
      } catch {
        /* journalisé dans client_notifications quand c'est possible */
      }
      // Le studio est prévenu aussi (s'il a gardé l'alerte « Paiement reçu »)
      try {
        const amountLabel = new Intl.NumberFormat("fr-FR", { style: "currency", currency: (u.currency || "eur").toUpperCase() }).format(
          u.price_cents / 100
        );
        await notifyStudio(admin, u, "paid", `order-${orderId}`, { baseUrl: appUrl(req), clientName: "Votre client", amountLabel });
      } catch {
        /* journalisé dans studio_notifications quand c'est possible */
      }
    }
  }

  return NextResponse.json({ received: true });
}
