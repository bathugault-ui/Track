/** Candidatures à la bêta (/testeur) : choix du formulaire et message d'invitation. */

export type ApplyRole = "inge" | "beatmaker" | "les-deux" | "artiste";
export type ApplyVolume = "" | "1-3" | "4-10" | "10+";

export const APPLY_ROLES: { id: ApplyRole; label: string }[] = [
  { id: "inge", label: "Ingé son" },
  { id: "beatmaker", label: "Beatmaker" },
  { id: "les-deux", label: "Les deux" },
  { id: "artiste", label: "Artiste" },
];

export const APPLY_VOLUMES: { id: Exclude<ApplyVolume, "">; label: string }[] = [
  { id: "1-3", label: "1 à 3" },
  { id: "4-10", label: "4 à 10" },
  { id: "10+", label: "Plus de 10" },
];

export const APPLY_CURRENT = ["Vocaux WhatsApp", "Messages (Insta, SMS…)", "E-mail", "En studio, de vive voix", "Autre"] as const;

export const roleLabel = (r: string) => APPLY_ROLES.find((x) => x.id === r)?.label ?? r;
export const volumeLabel = (v: string) => APPLY_VOLUMES.find((x) => x.id === v)?.label ?? "";

/** Message d'invitation prêt à envoyer (e-mail ou message privé). */
export function inviteMessage(name: string, link: string): { subject: string; body: string } {
  const first = name.trim().split(/\s+/)[0] || "";
  return {
    subject: "Ton invitation à la bêta .wave",
    body: [
      `Salut ${first} !`,
      "",
      "Merci pour ta candidature, tu fais partie des testeurs de .wave 🎧",
      "",
      `Ouvre ce lien dans Safari (ou Chrome sur Android), installe l'app puis crée ton compte : ${link}`,
      "",
      "Le mieux : essaie-la sur un vrai projet avec un client dans les 2 semaines. Le moindre bug ou la moindre idée, réponds simplement à ce message.",
      "",
      "À très vite !",
    ].join("\n"),
  };
}

const escHtml = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Invitation envoyée par .wave : même texte que le message à copier, avec un bouton vers le lien. */
export function inviteEmail(name: string, link: string): { subject: string; text: string; html: string } {
  const { subject, body } = inviteMessage(name, link);
  const paras = body
    .split("\n\n")
    .map((p) => p.replace(` : ${link}`, " :").trim())
    .filter(Boolean);
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#f5f3ee">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f3ee;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:28px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1b19;font-size:16px;line-height:1.55">
<tr><td style="font-size:22px;font-weight:700;padding-bottom:12px">.wave</td></tr>
${paras
  .map((p, i) =>
    i === 2
      ? `<tr><td style="padding:6px 0 14px">${escHtml(p)}</td></tr>
<tr><td style="padding:4px 0 18px"><a href="${escHtml(link)}" style="display:inline-block;background:#1c1b19;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px">Installer .wave</a>
<div style="font-size:13px;color:#6b6760;padding-top:10px;word-break:break-all">Ou copiez ce lien : ${escHtml(link)}</div></td></tr>`
      : `<tr><td style="padding:6px 0">${escHtml(p)}</td></tr>`,
  )
  .join("\n")}
</table></td></tr></table></body></html>`;
  return { subject, text: body, html };
}
