import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { adminIds } from "@/lib/server/admin";
import { sendEmail } from "@/lib/server/email";
import { sendPushToUser } from "@/lib/server/push";
import { LEGAL } from "@/lib/legal";
import { roleLabel, volumeLabel } from "@/lib/betaApply";

export const runtime = "nodejs";

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Formulaire /testeur : enregistre la candidature, puis prévient le propriétaire (e-mail + notification). */
export async function POST(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const app = {
    name: str(b.name, 80),
    email: str(b.email, 200),
    role: str(b.role, 20),
    handle: str(b.handle, 200),
    volume: str(b.volume, 5),
    current: str(b.current, 60),
    message: str(b.message, 600),
    source: /^[a-z0-9-]{1,40}$/.test(str(b.source, 40)) ? str(b.source, 40) : "",
  };
  const { error } = await supabaseAdmin.rpc("submit_beta_application", {
    p_name: app.name,
    p_email: app.email,
    p_role: app.role,
    p_handle: app.handle,
    p_volume: app.volume,
    p_current: app.current,
    p_message: app.message,
  });
  if (error) {
    const code = /rate_limited/.test(error.message) ? "rate_limited" : /invalid_email/.test(error.message) ? "invalid_email" : "failed";
    return NextResponse.json({ error: code }, { status: code === "failed" ? 500 : 400 });
  }

  if (app.source) {
    await supabaseAdmin.from("beta_applications").update({ source: app.source }).ilike("email", app.email.replace(/[%_\\]/g, "\\$&")).eq("source", "");
  }

  // Prévenir le propriétaire : l'échec d'une alerte ne doit pas faire échouer la candidature
  const adminUrl = `${(process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/$/, "")}/admin`;
  const details = [roleLabel(app.role), app.volume && `${volumeLabel(app.volume)} projets/mois`, app.current && `retours : ${app.current}`].filter(Boolean).join(" · ");
  const subject = `Nouvelle candidature bêta : ${app.name}`;
  const lines = [
    `${app.name} veut tester .wave.`,
    details,
    `E-mail : ${app.email}`,
    app.handle && `Réseaux : ${app.handle}`,
    app.message && `Message : « ${app.message} »`,
    app.source === "client" && "Venu via « Envoyé avec .wave » (page d’écoute d’un client)",
  ].filter(Boolean) as string[];
  const text = [...lines, "", `Inviter depuis l’admin : ${adminUrl}`, "Ou répondez directement à cet e-mail pour lui écrire."].join("\n");
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#f5f3ee">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f3ee;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:28px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1b19;font-size:16px;line-height:1.55">
<tr><td style="font-size:22px;font-weight:700;padding-bottom:12px">.wave · nouvelle candidature</td></tr>
${lines.map((l, i) => `<tr><td style="padding:4px 0;${i === 0 ? "font-weight:700" : ""}">${esc(l)}</td></tr>`).join("\n")}
<tr><td style="padding:18px 0 6px"><a href="${esc(adminUrl)}" style="display:inline-block;background:#1c1b19;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px">Inviter depuis l’admin</a></td></tr>
<tr><td style="font-size:13px;color:#6b6760;padding-top:8px">Répondez à cet e-mail pour écrire directement à ${esc(app.name)}.</td></tr>
</table></td></tr></table></body></html>`;
  const to = (process.env.ADMIN_NOTIFY_EMAIL || LEGAL.contactEmail).trim();
  await Promise.all([
    sendEmail({ to, subject, text, html, studioName: "", replyTo: app.email }).catch(() => null),
    ...adminIds().map((id) =>
      sendPushToUser(supabaseAdmin!, id, { title: "Nouvelle candidature bêta", body: `${app.name} · ${details}`.slice(0, 140), url: "/admin", tag: "beta-application" }).catch(() => 0),
    ),
  ]);
  return NextResponse.json({ ok: true });
}
