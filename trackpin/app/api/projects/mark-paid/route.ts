import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { appUrl } from "@/lib/server/notifications";
import { markProjectPaid } from "@/lib/server/unlock";

export const runtime = "nodejs";

/**
 * « Marquer comme payé » : le studio a reçu l'argent hors de .wave (virement, PayPal, espèces…)
 * et débloque lui-même le master. Le client est prévenu (« Master prêt »).
 * Seul le créateur du projet peut le faire ; is_paid reste protégé côté navigateur (service_role uniquement).
 * Body : { projectId }   ·   Header : Authorization: Bearer <access_token Supabase>
 */
export async function POST(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  }
  const admin = supabaseAdmin;

  const accessToken = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!accessToken) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
  const { data: userData } = await admin.auth.getUser(accessToken);
  const user = userData.user;
  if (!user) return NextResponse.json({ error: "Session invalide" }, { status: 401 });

  let projectId: unknown;
  try {
    ({ projectId } = await req.json());
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  if (typeof projectId !== "string" || !/^[0-9a-f-]{36}$/i.test(projectId)) {
    return NextResponse.json({ error: "Projet invalide" }, { status: 400 });
  }

  const { data: project } = await admin
    .from("projects")
    .select("id, user_id, price_cents, is_paid, master_file_path")
    .eq("id", projectId)
    .maybeSingle();
  if (!project || project.user_id !== user.id) {
    return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  }
  if (project.is_paid) return NextResponse.json({ ok: true, already: true });
  if (project.price_cents <= 0) return NextResponse.json({ error: "Ce projet est gratuit." }, { status: 409 });
  if (!project.master_file_path) {
    return NextResponse.json({ error: "Déposez d’abord le master : c’est lui que le client va télécharger." }, { status: 409 });
  }

  const ref = `manual_${new Date().toISOString().slice(0, 10)}_${crypto.randomUUID().slice(0, 8)}`;
  await markProjectPaid(admin, project.id, ref, appUrl(req), { alertStudio: false });
  return NextResponse.json({ ok: true });
}
