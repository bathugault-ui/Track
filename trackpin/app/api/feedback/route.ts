import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { userFromRequest } from "@/lib/server/admin";
import { sendEmail } from "@/lib/server/email";
import { appUrl } from "@/lib/server/notifications";
import { LEGAL } from "@/lib/legal";
import { FEEDBACK_KINDS, type FeedbackKind } from "@/lib/feedback";

export const runtime = "nodejs";

const MAX_SHOT_BYTES = 3 * 1024 * 1024;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * « Donner mon avis » : un testeur connecté envoie un retour (type, message, page, contexte, capture facultative).
 * Header : Authorization: Bearer <access_token Supabase>.
 */
export async function POST(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  }
  const admin = supabaseAdmin;
  const user = await userFromRequest(admin, req);
  if (!user) return NextResponse.json({ error: "Reconnectez-vous pour envoyer votre avis." }, { status: 401 });

  let body: { kind?: unknown; message?: unknown; page?: unknown; context?: unknown; screenshot?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const kind = (FEEDBACK_KINDS.some((k) => k.id === body.kind) ? body.kind : "other") as FeedbackKind;
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 4000) : "";
  if (!message) return NextResponse.json({ error: "Écrivez votre message." }, { status: 400 });
  const page = typeof body.page === "string" ? body.page.slice(0, 300) : null;

  // Contexte : seulement des petites valeurs texte ou nombre
  const context: Record<string, string | number> = {};
  if (body.context && typeof body.context === "object") {
    for (const [k, v] of Object.entries(body.context as Record<string, unknown>).slice(0, 12)) {
      if (typeof v === "string") context[k.slice(0, 40)] = v.slice(0, 300);
      else if (typeof v === "number" && Number.isFinite(v)) context[k.slice(0, 40)] = v;
    }
  }

  // Anti-abus : 20 avis par heure et par compte
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from("beta_feedback").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= 20) return NextResponse.json({ error: "Beaucoup d’avis d’un coup : réessayez dans une heure." }, { status: 429 });

  const { data: row, error } = await admin
    .from("beta_feedback")
    .insert({ user_id: user.id, email: user.email ?? null, kind, message, page, context })
    .select("id")
    .single();
  if (error || !row) return NextResponse.json({ error: "Envoi impossible. Réessayez." }, { status: 500 });

  // Capture d'écran (data URL JPEG ou PNG)
  let screenshotPath: string | null = null;
  if (typeof body.screenshot === "string") {
    const m = body.screenshot.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
    if (m) {
      const bytes = Buffer.from(m[2], "base64");
      if (bytes.length > 0 && bytes.length <= MAX_SHOT_BYTES) {
        const path = `${user.id}/${row.id}.${m[1] === "png" ? "png" : "jpg"}`;
        const { error: upErr } = await admin.storage.from("feedback").upload(path, bytes, { contentType: `image/${m[1]}` });
        if (!upErr) {
          screenshotPath = path;
          await admin.from("beta_feedback").update({ screenshot_path: path }).eq("id", row.id);
        }
      }
    }
  }

  // Prévenir le propriétaire (si les e-mails sont configurés ; sinon l'avis reste visible dans /admin)
  const label = FEEDBACK_KINDS.find((k) => k.id === kind)!;
  const to = process.env.FEEDBACK_EMAIL || LEGAL.contactEmail;
  const adminLink = `${appUrl(req)}/admin`;
  const ctx = Object.entries(context)
    .map(([k, v]) => `${k} : ${v}`)
    .join("\n");
  // Attendu : sur Vercel, la fonction s'arrête dès la réponse envoyée
  await sendEmail({
    to,
    subject: `${label.emoji} Avis bêta · ${label.label} · ${user.email ?? "testeur"}`,
    studioName: "",
    replyTo: user.email ?? null,
    text: `${user.email ?? "Un testeur"} a envoyé un avis (${label.label}).\n\n${message}\n\nPage : ${page ?? "?"}\n${ctx}\n${screenshotPath ? "Capture jointe : visible dans /admin.\n" : ""}\nTous les avis : ${adminLink}`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#111">
<p><strong>${esc(user.email ?? "Un testeur")}</strong> a envoyé un avis : <strong>${label.emoji} ${esc(label.label)}</strong></p>
<blockquote style="margin:12px 0;padding:12px 16px;background:#F2F1EC;border-radius:12px;white-space:pre-wrap">${esc(message)}</blockquote>
<p style="color:#555;font-size:13px">Page : ${esc(page ?? "?")}<br>${esc(ctx).replace(/\n/g, "<br>")}${screenshotPath ? "<br>📷 Capture d’écran jointe" : ""}</p>
<p><a href="${adminLink}" style="color:#111;font-weight:600">Voir tous les avis</a> · Répondez à cet e-mail pour écrire au testeur.</p>
</div>`,
  }).catch(() => null);

  return NextResponse.json({ ok: true, id: row.id, screenshot: Boolean(screenshotPath) });
}
