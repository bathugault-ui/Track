import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isOwnedPath } from "@/lib/server/storagePaths";

/**
 * Lien de téléchargement (5 min) du master de livraison, après règlement.
 * Le master est le fichier déposé par le créateur dans le bucket privé locked-masters.
 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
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

  // Stem livré avec le master : ?file=<id>
  const fileId = new URL(req.url).searchParams.get("file");
  if (fileId) {
    if (!/^[0-9a-f-]{36}$/i.test(fileId)) return NextResponse.json({ error: "Fichier invalide" }, { status: 400 });
    const { data: stem } = await supabaseAdmin
      .from("project_files")
      .select("file_name, file_path")
      .eq("id", fileId)
      .eq("project_id", project.id)
      .eq("kind", "stem")
      .eq("ready", true)
      .maybeSingle();
    if (!stem || !isOwnedPath(stem.file_path, project.user_id)) {
      return NextResponse.json({ error: "Fichier introuvable" }, { status: 404 });
    }
    const { data: signedStem, error: stemErr } = await supabaseAdmin.storage
      .from("locked-masters")
      .createSignedUrl(stem.file_path, 300, { download: (stem.file_name || "stem").replace(/[\\/"\r\n]/g, "_") });
    if (stemErr || !signedStem) return NextResponse.json({ error: "Impossible de générer le lien sécurisé" }, { status: 500 });
    return NextResponse.json({ downloadUrl: signedStem.signedUrl });
  }

  if (!isOwnedPath(project.master_file_path, project.user_id)) {
    return NextResponse.json({ error: "Le master n'a pas encore été déposé." }, { status: 409 });
  }

  const extension = (project.master_file_name?.match(/\.[a-z0-9]+$/i)?.[0] || ".wav").toLowerCase();
  const safeTitle = project.title.replace(/[^\p{L}\p{N}_ -]/gu, "").trim().replace(/\s+/g, "_") || "wave";

  const { data: signed, error: signErr } = await supabaseAdmin.storage
    .from("locked-masters")
    .createSignedUrl(project.master_file_path, 300, { download: `${safeTitle}_MASTER${extension}` });

  if (signErr || !signed) {
    return NextResponse.json({ error: "Impossible de générer le lien sécurisé" }, { status: 500 });
  }

  return NextResponse.json({ downloadUrl: signed.signedUrl });
}
