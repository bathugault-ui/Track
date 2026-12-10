import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * Notes vocales d'un projet (client ou studio), rangées dans le bucket privé voice-notes.
 * Le lien de partage du projet sert de droit d'accès, comme pour la page client.
 *
 * POST /api/voice   (multipart : token, file, duration) → { path, duration }
 * GET  /api/voice?token=…&path=…                          → redirection vers un lien signé (1 h)
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "voice-notes";
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_SECONDS = 60;
const TYPES: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
};
const PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webm|m4a|mp4|ogg|mp3|wav)$/;

async function projectFor(token: unknown) {
  if (typeof token !== "string" || token.length < 16 || !supabaseAdmin) return null;
  const { data } = await supabaseAdmin.from("projects").select("id").eq("share_token", token).maybeSingle();
  return data;
}

export async function POST(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) return NextResponse.json({ error: "Mode démo local actif" }, { status: 503 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const project = await projectFor(form.get("token"));
  if (!project) return NextResponse.json({ error: "Lien de partage invalide" }, { status: 404 });

  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) return NextResponse.json({ error: "Enregistrement vide" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Note vocale trop longue (60 secondes au plus)." }, { status: 413 });

  const type = (file.type || "").split(";")[0].trim().toLowerCase();
  const ext = TYPES[type];
  if (!ext) return NextResponse.json({ error: "Format audio non pris en charge" }, { status: 415 });

  const duration = Number(form.get("duration"));
  if (!Number.isFinite(duration) || duration < 0.5 || duration > MAX_SECONDS + 1) {
    return NextResponse.json({ error: "Durée invalide (60 secondes au plus)." }, { status: 400 });
  }

  const path = `${project.id}/${randomUUID()}.${ext}`;
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: type, upsert: false });
  if (error) {
    console.error(`[voice] envoi refusé : ${error.message}`);
    return NextResponse.json({ error: "La note vocale n'a pas pu être envoyée. Réessayez." }, { status: 500 });
  }
  return NextResponse.json({ path, duration: Math.round(duration * 10) / 10 });
}

export async function GET(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) return NextResponse.json({ error: "Mode démo local actif" }, { status: 404 });
  const url = new URL(req.url);
  const path = url.searchParams.get("path") || "";
  const project = await projectFor(url.searchParams.get("token"));
  if (!project || !PATH_RE.test(path) || !path.startsWith(`${project.id}/`)) {
    return NextResponse.json({ error: "Note vocale introuvable" }, { status: 404 });
  }
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  if (error || !data) return NextResponse.json({ error: "Note vocale indisponible" }, { status: 404 });
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "private, max-age=600" } });
}
