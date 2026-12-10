import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json(
      { error: "Mode démo local actif" },
      { status: 404 }
    );
  }

  const { data: project, error } = await supabaseAdmin
    .from("projects")
    .select("id, title, price_cents, is_paid")
    .eq("share_token", token)
    .single();

  if (error || !project) {
    return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  }

  if (project.price_cents > 0 && !project.is_paid) {
    return NextResponse.json(
      { error: "Paiement requis pour télécharger le Master WAV 24-bit." },
      { status: 402 }
    );
  }

  const { data: latestVersion } = await supabaseAdmin
    .from("project_versions")
    .select("master_file_path, file_path")
    .eq("project_id", project.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  const targetPath = latestVersion?.master_file_path || latestVersion?.file_path;
  const bucket = latestVersion?.master_file_path ? "locked-masters" : "audio-originals";

  if (!targetPath) {
    return NextResponse.json({ error: "Fichier introuvable" }, { status: 404 });
  }

  const { data: signed, error: signErr } = await supabaseAdmin.storage
    .from(bucket)
    .createSignedUrl(targetPath, 300, {
      download: `${project.title}_MASTER_24bit.wav`,
    });

  if (signErr || !signed) {
    return NextResponse.json(
      { error: "Impossible de générer le lien sécurisé" },
      { status: 500 }
    );
  }

  return NextResponse.json({ downloadUrl: signed.signedUrl });
}
