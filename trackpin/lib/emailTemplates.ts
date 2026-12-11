import { DEFAULT_ACCENT, isHexColor, strongVariant } from "@/lib/brand";

/** Types d'e-mails envoyés au client. */
export type NotificationKind = "invite" | "new_version" | "reply" | "master_ready" | "paid" | "message";

export const NOTIFICATION_LABELS: Record<NotificationKind, string> = {
  invite: "Invitation à écouter",
  new_version: "Nouvelle version",
  reply: "Réponse du studio",
  master_ready: "Master prêt",
  paid: "Paiement reçu",
  message: "Nouveau message",
};

export interface ClientEmailContext {
  kind: NotificationKind;
  studio: { name: string; accent?: string | null; contact?: string | null };
  projectTitle: string;
  /** Lien d'écoute du client : https://…/share/<token> */
  shareUrl: string;
  /** Lien « Ne plus recevoir d'e-mails » : https://…/share/<token>?emails=stop */
  unsubscribeUrl: string;
  versionLabel?: string | null;
  /** Réponse du studio (extrait). */
  replyExcerpt?: string | null;
  /** Note du client à laquelle le studio répond (extrait). */
  noteExcerpt?: string | null;
  /** Nouvelle version : ce qui a changé (notes corrigées, déjà mises en forme). */
  changes?: string[] | null;
  /** Montant à régler, déjà formaté (ex : « 150,00 € »). Absent si gratuit. */
  priceLabel?: string | null;
}

export interface BuiltEmail {
  subject: string;
  html: string;
  text: string;
}

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Coupe proprement un texte long (notes, réponses). */
export const excerpt = (v: string | null | undefined, max = 280) => {
  const t = (v || "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

/** Sujet sur une ligne : pas de retour chariot (en-têtes d'e-mail), longueur raisonnable. */
const subjectLine = (v: string) => excerpt(v.replace(/[\r\n]+/g, " "), 140);

interface Copy {
  subject: string;
  heading: string;
  intro: string;
  quote?: { label: string; text: string } | null;
  button: string;
  after?: string;
}

function copyFor(ctx: ClientEmailContext): Copy {
  const t = `« ${ctx.projectTitle} »`;
  const s = ctx.studio.name;
  switch (ctx.kind) {
    case "invite":
      return {
        subject: `${s} vous invite à écouter ${t}`,
        heading: `Votre mix est prêt à écouter`,
        intro: `${s} vous a envoyé ${t}. Écoutez-le, notez vos retours à la seconde près et validez quand tout vous convient. Aucun compte n’est nécessaire.`,
        button: "Écouter le mix",
      };
    case "new_version":
      return {
        subject: `Nouvelle version de ${t}${ctx.versionLabel ? ` : ${ctx.versionLabel}` : ""}`,
        heading: `Une nouvelle version vous attend`,
        intro: ctx.changes?.length
          ? `${s} a ajouté ${ctx.versionLabel ? `« ${ctx.versionLabel} »` : "une nouvelle version"} à ${t}. Voici ce qui a changé, à écouter avant / après au même endroit du morceau :`
          : `${s} a ajouté ${ctx.versionLabel ? `« ${ctx.versionLabel} »` : "une nouvelle version"} à ${t}. Vous pouvez la comparer aux précédentes au même endroit du morceau.`,
        quote: ctx.replyExcerpt ? { label: `Le mot de ${s}`, text: ctx.replyExcerpt } : null,
        button: "Écouter la nouvelle version",
      };
    case "reply":
      return {
        subject: `${s} a répondu à votre note sur ${t}`,
        heading: `${s} vous a répondu`,
        intro: ctx.noteExcerpt ? `À propos de votre note : « ${excerpt(ctx.noteExcerpt, 140)} »` : `Le studio a répondu à l’une de vos notes sur ${t}.`,
        quote: ctx.replyExcerpt ? { label: s, text: excerpt(ctx.replyExcerpt) } : null,
        button: "Voir la réponse",
      };
    case "message":
      return {
        subject: `${s} vous a écrit à propos de ${t}`,
        heading: `Nouveau message de ${s}`,
        intro: `${s} vous a envoyé un message dans votre espace d’écoute de ${t}. Répondez directement depuis la page, sans compte.`,
        quote: ctx.replyExcerpt ? { label: s, text: excerpt(ctx.replyExcerpt) } : null,
        button: "Lire et répondre",
      };
    case "master_ready":
      return ctx.priceLabel
        ? {
            subject: `Le master de ${t} est prêt`,
            heading: `Le master final est prêt`,
            intro: `${s} a déposé le fichier final de ${t}. Réglez ${ctx.priceLabel} en ligne pour le télécharger sans bip, en qualité studio.`,
            button: `Régler et télécharger`,
            after: "Paiement sécurisé, sans création de compte.",
          }
        : {
            subject: `Le master de ${t} est prêt`,
            heading: `Le master final est prêt`,
            intro: `${s} a déposé le fichier final de ${t}. Vous pouvez le télécharger dès maintenant.`,
            button: "Télécharger le master",
          };
    case "paid":
      return {
        subject: `Paiement reçu : le master de ${t} est à vous`,
        heading: `Merci, votre paiement est confirmé`,
        intro: `Le bip est retiré : le master de ${t} est prêt à télécharger, en qualité studio. Gardez cet e-mail, le lien reste valable.`,
        button: "Télécharger le master",
      };
  }
}

/** E-mail au client, aux couleurs du studio. HTML compatible avec les messageries (tableaux, styles en ligne). */
export function buildClientEmail(ctx: ClientEmailContext): BuiltEmail {
  const c = copyFor(ctx);
  const accent = isHexColor(ctx.studio.accent) ? ctx.studio.accent : DEFAULT_ACCENT;
  const strong = `rgb(${strongVariant(accent).join(",")})`;
  const studio = esc(ctx.studio.name);
  const contact = ctx.studio.contact ? esc(ctx.studio.contact) : "";

  const quote = c.quote
    ? `<tr><td style="padding:0 32px 8px"><div style="border-left:3px solid ${strong};background:#F4F3EF;border-radius:8px;padding:12px 14px;font-size:15px;line-height:1.5;color:#18181B"><div style="font-size:12px;font-weight:700;color:#5E5D58;margin-bottom:4px">${esc(c.quote.label)}</div>${esc(c.quote.text)}</div></td></tr>`
    : "";

  const changes = (ctx.kind === "new_version" && ctx.changes ? ctx.changes : []).slice(0, 10);
  const changesHtml = changes.length
    ? `<tr><td style="padding:0 32px 12px"><ul style="margin:0;padding-left:20px;font-size:15px;line-height:1.6;color:#18181B">${changes
        .map((l) => `<li style="margin:0 0 6px">✓ ${esc(l)}</li>`)
        .join("")}</ul></td></tr>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#F4F3EF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181B">
<span style="display:none;max-height:0;overflow:hidden">${esc(excerpt(c.intro, 120))}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F3EF;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E4E2DD;border-radius:16px;overflow:hidden">
<tr><td style="height:4px;background:${esc(accent)};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:24px 32px 4px;font-size:14px;font-weight:700;color:${strong}">${studio}</td></tr>
<tr><td style="padding:4px 32px 4px"><h1 style="margin:0;font-size:22px;line-height:1.25;color:#18181B">${esc(c.heading)}</h1></td></tr>
<tr><td style="padding:10px 32px 16px;font-size:15px;line-height:1.6;color:#3F3E3A">${esc(c.intro)}</td></tr>
${changesHtml}
${quote}
<tr><td style="padding:12px 32px 8px"><a href="${esc(ctx.shareUrl)}" style="display:inline-block;background:${strong};color:#FFFFFF;text-decoration:none;font-weight:700;font-size:16px;padding:14px 22px;border-radius:12px">${esc(c.button)}</a></td></tr>
${c.after ? `<tr><td style="padding:4px 32px 0;font-size:13px;color:#5E5D58">${esc(c.after)}</td></tr>` : ""}
<tr><td style="padding:20px 32px 24px;font-size:13px;line-height:1.5;color:#5E5D58">Le bouton ne s’ouvre pas ? Copiez ce lien :<br><a href="${esc(ctx.shareUrl)}" style="color:#5E5D58;word-break:break-all">${esc(ctx.shareUrl)}</a></td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:16px 32px;font-size:12px;line-height:1.6;color:#5E5D58;text-align:center">
${contact ? `Une question ? Écrivez à ${studio} : ${contact}<br>` : ""}Vous recevez cet e-mail car ${studio} vous a partagé ce projet via .wave.<br>
<a href="${esc(ctx.unsubscribeUrl)}" style="color:#5E5D58">Ne plus recevoir d’e-mails pour ce projet</a>
</td></tr></table>
</td></tr></table>
</body></html>`;

  const text = [
    ctx.studio.name,
    "",
    c.heading,
    "",
    c.intro,
    ...changes.map((l) => `  ✓ ${l}`),
    c.quote ? `\n${c.quote.label} : « ${c.quote.text} »` : "",
    "",
    `${c.button} : ${ctx.shareUrl}`,
    c.after || "",
    "",
    "—",
    ctx.studio.contact ? `Une question ? ${ctx.studio.contact}` : "",
    `Ne plus recevoir d’e-mails pour ce projet : ${ctx.unsubscribeUrl}`,
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n");

  return { subject: subjectLine(c.subject), html, text };
}

/** Liens du client pour un projet, à partir de l'adresse publique de l'application. */
export function clientLinks(appUrl: string, shareToken: string) {
  const base = appUrl.replace(/\/+$/, "");
  return {
    shareUrl: `${base}/share/${shareToken}`,
    unsubscribeUrl: `${base}/share/${shareToken}?emails=stop`,
  };
}

export const isEmailAddress = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254;
