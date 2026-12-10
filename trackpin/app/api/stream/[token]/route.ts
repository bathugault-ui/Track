import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isOwnedPath } from "@/lib/server/storagePaths";

/**
 * Lien d'écoute SANS bip (fichier original) pour un client.
 * Délivré seulement si le coffret est réglé, gratuit, ou si le créateur a désactivé le watermark.
 * GET /api/stream/<share_token>?version=<version_id>
 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const versionId = new URL(req.url).searchParams.get("version");

  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Mode démo local actif" }, { status: 404 });
  }
  if (!versionId) return NextResponse.json({ error: "Version manquante" }, { status: 400 });

  const { data: project } = await supabaseAdmin
    .from("projects")
    .select("id, user_id, price_cents, is_paid, watermark_enabled")
    .eq("share_token", token)
    .single();
  if (!project) return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });

  const protectedListening = project.price_cents > 0 && !project.is_paid && project.watermark_enabled;
  if (protectedListening) {
    return NextResponse.json(
      { error: "Écoute sans watermark disponible après règlement." },
      { status: 402 }
    );
  }

  const { data: version } = await supabaseAdmin
    .from("project_versions")
    .select("file_path")
    .eq("id", versionId)
    .eq("project_id", project.id)
    .single();
  if (!version || !isOwnedPath(version.file_path, project.user_id)) {
    return NextResponse.json({ error: "Version introuvable" }, { status: 404 });
  }

  const { data: signed, error } = await supabaseAdmin.storage
    .from("audio-originals")
    .createSignedUrl(version.file_path, 60 * 60);
  if (error || !signed) {
    return NextResponse.json({ error: "Impossible de générer le lien d'écoute" }, { status: 500 });
  }
  return NextResponse.json({ url: signed.signedUrl });
}
