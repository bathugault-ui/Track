import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isOwnedPath } from "@/lib/server/storagePaths";

/**
 * Lien de téléchargement (5 min) du master de livraison, après règlement.
 * Le master est le fichier déposé par le créateur dans le bucket privé locked-masters.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Mode démo local actif" }, { status: 404 });
  }

  const { data: project, error } = await supabaseAdmin
    .from("projects")
    .select("id, user_id, title, price_cents, is_paid, master_file_path, master_file_name")
    .eq("share_token", token)
    .single();

  if (error || !project) {
    return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  }

  if (project.price_cents > 0 && !project.is_paid) {
    return NextResponse.json({ error: "Paiement requis pour télécharger le master." }, { status: 402 });
  }

  if (!isOwnedPath(project.master_file_path, project.user_id)) {
    return NextResponse.json({ error: "Le master n'a pas encore été déposé." }, { status: 409 });
  }

  const extension = (project.master_file_name?.match(/\.[a-z0-9]+$/i)?.[0] || ".wav").toLowerCase();
  const safeTitle = project.title.replace(/[^\p{L}\p{N}_ -]/gu, "").trim().replace(/\s+/g, "_") || "TrackPin";

  const { data: signed, error: signErr } = await supabaseAdmin.storage
    .from("locked-masters")
    .createSignedUrl(project.master_file_path, 300, { download: `${safeTitle}_MASTER${extension}` });

  if (signErr || !signed) {
    return NextResponse.json({ error: "Impossible de générer le lien sécurisé" }, { status: 500 });
  }

  return NextResponse.json({ downloadUrl: signed.signedUrl });
}
