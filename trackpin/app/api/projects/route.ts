import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isOwnedPath } from "@/lib/server/storagePaths";

export const runtime = "nodejs";

/**
 * Suppression définitive d'un projet par son créateur.
 * Efface les fichiers (originaux, master, copies d'écoute, notes vocales) puis la ligne du projet :
 * versions, notes, messages, notifications et paiements partent en cascade.
 * Body : { projectId }   ·   Header : Authorization: Bearer <access_token Supabase>
 */
export async function DELETE(req: Request) {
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
    .select("id, user_id, master_file_path")
    .eq("id", projectId)
    .maybeSingle();
  if (!project || project.user_id !== user.id) {
    return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  }

  const { data: versions } = await admin
    .from("project_versions")
    .select("file_path, preview_path")
    .eq("project_id", project.id);

  const originals = (versions || []).map((v) => v.file_path).filter((p): p is string => isOwnedPath(p, user.id));
  const previews = (versions || []).map((v) => v.preview_path).filter((p): p is string => typeof p === "string" && p.length > 0 && !p.includes(".."));
  const masters = isOwnedPath(project.master_file_path, user.id) ? [project.master_file_path] : [];

  // Notes vocales : rangées sous <project_id>/ dans voice-notes
  const { data: voiceFiles } = await admin.storage.from("voice-notes").list(project.id, { limit: 1000 });
  const voices = (voiceFiles || []).map((f) => `${project.id}/${f.name}`);

  // Références (par projet) et stems (dans le dossier du studio)
  const { data: extraFiles } = await admin.from("project_files").select("kind, file_path").eq("project_id", project.id);
  const references = (extraFiles || []).filter((f) => f.kind === "reference" && f.file_path && !f.file_path.startsWith("pending/")).map((f) => f.file_path as string);
  const stems = (extraFiles || []).filter((f) => f.kind === "stem").map((f) => f.file_path).filter((p): p is string => isOwnedPath(p, user.id));

  const { error } = await admin.from("projects").delete().eq("id", project.id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "Suppression impossible. Réessayez." }, { status: 500 });

  // Fichiers après la ligne : si un retrait échoue, le projet est quand même parti (fichiers orphelins privés)
  const removals: [string, string[]][] = [
    ["audio-originals", originals],
    ["audio-previews", previews],
    ["locked-masters", [...masters, ...stems]],
    ["references", references],
    ["voice-notes", voices],
  ];
  await Promise.all(
    removals.filter(([, paths]) => paths.length > 0).map(([bucket, paths]) => admin.storage.from(bucket).remove(paths).catch(() => null))
  );

  return NextResponse.json({ ok: true });
}
