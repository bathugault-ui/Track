import "server-only";

const API = "https://api.lemonsqueezy.com/v1";

export const lemonConfig = {
  apiKey: process.env.LEMONSQUEEZY_API_KEY || "",
  storeId: process.env.LEMONSQUEEZY_STORE_ID || "",
  variantId: process.env.LEMONSQUEEZY_VARIANT_ID || "",
};

export const isLemonApiConfigured = Boolean(lemonConfig.apiKey && lemonConfig.storeId && lemonConfig.variantId);

async function lemonFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
      Authorization: `Bearer ${lemonConfig.apiKey}`,
    },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

/**
 * Crée une page de paiement Lemon Squeezy au prix exact du projet.
 * Le jeton de partage voyage dans checkout_data.custom et revient dans le webhook (meta.custom_data).
 */
export async function createLemonCheckout(opts: {
  priceCents: number;
  title: string;
  shareToken: string;
  redirectUrl: string;
}): Promise<string | null> {
  const { ok, body } = await lemonFetch("/checkouts", {
    method: "POST",
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          custom_price: opts.priceCents,
          product_options: {
            name: `Master · ${opts.title}`.slice(0, 120),
            redirect_url: opts.redirectUrl,
            enabled_variants: [Number(lemonConfig.variantId)],
          },
          checkout_data: { custom: { share_token: opts.shareToken } },
          expires_at: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
        },
        relationships: {
          store: { data: { type: "stores", id: String(lemonConfig.storeId) } },
          variant: { data: { type: "variants", id: String(lemonConfig.variantId) } },
        },
      },
    }),
  });
  const url = body?.data?.attributes?.url;
  return ok && typeof url === "string" ? url : null;
}

/** Diagnostic : la boutique existe-t-elle et dans quelle devise encaisse-t-elle ? */
export async function getLemonStore(): Promise<{ ok: boolean; name?: string; currency?: string; status: number }> {
  const { ok, status, body } = await lemonFetch(`/stores/${encodeURIComponent(lemonConfig.storeId)}`);
  return { ok, status, name: body?.data?.attributes?.name, currency: body?.data?.attributes?.currency };
}
