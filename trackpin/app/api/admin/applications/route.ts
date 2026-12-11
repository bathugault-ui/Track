import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdminUser, userFromRequest } from "@/lib/server/admin";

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
