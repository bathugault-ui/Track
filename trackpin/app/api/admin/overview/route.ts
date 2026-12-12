import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdminUser, userFromRequest } from "@/lib/server/admin";
import type { AdminNudge, AdminOverview, AdminStorage, StorageKind } from "@/lib/adminTypes";
import { computeTesters } from "@/lib/server/betaTesters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Offre gratuite Supabase : 1 Go de fichiers. À ajuster avec STORAGE_LIMIT_MB après un changement d'offre. */
const STORAGE_LIMIT_BYTES = (Number(process.env.STORAGE_LIMIT_MB) || 1024) * 1024 * 1024;
const KIND_OF_BUCKET: Record<string, StorageKind> = {
  "audio-originals": "mixes",
  "audio-previews": "ecoutes",
  "locked-masters": "masters",
  "voice-notes": "vocal",
};

/** Suivi de la bêta (propriétaire uniquement) : testeurs, étape atteinte, activité, avis. */
export async function GET(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  }
  const admin = supabaseAdmin;
  const me = await userFromRequest(admin, req);
  if (!me) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
  if (!isAdminUser(me)) return NextResponse.json({ error: "Accès réservé" }, { status: 403 });

  const [computed, feedbackRes, storageRes, applicationsRes, settingsRes, nudgesRes] = await Promise.all([
    computeTesters(admin),
    admin.from("beta_feedback").select("id, user_id, email, kind, message, page, context, screenshot_path, status, created_at").order("created_at", { ascending: false }).limit(300),
    admin.rpc("admin_storage_usage"),
    admin
      .from("beta_applications")
      .select("id, created_at, name, email, role, handle, volume, current_tool, message, status, invited_at")
      .order("created_at", { ascending: false })
      .limit(500),
    admin.from("beta_settings").select("*").maybeSingle(),
    admin.from("beta_nudges").select("user_id, kind, status, error, sent_at").order("sent_at", { ascending: false }).limit(500),
  ]);
  if ("error" in computed) return NextResponse.json({ error: computed.error }, { status: 500 });
  const { testers, users } = computed;


  // Avis + liens signés (1 h) vers les captures
  const fb = feedbackRes.data || [];
  const paths = fb.map((f) => f.screenshot_path as string | null).filter((p): p is string => Boolean(p));
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await admin.storage.from("feedback").createSignedUrls(paths, 3600);
    for (const s of data || []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }

  // Jauge de stockage (absente tant que la migration n'est pas appliquée)
  let storage: AdminStorage | null = null;
  if (!storageRes.error && Array.isArray(storageRes.data)) {
    const kinds = new Map<StorageKind, { bytes: number; files: number }>();
    const users = new Map<string, { bytes: number; files: number }>();
    let used = 0;
    for (const row of storageRes.data as { user_id: string | null; bucket: string; files: number; bytes: number }[]) {
      const bytes = Number(row.bytes) || 0;
      const files = Number(row.files) || 0;
      used += bytes;
      const kind = KIND_OF_BUCKET[row.bucket] || "autres";
      const k = kinds.get(kind) || { bytes: 0, files: 0 };
      kinds.set(kind, { bytes: k.bytes + bytes, files: k.files + files });
      const key = row.user_id || "";
      const u = users.get(key) || { bytes: 0, files: 0 };
      users.set(key, { bytes: u.bytes + bytes, files: u.files + files });
    }
    storage = {
      limit_bytes: STORAGE_LIMIT_BYTES,
      used_bytes: used,
      by_kind: [...kinds].map(([kind, v]) => ({ kind, ...v })).sort((a, b) => b.bytes - a.bytes),
      by_user: [...users].map(([id, v]) => ({ user_id: id || null, ...v })).sort((a, b) => b.bytes - a.bytes),
    };
  }

  // Candidatures /testeur (absentes tant que la migration n'est pas appliquée)
  const emails = new Set(users.map((u) => (u.email || "").toLowerCase()));
  const code = (settingsRes.data?.invite_code as string | undefined) || "";
  const invite_url = code ? `${new URL(req.url).origin}/installer/${code}` : null;

  const body: AdminOverview = {
    applications: (applicationsRes.data || []).map((a) => ({
      id: a.id as string,
      created_at: a.created_at as string,
      name: a.name as string,
      email: a.email as string,
      role: a.role as string,
      handle: (a.handle as string) || "",
      volume: (a.volume as string) || "",
      current_tool: (a.current_tool as string) || "",
      message: (a.message as string) || "",
      status: a.status as "new" | "invited" | "archived",
      invited_at: (a.invited_at as string) || null,
      joined: emails.has(String(a.email).toLowerCase()),
    })),
    applications_ready: !applicationsRes.error,
    invite_url,
    nudges: {
      ready: !nudgesRes.error && settingsRes.data != null && "auto_nudges" in (settingsRes.data as object),
      enabled: Boolean((settingsRes.data as { auto_nudges?: boolean } | null)?.auto_nudges),
      log: (nudgesRes.data || []).map((n) => ({
        user_id: n.user_id as string,
        kind: n.kind as AdminNudge["kind"],
        status: n.status as AdminNudge["status"],
        error: (n.error as string) || null,
        sent_at: n.sent_at as string,
      })),
    },
    generated_at: new Date().toISOString(),
    storage,
    testers,
    feedback: fb.map((f) => ({
      id: f.id as string,
      user_id: (f.user_id as string) || null,
      email: (f.email as string) || "",
      kind: f.kind as AdminOverview["feedback"][number]["kind"],
      message: f.message as string,
      page: (f.page as string) || "",
      context: (f.context as Record<string, string | number>) || {},
      screenshot_url: f.screenshot_path ? signed.get(f.screenshot_path as string) || null : null,
      status: f.status as "new" | "done",
      created_at: f.created_at as string,
    })),
    feedback_ready: !feedbackRes.error,
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
