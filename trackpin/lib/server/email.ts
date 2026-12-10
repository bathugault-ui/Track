import "server-only";

/**
 * Envoi d'e-mails via Resend (https://resend.com), par simple appel HTTP.
 * Variables : RESEND_API_KEY (clé secrète) et EMAIL_FROM (ex : « TrackPin <notifications@votre-domaine.fr> »,
 * domaine vérifié dans Resend). Sans elles, aucun e-mail ne part : l'envoi est noté « non configuré ».
 */
const API_URL = "https://api.resend.com/emails";

export const emailConfig = () => ({
  apiKey: process.env.RESEND_API_KEY || "",
  from: process.env.EMAIL_FROM || "",
});

export const isEmailConfigured = () => {
  const { apiKey, from } = emailConfig();
  return Boolean(apiKey) && /<?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/.test(from);
};

/** Adresse d'expédition au nom du studio : « Studio Lumen via TrackPin <notifications@…> ». */
export function fromWithStudio(from: string, studioName: string) {
  const address = from.match(/<([^>]+)>/)?.[1] || from.trim();
  // Sans nom de studio (alertes envoyées au studio lui-même) : simplement « TrackPin »
  const name = (studioName.trim() ? `${studioName} via TrackPin` : "TrackPin").replace(/["<>\r\n]/g, "").slice(0, 80);
  return `"${name}" <${address}>`;
}

export type SendResult = { ok: true; id: string | null } | { ok: false; error: string; notConfigured?: boolean };

export async function sendEmail(msg: {
  to: string;
  subject: string;
  html: string;
  text: string;
  studioName: string;
  replyTo?: string | null;
}): Promise<SendResult> {
  if (!isEmailConfigured()) return { ok: false, error: "E-mails non configurés", notConfigured: true };
  const { apiKey, from } = emailConfig();
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: fromWithStudio(from, msg.studioName),
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) return { ok: false, error: `Resend ${res.status} : ${body.message || "erreur"}`.slice(0, 300) };
    return { ok: true, id: body.id ?? null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : "Erreur réseau" };
  }
}
