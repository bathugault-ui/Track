import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { userFromRequest } from "@/lib/server/admin";
import { isOwnedPath } from "@/lib/server/storagePaths";

export const runtime = "nodejs";

/**
 * Suppression d'une version par le créateur du projet, pour libérer de la place.
 * Efface la ligne puis ses fichiers (original, copie d'écoute, master propre à la version).
 * Les notes écrites sur cette version restent dans le projet (historique).
 * Refusé : dernière version restante, ou version validée par le client.
 * Body : { versionId }   ·   Header : Authorization: Bearer <access_token Supabase>
 */
export async function DELETE(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  }
  const admin = supabaseAdmin;
  const user = await userFromRequest(admin, req);
  if (!user) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });

  let versionId: unknown;
  try {
    ({ versionId } = await req.json());
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  if (typeof versionId !== "string" || !/^[0-9a-f-]{36}$/i.test(versionId)) {
    return NextResponse.json({ error: "Version invalide" }, { status: 400 });
  }

  const { data: version } = await admin
    .from("project_versions")
    .select("id, project_id, label, file_path, preview_path, master_file_path")
    .eq("id", versionId)
    .maybeSingle();
  if (!version) return NextResponse.json({ error: "Version introuvable" }, { status: 404 });

  const { data: project } = await admin
    .from("projects")
    .select("id, user_id, approved_version, master_file_path")
    .eq("id", version.project_id)
    .maybeSingle();
  if (!project || project.user_id !== user.id) {
    return NextResponse.json({ error: "Version introuvable" }, { status: 404 });
  }

  const { count } = await admin
    .from("project_versions")
    .select("id", { count: "exact", head: true })
    .eq("project_id", project.id);
  if ((count ?? 0) <= 1) {
    return NextResponse.json({ error: "Un projet garde au moins une version. Supprimez plutôt le projet." }, { status: 409 });
  }
  if (project.approved_version && project.approved_version === version.label) {
    return NextResponse.json({ error: "C’est la version validée par votre client : elle est conservée comme preuve." }, { status: 409 });
  }

  const { error } = await admin.from("project_versions").delete().eq("id", version.id).eq("project_id", project.id);
  if (error) return NextResponse.json({ error: "Suppression impossible. Réessayez." }, { status: 500 });

  // Carte d'écoute de cette version : plus d'objet
  await admin.from("listen_heat").delete().eq("project_id", project.id).eq("version_label", version.label);

  const originals = isOwnedPath(version.file_path, user.id) ? [version.file_path as string] : [];
  const previews =
    typeof version.preview_path === "string" && version.preview_path.length > 0 && !version.preview_path.includes("..") && version.preview_path.startsWith(`${project.id}/`)
      ? [version.preview_path]
      : [];
  // Le master de la version, sauf s'il sert encore de master au projet
  const masters =
    isOwnedPath(version.master_file_path, user.id) && version.master_file_path !== project.master_file_path ? [version.master_file_path as string] : [];

  const removals: [string, string[]][] = [
    ["audio-originals", originals],
    ["audio-previews", previews],
    ["locked-masters", masters],
  ];
  await Promise.all(
    removals.filter(([, paths]) => paths.length > 0).map(([bucket, paths]) => admin.storage.from(bucket).remove(paths).catch(() => null))
  );

  return NextResponse.json({ ok: true });
}
