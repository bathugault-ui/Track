import "server-only";
import crypto from "crypto";

/**
 * Stripe Connect, sans dépendance : appels REST directs.
 * Chaque studio a un compte Stripe (API Accounts v2, tableau de bord « Express ») relié à TrackPin ;
 * le client paie le studio (charge « destination » : l'argent est transféré au studio,
 * TrackPin peut garder une commission).
 * Les nouvelles plateformes Connect doivent utiliser Accounts v2 (/v2/core/accounts) : Stripe refuse v1.
 */

const API = (process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\/$/, "");
/** Version d'API (celle de la bibliothèque officielle stripe-node 23.3.0). */
export const STRIPE_VERSION = "2026-11-18.endive";

export const stripeConfig = {
  secretKey: process.env.STRIPE_SECRET_KEY || "",
  webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  connectWebhookSecret: process.env.STRIPE_CONNECT_WEBHOOK_SECRET || "",
  /** Clé publiable (pk_…) : obligatoire en mode réel pour créer les jetons de compte. */
  publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "",
};

export const isStripeConfigured = () => /^(sk|rk)_(test|live)_/.test(stripeConfig.secretKey);
export const stripeMode = (): "test" | "live" | null =>
  isStripeConfigured() ? (stripeConfig.secretKey.includes("_live_") ? "live" : "test") : null;

/** Commission TrackPin sur chaque paiement, en % (0 par défaut, 30 au plus). */
export function platformFeePercent(): number {
  const n = Number(process.env.PLATFORM_FEE_PERCENT || "0");
  return Number.isFinite(n) ? Math.min(30, Math.max(0, n)) : 0;
}
export const platformFeeCents = (amountCents: number) => Math.round((amountCents * platformFeePercent()) / 100);

/** Pays où un studio peut ouvrir son compte (plateforme européenne). */
export const PAYOUT_COUNTRIES = ["FR", "BE", "CH", "LU"] as const;
export type PayoutCountry = (typeof PAYOUT_COUNTRIES)[number];

/** Montant minimum accepté par Stripe pour une carte en euros. */
export const MIN_CHARGE_CENTS = 50;

type Params = Record<string, unknown>;

/** { a: { b: 1 }, c: [ { d: 2 } ] } → a[b]=1&c[0][d]=2 (format attendu par Stripe). */
export function toForm(params: Params, prefix = "", out = new URLSearchParams()): URLSearchParams {
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((v, i) => {
        if (v !== null && typeof v === "object") toForm(v as Params, `${name}[${i}]`, out);
        else out.append(`${name}[${i}]`, String(v));
      });
    } else if (typeof value === "object") {
      toForm(value as Params, name, out);
    } else {
      out.append(name, String(value));
    }
  }
  return out;
}

export interface StripeResult<T> {
  ok: boolean;
  status: number;
  data: T;
  error?: string;
}

async function stripe<T = Record<string, unknown>>(
  method: "GET" | "POST",
  path: string,
  params?: Params,
  idempotencyKey?: string
): Promise<StripeResult<T>> {
  const body = params && method === "POST" ? toForm(params).toString() : undefined;
  const query = params && method === "GET" ? `?${toForm(params).toString()}` : "";
  try {
    const res = await fetch(`${API}/v1${path}${query}`, {
      method,
      headers: {
        Authorization: `Bearer ${stripeConfig.secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Stripe-Version": STRIPE_VERSION,
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body,
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
    return { ok: res.ok, status: res.status, data, error: res.ok ? undefined : data?.error?.message || `Erreur Stripe ${res.status}` };
  } catch {
    return { ok: false, status: 0, data: {} as T, error: "Stripe injoignable" };
  }
}

/** Appel à l'API v2 : corps JSON, paramètres GET en query (include[0]=…). */
async function stripeV2<T = Record<string, unknown>>(
  method: "GET" | "POST",
  path: string,
  params?: Params,
  idempotencyKey?: string,
  apiKey = stripeConfig.secretKey
): Promise<StripeResult<T>> {
  const query = params && method === "GET" ? `?${toForm(params).toString()}` : "";
  try {
    const res = await fetch(`${API}/v2${path}${query}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Stripe-Version": STRIPE_VERSION,
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: params && method === "POST" ? JSON.stringify(params) : undefined,
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
    return { ok: res.ok, status: res.status, data, error: res.ok ? undefined : data?.error?.message || `Erreur Stripe ${res.status}` };
  } catch {
    return { ok: false, status: 0, data: {} as T, error: "Stripe injoignable" };
  }
}

type CapabilityStatus = { status?: string; status_details?: { code?: string }[] };
interface RequirementEntry {
  awaiting_action_from?: string;
  minimum_deadline?: { status?: string };
}

/** Compte Stripe tel que renvoyé par /v2/core/accounts (seuls les champs utiles). */
export interface StripeAccount {
  id: string;
  identity?: { country?: string };
  configuration?: {
    merchant?: {
      capabilities?: { card_payments?: CapabilityStatus; stripe_balance?: { payouts?: CapabilityStatus } };
    };
    recipient?: {
      capabilities?: { stripe_balance?: { payouts?: CapabilityStatus; stripe_transfers?: CapabilityStatus } };
    };
  };
  requirements?: { entries?: RequirementEntry[] };
}

const ACCOUNT_INCLUDE = ["configuration.merchant", "configuration.recipient", "identity", "requirements"];

/** Ce que TrackPin garde d'un compte Stripe (jamais de données bancaires). */
export function accountSnapshot(a: StripeAccount) {
  const card = a.configuration?.merchant?.capabilities?.card_payments;
  const payouts =
    a.configuration?.merchant?.capabilities?.stripe_balance?.payouts?.status === "active" ||
    a.configuration?.recipient?.capabilities?.stripe_balance?.payouts?.status === "active";
  // Ce que le studio doit encore fournir maintenant (pas « un jour », ni ce que Stripe vérifie)
  const due = (a.requirements?.entries || []).filter(
    (e) => e.awaiting_action_from === "user" && ["currently_due", "past_due"].includes(e.minimum_deadline?.status || "")
  ).length;
  const blocked = card?.status === "rejected" || card?.status === "unsupported";
  return {
    details_submitted: due === 0,
    charges_enabled: card?.status === "active",
    payouts_enabled: payouts,
    requirements_due: due,
    disabled_reason: blocked ? String(card?.status_details?.[0]?.code || card?.status).slice(0, 120) : null,
    updated_at: new Date().toISOString(),
  };
}

/**
 * Clé utilisée pour les jetons de compte : la clé publiable si elle est fournie ;
 * à défaut, la clé secrète, que Stripe accepte seulement en mode test.
 */
function accountTokenKey(): string | null {
  if (/^pk_(test|live)_/.test(stripeConfig.publishableKey)) {
    // Ne jamais mélanger une clé publiable de test et une clé secrète réelle (ou l'inverse)
    const pkMode = stripeConfig.publishableKey.includes("_live_") ? "live" : "test";
    return pkMode === stripeMode() ? stripeConfig.publishableKey : null;
  }
  return stripeMode() === "test" ? stripeConfig.secretKey : null;
}

export const ACCOUNT_TOKEN_KEY_MISSING = "missing_publishable_key";

/**
 * Plateformes basées en France : l'e-mail et le nom du studio (et toute donnée d'identité détaillée)
 * passent par un jeton de compte (/v2/core/account_tokens). Le pays, lui, n'existe pas dans le jeton :
 * il est donné à la création du compte (identity.country).
 */
export function createAccountToken(opts: { email?: string | null; displayName?: string | null }) {
  const key = accountTokenKey();
  if (!key) return Promise.resolve<StripeResult<{ id?: string }>>({ ok: false, status: 0, data: {}, error: ACCOUNT_TOKEN_KEY_MISSING });
  return stripeV2<{ id?: string }>(
    "POST",
    "/core/account_tokens",
    {
      contact_email: opts.email || undefined,
      display_name: opts.displayName ? opts.displayName.slice(0, 100) : undefined,
    },
    undefined,
    key
  );
}

function createAccountWith(
  opts: { userId: string; country: PayoutCountry; accountToken: string },
  lossesCollector: "application" | "stripe"
) {
  return stripeV2<StripeAccount>(
    "POST",
    "/core/accounts",
    {
      account_token: opts.accountToken,
      identity: { country: opts.country.toLowerCase() },
      dashboard: "express",
      configuration: {
        // Le studio encaisse lui-même (charge destination avec on_behalf_of)
        merchant: { capabilities: { card_payments: { requested: true } }, mcc: "7929" },
        recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
      },
      defaults: {
        currency: "eur",
        locales: ["fr-FR"],
        responsibilities: { fees_collector: "application", losses_collector: lossesCollector },
        profile: { product_description: "Mixage, mastering et production audio livrés en ligne via TrackPin" },
      },
      include: ACCOUNT_INCLUDE,
      metadata: { trackpin_user_id: opts.userId },
    },
    // Deux clics rapprochés ne créent qu'un seul compte (même jeton = même demande)
    `acct-v2-${lossesCollector}-${opts.userId}-${opts.accountToken}`
  );
}

/**
 * Ouvre le compte Express du studio. Si le profil de plateforme Stripe impose que Stripe
 * couvre les pertes (« risque géré par Stripe »), on réessaie avec losses_collector = stripe.
 */
export async function createExpressAccount(opts: { userId: string; country: PayoutCountry; accountToken: string }) {
  const first = await createAccountWith(opts, "application");
  if (!first.ok && /losses_collector/.test(first.error || "") && /`?stripe`?/.test(first.error || "")) {
    return createAccountWith(opts, "stripe");
  }
  return first;
}

export const retrieveAccount = (accountId: string) =>
  stripeV2<StripeAccount>("GET", `/core/accounts/${encodeURIComponent(accountId)}`, { include: ACCOUNT_INCLUDE });

export function createOnboardingLink(accountId: string, refreshUrl: string, returnUrl: string) {
  return stripeV2<{ url?: string }>("POST", "/core/account_links", {
    account: accountId,
    use_case: {
      type: "account_onboarding",
      account_onboarding: { refresh_url: refreshUrl, return_url: returnUrl, collection_options: { fields: "currently_due" } },
    },
  });
}

/** Espace Stripe du studio (tableau de bord Express) : lien de connexion v1, compatible avec les comptes v2. */
/**
 * Le compte studio n'existe pas pour la clé Stripe actuelle : il a été ouvert avec une autre clé
 * (autre environnement de test, ou test ↔ réel). Il faut alors le réouvrir.
 */
export function isUnknownAccountError(status: number, message?: string): boolean {
  if (status === 404) return true;
  const m = (message || "").toLowerCase();
  return (
    /no such (on_behalf_of|destination|account)/.test(m) ||
    m.includes("does not have access to account") ||
    m.includes("not connected to your platform") ||
    m.includes("account does not exist") ||
    (m.includes("acct_") && (m.includes("not found") || m.includes("no such") || m.includes("does not exist") || m.includes("access")))
  );
}

export const createDashboardLink = (accountId: string) =>
  stripe<{ url?: string }>("POST", `/accounts/${encodeURIComponent(accountId)}/login_links`);

export function createCheckoutSession(opts: {
  accountId: string;
  projectId: string;
  shareToken: string;
  title: string;
  studioName: string;
  amountCents: number;
  currency: string;
  customerEmail?: string | null;
  successUrl: string;
  cancelUrl: string;
}) {
  const fee = platformFeeCents(opts.amountCents);
  const metadata = { project_id: opts.projectId, share_token: opts.shareToken };
  return stripe<{ id?: string; url?: string }>("POST", "/checkout/sessions", {
    mode: "payment",
    locale: "auto",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: opts.currency.toLowerCase(),
          unit_amount: opts.amountCents,
          product_data: {
            name: `Master · ${opts.title}`.slice(0, 120),
            description: `Livré par ${opts.studioName}`.slice(0, 200),
          },
        },
      },
    ],
    customer_email: opts.customerEmail || undefined,
    // Stripe remplace {CHECKOUT_SESSION_ID} par l'identifiant du paiement : la page client peut le vérifier
    success_url: `${opts.successUrl}${opts.successUrl.includes("?") ? "&" : "?"}session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: opts.cancelUrl,
    expires_at: Math.floor(Date.now() / 1000) + 2 * 3600,
    metadata,
    payment_intent_data: {
      // Le studio encaisse : son nom apparaît sur le relevé du client, l'argent lui est transféré
      on_behalf_of: opts.accountId,
      transfer_data: { destination: opts.accountId },
      application_fee_amount: fee > 0 ? fee : undefined,
      metadata,
    },
  });
}

/** Relit une page de paiement chez Stripe (vérification au retour du client). */
export const retrieveCheckoutSession = (id: string) =>
  stripe<Record<string, unknown>>("GET", `/checkout/sessions/${encodeURIComponent(id)}`);

/** Dernières pages de paiement terminées (secours quand l'identifiant n'est pas connu). */
export const listCompletedCheckoutSessions = () =>
  stripe<{ data?: Record<string, unknown>[] }>("GET", "/checkout/sessions", { limit: 50, status: "complete" });

/** Diagnostic : Connect (Accounts v2) est-il utilisable sur le compte TrackPin ? */
export const listConnectedAccounts = () => stripeV2<{ data?: unknown[] }>("GET", "/core/accounts", { limit: 1 });

/**
 * Vérifie l'en-tête Stripe-Signature (t=…,v1=…) : HMAC SHA-256 de « t.corps », à 5 minutes près.
 * Comparaison à temps constant.
 */
export function verifyStripeSignature(rawBody: string, header: string, secret: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
  if (!secret || !header) return false;
  const parts = header.split(",").map((p) => p.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v || "");
  if (!t || !/^\d+$/.test(t) || sigs.length === 0) return false;
  if (Math.abs(nowSec - Number(t)) > 300) return false;
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex"), "utf8");
  return sigs.some((s) => {
    const b = Buffer.from(s, "utf8");
    return b.length === expected.length && crypto.timingSafeEqual(b, expected);
  });
}
