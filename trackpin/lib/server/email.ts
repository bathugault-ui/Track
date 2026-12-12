import "server-only";

import nodemailer, { type Transporter } from "nodemailer";

/**
 * Envoi d'e-mails, au choix :
 *  - SMTP (Brevo, ou tout autre service) : SMTP_HOST (ex : smtp-relay.brevo.com), SMTP_PORT (587), SMTP_USER (identifiant SMTP),
 *    SMTP_PASS (clé SMTP) et EMAIL_FROM (adresse d'expédition validée, ex : « .wave <adresse@gmail.com> »).
 *  - Gmail (gratuit, idéal en bêta) : GMAIL_USER (adresse gmail) et GMAIL_APP_PASSWORD (mot de passe d'application
 *    à 16 lettres, créé dans Compte Google → Sécurité). EMAIL_FROM est alors facultatif.
 *  - Resend (domaine vérifié) : RESEND_API_KEY et EMAIL_FROM (ex : « .wave <notifications@votre-domaine.fr> »).
 * Ordre de priorité : SMTP, puis Gmail, puis Resend. Sans aucun des deux, aucun e-mail ne part : l'envoi est noté « non configuré ».
 */
const API_URL = "https://api.resend.com/emails";
const ADDRESS_RE = /<?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/;

export const emailConfig = () => {
  const smtpHost = (process.env.SMTP_HOST || "").trim();
  const smtpUser = (process.env.SMTP_USER || "").trim();
  const smtpPass = (process.env.SMTP_PASS || "").trim();
  const smtpPort = Number(process.env.SMTP_PORT) || 587;
  const smtp = Boolean(smtpHost && smtpUser && smtpPass);
  const gmailUser = (process.env.GMAIL_USER || "").trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  const gmail = !smtp && Boolean(gmailUser && gmailPass);
  return {
    provider: (smtp ? "smtp" : gmail ? "gmail" : "resend") as "smtp" | "gmail" | "resend",
    apiKey: process.env.RESEND_API_KEY || "",
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    gmailUser,
    gmailPass,
    // Gmail impose d'envoyer depuis l'adresse du compte
    from: gmail ? `.wave <${gmailUser}>` : (process.env.EMAIL_FROM || "").trim(),
  };
};

export const isEmailConfigured = () => {
  const c = emailConfig();
  if (c.provider === "gmail") return ADDRESS_RE.test(c.gmailUser);
  if (c.provider === "smtp") return ADDRESS_RE.test(c.from);
  return Boolean(c.apiKey) && ADDRESS_RE.test(c.from);
};

let transport: Transporter | null = null;
function smtpTransport(c: ReturnType<typeof emailConfig>) {
  if (!transport) {
    transport =
      c.provider === "smtp"
        ? nodemailer.createTransport({
            host: c.smtpHost,
            port: c.smtpPort,
            secure: c.smtpPort === 465,
            auth: { user: c.smtpUser, pass: c.smtpPass },
          })
        : nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: c.gmailUser, pass: c.gmailPass } });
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
  if (config.provider === "gmail" || config.provider === "smtp") {
    const label = config.provider === "gmail" ? "Gmail" : "SMTP";
    try {
      const info = await smtpTransport(config).sendMail({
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
      const raw = e instanceof Error ? e.message : `Erreur ${label}`;
      const hint = /535|Invalid login|Username and Password not accepted|authentication failed/i.test(raw)
        ? config.provider === "gmail"
          ? "Gmail refuse la connexion : vérifiez GMAIL_USER et le mot de passe d'application (16 lettres)."
          : "Le serveur SMTP refuse la connexion : vérifiez SMTP_USER et SMTP_PASS (clé SMTP Brevo)."
        : /sender|not (allowed|valid)|unauthori[sz]ed/i.test(raw) && config.provider === "smtp"
        ? "Adresse d'expédition refusée : EMAIL_FROM doit être un expéditeur validé dans Brevo."
        : `${label} : ${raw}`;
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
