import { strongVariant } from "@/lib/brand";
import { excerpt, type BuiltEmail } from "@/lib/emailTemplates";

/** Alertes envoyées au studio (« Te prévenir toi aussi »). */
export type StudioAlertKind = "note" | "message" | "approved" | "paid";

export const STUDIO_ALERT_KINDS: StudioAlertKind[] = ["note", "message", "approved", "paid"];

export const STUDIO_ALERT_LABELS: Record<StudioAlertKind, { label: string; hint: string }> = {
  note: { label: "Nouvelle note", hint: "Le client épingle une note ou répond à la vôtre" },
  message: { label: "Nouveau message", hint: "Le client vous écrit dans la messagerie" },
  approved: { label: "Mix validé", hint: "Le client clique « Je valide ce mix »" },
  paid: { label: "Paiement reçu", hint: "Le client règle le master" },
};

export interface StudioAlertContext {
  kind: StudioAlertKind;
  projectTitle: string;
  /** Prénom saisi par le client (ou « Votre client »). */
  clientName: string;
  /** Texte de la note ou du message (extrait). */
  body?: string | null;
  /** Note : moment du morceau, déjà formaté (ex : « 1:42 »). */
  timecode?: string | null;
  /** Fin de tour : le client a envoyé ses retours (nombre de notes ouvertes, tour). */
  feedbackCount?: number | null;
  roundLabel?: string | null;
  /** Note : réponse du client à une note du studio. */
  isReply?: boolean;
  versionLabel?: string | null;
  /** Paiement : montant formaté (ex : « 150,00 € »). */
  amountLabel?: string | null;
  /** Lien direct vers le projet dans le tableau de bord. */
  projectUrl: string;
  /** Lien vers les réglages des alertes. */
  settingsUrl: string;
}

/** Couleur TrackPin (vermillon) : les alertes viennent de l'application, pas du studio. */
const TRACKPIN_ACCENT = "#0EA5E9";

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const oneLine = (v: string) => excerpt(v.replace(/[\r\n]+/g, " "), 140);

interface Copy {
  subject: string;
  heading: string;
  intro: string;
  quote?: { label: string; text: string } | null;
  button: string;
}

function copyFor(ctx: StudioAlertContext): Copy {
  const t = `« ${ctx.projectTitle} »`;
  const who = ctx.clientName.trim() || "Votre client";
  switch (ctx.kind) {
    case "note":
      if (ctx.feedbackCount !== undefined && ctx.feedbackCount !== null) {
        const n = ctx.feedbackCount;
        return {
          subject: `${who} a envoyé ses retours sur ${t}`,
          heading: `Retours reçus${ctx.roundLabel ? ` · ${ctx.roundLabel}` : ""}`,
          intro: `${who} a terminé ses retours${ctx.versionLabel ? ` sur ${ctx.versionLabel}` : ""} : ${n} note${n > 1 ? "s" : ""} à traiter. Corrigez-les puis déposez la prochaine version.`,
          button: "Voir les notes",
        };
      }
      return {
        subject: ctx.isReply ? `${who} a répondu à votre note sur ${t}` : `${who} a laissé une note sur ${t}`,
        heading: ctx.isReply ? `${who} vous a répondu` : `Nouvelle note de ${who}`,
        intro: [
          ctx.timecode ? `À ${ctx.timecode}` : "",
          ctx.versionLabel ? `sur ${ctx.versionLabel}` : "",
        ]
          .filter(Boolean)
          .join(" ")
          .replace(/^./, (c) => c.toUpperCase()) || `Sur ${t}.`,
        quote: ctx.body ? { label: who, text: excerpt(ctx.body) } : null,
        button: "Voir la note",
      };
    case "message":
      return {
        subject: `${who} vous a écrit à propos de ${t}`,
        heading: `Nouveau message de ${who}`,
        intro: `Dans la conversation de ${t}. Répondez depuis votre tableau de bord : ${who} est prévenu.`,
        quote: ctx.body ? { label: who, text: excerpt(ctx.body) } : null,
        button: "Répondre",
      };
    case "approved":
      return {
        subject: `${who} a validé ${t}`,
        heading: `Mix validé 🎉`,
        intro: `${who} a validé ${ctx.versionLabel ? `« ${ctx.versionLabel} »` : "le mix"} de ${t}. Déposez le master si ce n’est pas déjà fait : le client pourra le régler et le télécharger.`,
        button: "Ouvrir le projet",
      };
    case "paid":
      return {
        subject: `Paiement reçu${ctx.amountLabel ? ` : ${ctx.amountLabel}` : ""} pour ${t}`,
        heading: `Paiement reçu${ctx.amountLabel ? ` : ${ctx.amountLabel}` : ""}`,
        intro: `Le client a réglé ${t}. Le bip est retiré et le master est disponible au téléchargement pour lui.`,
        button: "Voir le projet",
      };
  }
}

/** E-mail d'alerte au studio. HTML compatible avec les messageries (tableaux, styles en ligne), toujours échappé. */
export function buildStudioAlert(ctx: StudioAlertContext): BuiltEmail {
  const c = copyFor(ctx);
  const strong = `rgb(${strongVariant(TRACKPIN_ACCENT).join(",")})`;
  const subject = oneLine(c.subject);
  const quote = c.quote
    ? `<tr><td style="padding:0 32px 8px"><div style="border-left:3px solid ${strong};background:#F4F3EF;border-radius:8px;padding:12px 14px;font-size:15px;line-height:1.5;color:#18181B;white-space:pre-wrap"><div style="font-size:12px;font-weight:700;color:#5E5D58;margin-bottom:4px">${esc(c.quote.label)}</div>${esc(c.quote.text)}</div></td></tr>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#F4F3EF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181B">
<span style="display:none;max-height:0;overflow:hidden">${esc(excerpt(c.quote?.text || c.intro, 120))}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F3EF;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E4E2DD;border-radius:16px;overflow:hidden">
<tr><td style="height:4px;background:${TRACKPIN_ACCENT};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:24px 32px 4px;font-size:13px;font-weight:700;color:#5E5D58">TrackPin · ${esc(ctx.projectTitle)}</td></tr>
<tr><td style="padding:4px 32px 4px"><h1 style="margin:0;font-size:22px;line-height:1.25;color:#18181B">${esc(c.heading)}</h1></td></tr>
<tr><td style="padding:10px 32px 16px;font-size:15px;line-height:1.6;color:#3F3E3A">${esc(c.intro)}</td></tr>
${quote}
<tr><td style="padding:12px 32px 24px"><a href="${esc(ctx.projectUrl)}" style="display:inline-block;background:${strong};color:#FFFFFF;text-decoration:none;font-weight:700;font-size:16px;padding:14px 22px;border-radius:12px">${esc(c.button)}</a></td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:16px 32px;font-size:12px;line-height:1.6;color:#5E5D58;text-align:center">
Alerte de votre espace TrackPin. Plusieurs retours rapprochés sont regroupés en un seul e-mail.<br>
<a href="${esc(ctx.settingsUrl)}" style="color:#5E5D58">Choisir mes alertes</a>
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;

  const text = [
    c.heading,
    "",
    c.intro,
    c.quote ? `\n${c.quote.label} : « ${c.quote.text} »` : "",
    "",
    `${c.button} : ${ctx.projectUrl}`,
    "",
    `Choisir mes alertes : ${ctx.settingsUrl}`,
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n");

  return { subject, html, text };
}

/** Liens vers le projet et vers les réglages des alertes. */
export function studioLinks(appUrl: string, projectId: string, focus?: "notes" | "messages" | "approval") {
  const base = appUrl.replace(/\/+$/, "");
  const q = new URLSearchParams({ projet: projectId });
  if (focus) q.set("ouvrir", focus);
  return {
    projectUrl: `${base}/dashboard?${q.toString()}`,
    settingsUrl: `${base}/dashboard?reglages=alertes`,
  };
}

export const formatTimecode = (sec: number) => {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
