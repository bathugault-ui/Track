import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdminUser, userFromRequest } from "@/lib/server/admin";
import { runNudges } from "@/lib/server/betaNudges";

export const runtime = "nodejs";
export const maxDuration = 60;

async function guard(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  const me = await userFromRequest(supabaseAdmin, req);
  if (!me) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
  if (!isAdminUser(me)) return NextResponse.json({ error: "Accès réservé" }, { status: 403 });
  return null;
}

/** Active ou coupe les relances automatiques. Body : { enabled }. */
export async function PATCH(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as { enabled?: unknown };
  if (typeof body.enabled !== "boolean") return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const { error } = await supabaseAdmin!.from("beta_settings").update({ auto_nudges: body.enabled }).eq("id", true);
  if (error) return NextResponse.json({ error: "Mise à jour impossible" }, { status: 500 });
  return NextResponse.json({ ok: true, enabled: body.enabled });
}

/** « Envoyer maintenant » : envoie tout de suite les relances en attente. */
export async function POST(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  const run = await runNudges(supabaseAdmin!, new URL(req.url).origin);
  if ("error" in run) return NextResponse.json(run, { status: 500 });
  return NextResponse.json(run);
}
