import crypto from "crypto";
import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { decodeAudio, encodeMp3, UnsupportedAudioError } from "@/lib/server/audioCodec";
import { applyWatermark } from "@/lib/watermark";
import { isOwnedPath } from "@/lib/server/storagePaths";

export const runtime = "nodejs";
export const maxDuration = 60; // secondes : un mix de 5 min se traite en quelques secondes

const MAX_SOURCE_BYTES = 150 * 1024 * 1024;

/**
 * Génère l'écoute protégée d'une version : le bip est mixé dans un MP3 stocké dans
 * le bucket public "audio-previews". Le fichier original reste dans "audio-originals" (privé).
 *
 * Appelée par le créateur après l'upload (et à chaque changement d'intervalle de bip).
 * Body : { versionId }   ·   Header : Authorization: Bearer <access_token Supabase>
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

  let versionId: unknown;
  try {
    ({ versionId } = await req.json());
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  if (typeof versionId !== "string") {
    return NextResponse.json({ error: "versionId manquant" }, { status: 400 });
  }

  const { data: version } = await admin
    .from("project_versions")
    .select("id, project_id, file_path, preview_path, projects!inner(id, user_id, watermark_enabled, watermark_interval_sec)")
    .eq("id", versionId)
    .single();

  const project = version?.projects as unknown as
    | { id: string; user_id: string; watermark_enabled: boolean; watermark_interval_sec: number }
    | undefined;

  if (!version || !project || project.user_id !== user.id || !isOwnedPath(version.file_path, user.id)) {
    return NextResponse.json({ error: "Version introuvable" }, { status: 404 });
  }

  if (!project.watermark_enabled) {
    await admin.from("project_versions").update({ preview_status: "none" }).eq("id", version.id);
    return NextResponse.json({ status: "none" });
  }

  const fail = async (message: string, status = 500) => {
    await admin.from("project_versions").update({ preview_status: "failed" }).eq("id", version.id);
    return NextResponse.json({ error: message }, { status });
  };

  await admin.from("project_versions").update({ preview_status: "processing" }).eq("id", version.id);

  try {
    const { data: file, error: dlError } = await admin.storage.from("audio-originals").download(version.file_path);
    if (dlError || !file) return fail("Fichier original introuvable", 404);
    if (file.size > MAX_SOURCE_BYTES) return fail("Fichier trop volumineux (150 Mo max)", 413);

    const audio = await decodeAudio(new Uint8Array(await file.arrayBuffer()));
    const beeps = applyWatermark(audio.channels, audio.sampleRate, {
      intervalSec: project.watermark_interval_sec,
    });
    const mp3 = await encodeMp3(audio, 192);

    // Nom imprévisible : l'URL publique ne se devine pas à partir de l'id de la version
    const previewPath = `${project.id}/${version.id}-${crypto.randomBytes(8).toString("hex")}.mp3`;
    const { error: upError } = await admin.storage
      .from("audio-previews")
      .upload(previewPath, mp3, { contentType: "audio/mpeg", upsert: false });
    if (upError) return fail("Échec de l'enregistrement de l'écoute protégée");

    if (version.preview_path) {
      await admin.storage.from("audio-previews").remove([version.preview_path]);
    }

    const duration = audio.channels[0].length / audio.sampleRate;
    await admin
      .from("project_versions")
      .update({ preview_path: previewPath, preview_status: "ready", duration_seconds: duration })
      .eq("id", version.id);

    return NextResponse.json({ status: "ready", previewPath, beeps: beeps.length, duration });
  } catch (err) {
    if (err instanceof UnsupportedAudioError) return fail(err.message, 415);
    return fail("Erreur pendant la génération de l'écoute protégée");
  }
}
