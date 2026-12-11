import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { userFromRequest } from "@/lib/server/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Références (« je veux que ça sonne comme ça ») et stems d'un projet.
 *  - client sans compte : { token } du lien d'écoute → références seulement ;
 *  - studio : { projectId } + Authorization: Bearer → références et stems.
 * Les fichiers sont envoyés directement au stockage avec un lien d'envoi signé (pas de limite de taille Vercel).
 */

const MAX_REFERENCE_BYTES = 25 * 1024 * 1024;
const MAX_STEM_BYTES = 50 * 1024 * 1024;
const MAX_REFERENCES = 8;
const MAX_STEMS = 20;
const REFERENCE_EXT = /\.(mp3|wav|m4a|aac|flac)$/i;
const STEM_EXT = /\.(wav|aif|aiff|flac|mp3|zip)$/i;
const ID_RE = /^[0-9a-f-]{36}$/i;

type Project = { id: string; user_id: string; price_cents: number; is_paid: boolean };
type Ctx = { admin: SupabaseClient; project: Project; role: "client" | "creator" };

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function resolve(req: Request, input: { token?: unknown; projectId?: unknown }): Promise<Ctx | NextResponse> {
  if (!isAdminConfigured || !supabaseAdmin) return bad("Base de données non configurée", 503);
  const admin = supabaseAdmin;
  const cols = "id, user_id, price_cents, is_paid";
  if (typeof input.token === "string" && input.token.length >= 8 && input.token.length <= 80) {
    const { data } = await admin.from("projects").select(cols).eq("share_token", input.token).maybeSingle();
    if (!data) return bad("Projet introuvable", 404);
    return { admin, project: data as Project, role: "client" };
  }
  if (typeof input.projectId === "string" && ID_RE.test(input.projectId)) {
    const user = await userFromRequest(admin, req);
    if (!user) return bad("Connexion requise", 401);
    const { data } = await admin.from("projects").select(cols).eq("id", input.projectId).maybeSingle();
    if (!data || data.user_id !== user.id) return bad("Projet introuvable", 404);
    return { admin, project: data as Project, role: "creator" };
  }
  return bad("Requête invalide");
}

const bucketFor = (kind: string) => (kind === "stem" ? "locked-masters" : "references");

function cleanLabel(v: unknown, fallback: string) {
  const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 120) : "";
  return s || fallback.slice(0, 120) || "Fichier";
}

/* ---------- Lecture ---------- */

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const ctx = await resolve(req, { token: q.get("token") ?? undefined, projectId: q.get("projectId") ?? undefined });
  if (ctx instanceof NextResponse) return ctx;
  const { admin, project } = ctx;

  const { data, error } = await admin
    .from("project_files")
    .select("id, kind, added_by, label, file_name, file_path, size_bytes, url, loudness, created_at")
    .eq("project_id", project.id)
    .eq("ready", true)
    .order("created_at", { ascending: true });
  if (error) return bad("Lecture impossible", 500);

  const refPaths = (data || []).filter((f) => f.kind === "reference" && f.file_path).map((f) => f.file_path as string);
  const signed = new Map<string, string>();
  if (refPaths.length) {
    const { data: urls } = await admin.storage.from("references").createSignedUrls(refPaths, 3600);
    for (const u of urls || []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
  }

  const files = (data || []).map((f) => ({
    id: f.id,
    kind: f.kind,
    added_by: f.added_by,
    label: f.label,
    file_name: f.file_name,
    size_bytes: f.size_bytes,
    url: f.url,
    play_url: f.kind === "reference" && f.file_path ? signed.get(f.file_path) || null : null,
    loudness: f.loudness,
    created_at: f.created_at,
  }));
  return NextResponse.json({ files }, { headers: { "Cache-Control": "no-store" } });
}

/* ---------- Ajout : lien direct, ou fichier (ligne en attente + lien d'envoi signé) ---------- */

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad("Requête invalide");
  }
  const ctx = await resolve(req, body);
  if (ctx instanceof NextResponse) return ctx;
  const { admin, project, role } = ctx;

  const kind = body.kind === "stem" ? "stem" : "reference";
  if (kind === "stem" && role !== "creator") return bad("Réservé au studio", 403);

  const { count } = await admin
    .from("project_files")
    .select("id", { count: "exact", head: true })
    .eq("project_id", project.id)
    .eq("kind", kind);
  if ((count ?? 0) >= (kind === "stem" ? MAX_STEMS : MAX_REFERENCES)) {
    return bad(kind === "stem" ? `${MAX_STEMS} stems maximum par projet.` : `${MAX_REFERENCES} références maximum par projet.`, 409);
  }

  // Lien (Spotify, YouTube…)
  if (typeof body.url === "string") {
    if (kind !== "reference") return bad("Requête invalide");
    let url: string;
    try {
      const u = new URL(body.url);
      if (u.protocol !== "https:" || !u.hostname.includes(".")) throw new Error();
      url = u.toString();
    } catch {
      return bad("Lien invalide : collez une adresse qui commence par https://");
    }
    if (url.length > 500) return bad("Lien trop long.");
    const label = cleanLabel(body.label, new URL(url).hostname.replace(/^www\./, ""));
    const { data, error } = await admin
      .from("project_files")
      .insert({ project_id: project.id, kind, added_by: role, label, url, ready: true })
      .select("id")
      .single();
    if (error || !data) return bad("Ajout impossible. Réessayez.", 500);
    if (role === "client") await announce(admin, project.id, body.authorName, label);
    return NextResponse.json({ id: data.id });
  }

  // Fichier
  const f = body.file as { name?: unknown; size?: unknown; type?: unknown } | undefined;
  const name = typeof f?.name === "string" ? f.name.slice(0, 200) : "";
  const size = typeof f?.size === "number" ? f.size : -1;
  const ext = name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || "";
  if (!name || size <= 0) return bad("Fichier invalide.");
  if (kind === "reference" && !REFERENCE_EXT.test(name)) return bad("Formats acceptés : MP3, WAV, M4A, AAC ou FLAC.");
  if (kind === "stem" && !STEM_EXT.test(name)) return bad("Formats acceptés : WAV, AIFF, FLAC, MP3 ou ZIP.");
  const max = kind === "stem" ? MAX_STEM_BYTES : MAX_REFERENCE_BYTES;
  if (size > max) return bad(`Fichier trop lourd : ${Math.round(max / 1048576)} Mo maximum.`, 413);

  const label = cleanLabel(body.label, name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " "));
  const { data: row, error } = await admin
    .from("project_files")
    .insert({ project_id: project.id, kind, added_by: role, label, file_name: name, size_bytes: size, file_path: `pending/${crypto.randomUUID()}`, ready: false })
    .select("id")
    .single();
  if (error || !row) return bad("Ajout impossible. Réessayez.", 500);

  // Stems : dans le dossier privé du studio (comme le master) ; références : par projet
  const path = kind === "stem" ? `${project.user_id}/${project.id}/stems/${row.id}.${ext}` : `${project.id}/${row.id}.${ext}`;
  const bucket = bucketFor(kind);
  const { data: ticket, error: signErr } = await admin.storage.from(bucket).createSignedUploadUrl(path);
  if (signErr || !ticket) {
    await admin.from("project_files").delete().eq("id", row.id);
    return bad("Envoi impossible pour le moment. Réessayez.", 500);
  }
  await admin.from("project_files").update({ file_path: path }).eq("id", row.id);
  // Pour un client, le message au studio part à la validation (PATCH), une fois le fichier bien arrivé
  return NextResponse.json({ id: row.id, bucket, path, uploadToken: ticket.token });
}

/* ---------- Validation après envoi du fichier ---------- */

export async function PATCH(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad("Requête invalide");
  }
  const ctx = await resolve(req, body);
  if (ctx instanceof NextResponse) return ctx;
  const { admin, project, role } = ctx;
  if (typeof body.id !== "string" || !ID_RE.test(body.id)) return bad("Requête invalide");

  const { data: row } = await admin
    .from("project_files")
    .select("id, kind, added_by, label, file_path, ready")
    .eq("id", body.id)
    .eq("project_id", project.id)
    .maybeSingle();
  if (!row || !row.file_path) return bad("Fichier introuvable", 404);
  if (row.added_by !== role) return bad("Action non autorisée", 403);
  if (row.ready) return NextResponse.json({ ok: true });

  // Le fichier est-il bien arrivé ?
  const dir = row.file_path.split("/").slice(0, -1).join("/");
  const fname = row.file_path.split("/").pop()!;
  const { data: listed } = await admin.storage.from(bucketFor(row.kind)).list(dir, { search: fname, limit: 5 });
  if (!(listed || []).some((o) => o.name === fname)) return bad("Le fichier n’est pas arrivé. Réessayez.", 409);

  const loudness = typeof body.loudness === "number" && Number.isFinite(body.loudness) && body.loudness > -70 && body.loudness < 10 ? body.loudness : null;
  await admin.from("project_files").update({ ready: true, loudness }).eq("id", row.id);
  if (role === "client" && row.kind === "reference") await announce(admin, project.id, body.authorName, row.label);
  return NextResponse.json({ ok: true });
}

/* ---------- Retrait ---------- */

export async function DELETE(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad("Requête invalide");
  }
  const ctx = await resolve(req, body);
  if (ctx instanceof NextResponse) return ctx;
  const { admin, project, role } = ctx;
  if (typeof body.id !== "string" || !ID_RE.test(body.id)) return bad("Requête invalide");

  const { data: row } = await admin
    .from("project_files")
    .select("id, kind, added_by, file_path")
    .eq("id", body.id)
    .eq("project_id", project.id)
    .maybeSingle();
  if (!row) return NextResponse.json({ ok: true });
  // Le client ne retire que ses propres références ; le studio peut tout retirer
  if (role === "client" && row.added_by !== "client") return bad("Action non autorisée", 403);

  await admin.from("project_files").delete().eq("id", row.id);
  if (row.file_path && !row.file_path.startsWith("pending/")) {
    await admin.storage.from(bucketFor(row.kind)).remove([row.file_path]).catch(() => null);
  }
  return NextResponse.json({ ok: true });
}

/** Le studio voit la nouvelle référence dans ses messages (badge non lu). */
async function announce(admin: SupabaseClient, projectId: string, authorName: unknown, label: string) {
  const name = typeof authorName === "string" && authorName.trim() ? authorName.trim().slice(0, 60) : "Client";
  await admin
    .from("project_messages")
    .insert({ project_id: projectId, author_role: "client", author_name: name, body: `🎧 J’ai ajouté une référence : « ${label} »` })
    .then(() => null, () => null);
}
