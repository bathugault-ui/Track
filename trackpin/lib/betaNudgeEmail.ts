import { NUDGES, type NudgeKind } from "@/lib/adminTypes";

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Relance d'un testeur : le message de NUDGES, un bouton vers .wave et un lien pour ne plus en recevoir. */
export function nudgeEmail(kind: NudgeKind, appUrl: string, stopUrl: string): { subject: string; text: string; html: string } {
  const n = NUDGES[kind];
  const open = `${appUrl.replace(/\/$/, "")}/dashboard`;
  const cta = kind === "inactif" ? "Répondre à cet e-mail" : "Ouvrir .wave";
  const text = [n.body, "", kind === "inactif" ? "Réponds simplement à cet e-mail." : `Ouvrir .wave : ${open}`, "", "—", `Tu ne veux plus de ces rappels ? ${stopUrl}`].join("\n");
  const paras = n.body
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => `<tr><td style="padding:5px 0">${esc(l)}</td></tr>`)
    .join("\n");
  const button =
    kind === "inactif"
      ? `<tr><td style="padding:14px 0 6px;font-weight:700">${esc(cta)} : deux minutes suffisent 🙏</td></tr>`
      : `<tr><td style="padding:16px 0 6px"><a href="${esc(open)}" style="display:inline-block;background:#1c1b19;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px">${esc(cta)}</a></td></tr>`;
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#f5f3ee">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f3ee;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:28px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1b19;font-size:16px;line-height:1.55">
<tr><td style="font-size:22px;font-weight:700;padding-bottom:12px">.wave</td></tr>
${paras}
${button}
<tr><td style="padding-top:22px;font-size:12px;color:#6b6760">Tu reçois ce message parce que tu testes la bêta de .wave. <a href="${esc(stopUrl)}" style="color:#6b6760">Ne plus recevoir ces rappels</a></td></tr>
</table></td></tr></table></body></html>`;
  return { subject: n.subject, text, html };
}
