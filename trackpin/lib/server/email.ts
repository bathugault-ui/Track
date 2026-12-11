import "server-only";

import nodemailer, { type Transporter } from "nodemailer";

/**
 * Envoi d'e-mails, au choix :
 *  - Gmail (gratuit, idéal en bêta) : GMAIL_USER (adresse gmail) et GMAIL_APP_PASSWORD (mot de passe d'application
 *    à 16 lettres, créé dans Compte Google → Sécurité). EMAIL_FROM est alors facultatif.
 *  - Resend (domaine vérifié) : RESEND_API_KEY et EMAIL_FROM (ex : « .wave <notifications@votre-domaine.fr> »).
 * Gmail est utilisé s'il est configuré. Sans aucun des deux, aucun e-mail ne part : l'envoi est noté « non configuré ».
 */
const API_URL = "https://api.resend.com/emails";
const ADDRESS_RE = /<?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/;

export const emailConfig = () => {
  const gmailUser = (process.env.GMAIL_USER || "").trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  const gmail = Boolean(gmailUser && gmailPass);
  return {
    provider: (gmail ? "gmail" : "resend") as "gmail" | "resend",
    apiKey: process.env.RESEND_API_KEY || "",
    gmailUser,
    gmailPass,
    // Gmail impose d'envoyer depuis l'adresse du compte
    from: gmail ? `.wave <${gmailUser}>` : process.env.EMAIL_FROM || "",
  };
};

export const isEmailConfigured = () => {
  const c = emailConfig();
  if (c.provider === "gmail") return ADDRESS_RE.test(c.gmailUser);
  return Boolean(c.apiKey) && ADDRESS_RE.test(c.from);
};

let transport: Transporter | null = null;
function gmailTransport(user: string, pass: string) {
  if (!transport) {
    transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  }
  return transport;
}

/** Adresse d'expédition au nom du studio : « Studio Lumen via .wave <notifications@…> ». */
export function fromWithStudio(from: string, studioName: string) {
  const address = from.match(/<([^>]+)>/)?.[1] || from.trim();
  // Sans nom de studio (alertes envoyées au studio lui-même) : simplement « .wave »
  const name = (studioName.trim() ? `${studioName} via .wave` : ".wave").replace(/["<>\r\n]/g, "").slice(0, 80);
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
  const config = emailConfig();
  const { apiKey, from } = config;
  if (config.provider === "gmail") {
    try {
      const info = await gmailTransport(config.gmailUser, config.gmailPass).sendMail({
        from: fromWithStudio(from, msg.studioName),
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        ...(msg.replyTo ? { replyTo: msg.replyTo } : {}),
      });
      return { ok: true, id: info.messageId ?? null };
    } catch (e) {
      transport = null;
      const raw = e instanceof Error ? e.message : "Erreur Gmail";
      const hint = /535|Invalid login|Username and Password not accepted/i.test(raw)
        ? "Gmail refuse la connexion : vérifiez GMAIL_USER et le mot de passe d'application (16 lettres)."
        : `Gmail : ${raw}`;
      return { ok: false, error: hint.slice(0, 300) };
    }
  }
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
