import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdminUser, userFromRequest } from "@/lib/server/admin";
import { sendEmail } from "@/lib/server/email";
import { inviteEmail } from "@/lib/betaApply";
import { LEGAL } from "@/lib/legal";

export const runtime = "nodejs";

const STATUSES = ["new", "invited", "archived"] as const;

/** Candidature /testeur : invitée, archivée ou remise en attente. Body : { id, status }. Propriétaire uniquement. */
export async function PATCH(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  }
  const me = await userFromRequest(supabaseAdmin, req);
  if (!me) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
  if (!isAdminUser(me)) return NextResponse.json({ error: "Accès réservé" }, { status: 403 });

  let body: { id?: unknown; status?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const status = STATUSES.find((s) => s === body.status);
  if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || !status) {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const { error } = await supabaseAdmin
    .from("beta_applications")
    .update({ status, invited_at: status === "invited" ? new Date().toISOString() : null })
    .eq("id", body.id);
  if (error) return NextResponse.json({ error: "Mise à jour impossible" }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Envoie l'invitation à la bêta par e-mail depuis .wave, puis marque la candidature « invitée ». Body : { id }. */
export async function POST(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  }
  const me = await userFromRequest(supabaseAdmin, req);
  if (!me) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
  if (!isAdminUser(me)) return NextResponse.json({ error: "Accès réservé" }, { status: 403 });

  let body: { id?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const [appRes, settingsRes] = await Promise.all([
    supabaseAdmin.from("beta_applications").select("id, name, email").eq("id", body.id).maybeSingle(),
    supabaseAdmin.from("beta_settings").select("invite_code").maybeSingle(),
  ]);
  const app = appRes.data as { id: string; name: string; email: string } | null;
  if (!app) return NextResponse.json({ error: "Candidature introuvable" }, { status: 404 });
  const code = (settingsRes.data?.invite_code as string | undefined) || "";
  if (!code) return NextResponse.json({ error: "Aucun code d’invitation configuré" }, { status: 409 });

  const link = `${new URL(req.url).origin}/installer/${code}`;
  const mail = inviteEmail(app.name, link);
  const sent = await sendEmail({ to: app.email, ...mail, studioName: "", replyTo: LEGAL.contactEmail });
  if (!sent.ok) {
    return NextResponse.json(
      { error: sent.notConfigured ? "L’envoi d’e-mails n’est pas encore activé (variables GMAIL_USER et GMAIL_APP_PASSWORD à ajouter dans Vercel)." : sent.error, notConfigured: !!sent.notConfigured },
      { status: 502 },
    );
  }
  const invited_at = new Date().toISOString();
  await supabaseAdmin.from("beta_applications").update({ status: "invited", invited_at }).eq("id", app.id);
  return NextResponse.json({ ok: true, invited_at });
}
