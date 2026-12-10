import "server-only";
import crypto from "crypto";

/**
 * Stripe Connect, sans dépendance : appels REST directs.
 * Chaque studio a un compte « Express » relié à TrackPin ; le client paie le studio
 * (charge « destination » : l'argent est transféré au studio, TrackPin peut garder une commission).
 */

const API = (process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\/$/, "");

export const stripeConfig = {
  secretKey: process.env.STRIPE_SECRET_KEY || "",
  webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  connectWebhookSecret: process.env.STRIPE_CONNECT_WEBHOOK_SECRET || "",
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
        "Stripe-Version": "2024-06-20",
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

export interface StripeAccount {
  id: string;
  country?: string;
  details_submitted?: boolean;
  charges_enabled?: boolean;
  payouts_enabled?: boolean;
  requirements?: { currently_due?: string[]; past_due?: string[]; disabled_reason?: string | null };
}

/** Ce que TrackPin garde d'un compte Stripe (jamais de données bancaires). */
export function accountSnapshot(a: StripeAccount) {
  const due = new Set([...(a.requirements?.currently_due || []), ...(a.requirements?.past_due || [])]);
  return {
    details_submitted: Boolean(a.details_submitted),
    charges_enabled: Boolean(a.charges_enabled),
    payouts_enabled: Boolean(a.payouts_enabled),
    requirements_due: due.size,
    disabled_reason: a.requirements?.disabled_reason ? String(a.requirements.disabled_reason).slice(0, 120) : null,
    updated_at: new Date().toISOString(),
  };
}

export function createExpressAccount(opts: { userId: string; email?: string | null; country: PayoutCountry }) {
  return stripe<StripeAccount>(
    "POST",
    "/accounts",
    {
      type: "express",
      country: opts.country,
      email: opts.email || undefined,
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      business_profile: {
        mcc: "7929",
        product_description: "Mixage, mastering et production audio livrés en ligne via TrackPin",
      },
      metadata: { trackpin_user_id: opts.userId },
    },
    // Deux clics rapprochés ne créent qu'un seul compte
    `acct-${opts.userId}-${opts.country}`
  );
}

export const retrieveAccount = (accountId: string) => stripe<StripeAccount>("GET", `/accounts/${encodeURIComponent(accountId)}`);

export function createOnboardingLink(accountId: string, refreshUrl: string, returnUrl: string) {
  return stripe<{ url?: string }>("POST", "/account_links", {
    account: accountId,
    refresh_url: refreshUrl,
    return_url: returnUrl,
    type: "account_onboarding",
  });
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
    success_url: opts.successUrl,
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

/** Diagnostic : Connect est-il activé sur le compte TrackPin ? */
export const listConnectedAccounts = () => stripe<{ data?: unknown[] }>("GET", "/accounts", { limit: 1 });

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
