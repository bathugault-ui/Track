import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  accountSnapshot,
  ACCOUNT_TOKEN_KEY_MISSING,
  createAccountToken,
  createDashboardLink,
  createExpressAccount,
  createOnboardingLink,
  isStripeConfigured,
  PAYOUT_COUNTRIES,
  platformFeePercent,
  isUnknownAccountError,
  retrieveAccount,
  stripeMode,
  type PayoutCountry,
} from "@/lib/server/stripe";
import { appUrl } from "@/lib/server/notifications";
import { payoutStateOf, type PayoutRow, type PayoutStatus } from "@/lib/payouts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROW_FIELDS = "user_id, stripe_account_id, country, details_submitted, charges_enabled, payouts_enabled, requirements_due, disabled_reason";
type Row = PayoutRow & { user_id: string; stripe_account_id: string };

/** Traduit en clair les refus fréquents de Stripe à l'ouverture d'un compte studio. */
function explainStripe(step: string, status: number, message?: string): string {
  const m = (message || "").toLowerCase();
  console.error(`[payouts] ${step} refusé par Stripe (${status}) : ${message || "sans message"}`);
  if (m.includes("signed up for connect") || (m.includes("connect") && m.includes("not enabled")))
    return "Stripe Connect n'est pas encore activé sur le compte Stripe de TrackPin (Stripe › Connect › Commencer).";
  if (m.includes("platform-profile") || (m.includes("responsibilities") && !m.includes("losses_collector")))
    return "Le profil de plateforme Connect n'est pas terminé : Stripe › Paramètres › Connect › Profil de la plateforme.";
  if (m.includes("express") && m.includes("dashboard"))
    return "Les comptes Express ne sont pas autorisés : Stripe › Paramètres › Connect, activez les comptes Express.";
  const said = message ? ` (Stripe : « ${message.slice(0, 220)} »)` : "";
  if (status === 401) return `La clé Stripe enregistrée dans Vercel est refusée : vérifiez STRIPE_SECRET_KEY.${said}`;
  if (status === 403) return `La clé Stripe n'a pas les droits nécessaires : utilisez la clé secrète standard (sk_…), pas une clé restreinte.${said}`;
  if (status === 0) return "Stripe est injoignable pour le moment. Réessayez dans un instant.";
  return `Stripe a refusé la demande${message ? ` : « ${message.slice(0, 200)} »` : "."}`;
}

async function authUser(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) return { error: NextResponse.json({ error: "Base de données non configurée" }, { status: 503 }) };
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { error: NextResponse.json({ error: "Connexion requise" }, { status: 401 }) };
  const { data } = await supabaseAdmin.auth.getUser(token);
  if (!data.user) return { error: NextResponse.json({ error: "Session invalide" }, { status: 401 }) };
  return { user: data.user, admin: supabaseAdmin };
}

function statusOf(row: Row | null): PayoutStatus {
  return {
    state: payoutStateOf(row),
    country: row?.country ?? null,
    payoutsEnabled: Boolean(row?.payouts_enabled),
    requirementsDue: row?.requirements_due ?? 0,
    feePercent: platformFeePercent(),
    testMode: stripeMode() === "test",
    configured: isStripeConfigured(),
  };
}

/**
 * Relit le compte chez Stripe et met à jour la copie locale. En cas d'échec, garde la copie,
 * sauf si Stripe ne connaît plus ce compte (clé changée) : on l'oublie pour pouvoir le réouvrir.
 */
async function refresh(admin: NonNullable<typeof supabaseAdmin>, row: Row): Promise<Row | null> {
  const res = await retrieveAccount(row.stripe_account_id);
  if (!res.ok && isUnknownAccountError(res.status, res.error)) {
    console.error(`[payouts] compte ${row.stripe_account_id} inconnu de la clé Stripe actuelle : on le réinitialise`);
    await admin.from("studio_payment_accounts").delete().eq("user_id", row.user_id);
    return null;
  }
  if (!res.ok) {
    console.error(`[payouts] relecture du compte refusée (${res.status}) : ${res.error || "sans message"}`);
    return row;
  }
  const snap = accountSnapshot(res.data);
  const { data } = await admin
    .from("studio_payment_accounts")
    .update(snap)
    .eq("user_id", row.user_id)
    .select(ROW_FIELDS)
    .single();
  return (data as Row) || { ...row, ...snap };
}

/** GET : état du compte de paiement du studio connecté (relu chez Stripe). */
export async function GET(req: Request) {
  const auth = await authUser(req);
  if (auth.error) return auth.error;
  const { user, admin } = auth;
  const { data } = await admin.from("studio_payment_accounts").select(ROW_FIELDS).eq("user_id", user.id).maybeSingle();
  let row: Row | null = (data as Row) || null;
  if (row && isStripeConfigured()) row = await refresh(admin, row);
  return NextResponse.json(statusOf(row));
}

/**
 * POST { action: "onboard", country? } → { url } : page Stripe pour ouvrir ou compléter le compte.
 * POST { action: "dashboard" } → { url } : espace Stripe du studio (versements, remboursements).
 */
export async function POST(req: Request) {
  const auth = await authUser(req);
  if (auth.error) return auth.error;
  const { user, admin } = auth;
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "Le paiement en ligne n'est pas encore configuré sur TrackPin." }, { status: 503 });
  }

  let body: { action?: unknown; country?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const { data } = await admin.from("studio_payment_accounts").select(ROW_FIELDS).eq("user_id", user.id).maybeSingle();
  let row: Row | null = (data as Row) || null;
  const base = appUrl(req).replace(/\/$/, "");

  if (body.action === "dashboard") {
    if (!row) return NextResponse.json({ error: "Activez d'abord les paiements." }, { status: 409 });
    row = await refresh(admin, row);
    if (!row) return NextResponse.json({ error: "Votre compte de paiement doit être réactivé : touchez « Activer les paiements »." }, { status: 409 });
    if (!row.details_submitted) return NextResponse.json({ error: "Terminez d'abord votre inscription Stripe." }, { status: 409 });
    const link = await createDashboardLink(row.stripe_account_id);
    if (!link.ok && isUnknownAccountError(link.status, link.error)) {
      await admin.from("studio_payment_accounts").delete().eq("user_id", user.id);
      return NextResponse.json(
        { error: "Ce compte de paiement n'existe plus chez Stripe (clé changée). Fermez et rouvrez cette fenêtre, puis touchez « Activer les paiements »." },
        { status: 409 }
      );
    }
    if (!link.ok || !link.data.url) return NextResponse.json({ error: explainStripe("espace Stripe", link.status, link.error) }, { status: 502 });
    return NextResponse.json({ url: link.data.url });
  }

  if (body.action !== "onboard") return NextResponse.json({ error: "Requête invalide" }, { status: 400 });

  // Compte ouvert avec une autre clé Stripe : on le vérifie avant d'envoyer vers l'inscription
  if (row) row = await refresh(admin, row);

  if (!row) {
    const country = (typeof body.country === "string" ? body.country.toUpperCase() : "FR") as PayoutCountry;
    if (!PAYOUT_COUNTRIES.includes(country)) return NextResponse.json({ error: "Pays non pris en charge" }, { status: 400 });
    const { data: profile } = await admin.from("profiles").select("studio_name").eq("id", user.id).maybeSingle();
    const token = await createAccountToken({ email: user.email, displayName: profile?.studio_name });
    if (!token.ok || !token.data.id) {
      if (token.error === ACCOUNT_TOKEN_KEY_MISSING) {
        console.error("[payouts] clé publiable Stripe absente ou d'un autre mode que la clé secrète");
        return NextResponse.json(
          { error: "Il manque la clé publiable Stripe (pk_live_…) dans Vercel : STRIPE_PUBLISHABLE_KEY." },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: explainStripe("jeton de compte", token.status, token.error) }, { status: 502 });
    }
    const created = await createExpressAccount({ userId: user.id, country, accountToken: token.data.id });
    if (!created.ok || !created.data.id) {
      return NextResponse.json({ error: explainStripe("création du compte", created.status, created.error) }, { status: 502 });
    }
    const { error } = await admin.from("studio_payment_accounts").insert({
      user_id: user.id,
      stripe_account_id: created.data.id,
      country,
      ...accountSnapshot(created.data),
    });
    // Deux onglets en même temps : on garde la ligne déjà enregistrée
    const { data: saved } = await admin.from("studio_payment_accounts").select(ROW_FIELDS).eq("user_id", user.id).maybeSingle();
    if (!saved) {
      console.error(`[payouts] enregistrement du compte impossible : ${error?.message || "ligne introuvable"}`);
      return NextResponse.json({ error: "Le compte Stripe est créé mais TrackPin n'a pas pu l'enregistrer. Réessayez." }, { status: 500 });
    }
    row = saved as Row;
  }

  const back = `${base}/dashboard?reglages=paiements`;
  const link = await createOnboardingLink(row.stripe_account_id, `${back}&stripe=relancer`, `${back}&stripe=retour`);
  if (!link.ok || !link.data.url) {
    return NextResponse.json({ error: explainStripe("lien d'inscription", link.status, link.error) }, { status: 502 });
  }
  return NextResponse.json({ url: link.data.url });
}
