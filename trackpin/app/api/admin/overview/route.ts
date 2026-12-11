import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdminUser, userFromRequest } from "@/lib/server/admin";
import type { AdminOverview, AdminStorage, AdminTester, StorageKind } from "@/lib/adminTypes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = 86_400_000;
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

  const [usersRes, projectsRes, versionsRes, activityRes, commentsRes, messagesRes, profilesRes, feedbackRes, storageRes, applicationsRes, settingsRes] = await Promise.all([
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    admin.from("projects").select("id, user_id, created_at, is_paid, price_cents, approved_at"),
    admin.from("project_versions").select("project_id, created_at"),
    admin.from("client_activity").select("project_id, kind, created_at"),
    admin.from("comments").select("project_id, author_role, created_at"),
    admin.from("project_messages").select("project_id, author_role, created_at"),
    admin.from("profiles").select("id, studio_name"),
    admin.from("beta_feedback").select("id, user_id, email, kind, message, page, context, screenshot_path, status, created_at").order("created_at", { ascending: false }).limit(300),
    admin.rpc("admin_storage_usage"),
    admin
      .from("beta_applications")
      .select("id, created_at, name, email, role, handle, volume, current_tool, message, status, invited_at")
      .order("created_at", { ascending: false })
      .limit(500),
    admin.from("beta_settings").select("invite_code").maybeSingle(),
  ]);
  if (usersRes.error) return NextResponse.json({ error: "Lecture des comptes impossible" }, { status: 500 });

  const projects = projectsRes.data || [];
  const owner = new Map(projects.map((p) => [p.id as string, p.user_id as string]));
  const studioNames = new Map((profilesRes.data || []).map((p) => [p.id as string, (p.studio_name as string) || ""]));

  type Acc = Omit<AdminTester, "id" | "email" | "created_at" | "last_sign_in_at" | "beta" | "studio_name" | "stage" | "nudge" | "is_admin">;
  const acc = new Map<string, Acc>();
  const get = (uid: string) => {
    let a = acc.get(uid);
    if (!a) {
      a = { projects: 0, versions: 0, client_opens: 0, client_notes: 0, client_messages: 0, studio_replies: 0, approved: 0, paid: 0, last_activity: null };
      acc.set(uid, a);
    }
    return a;
  };
  const touch = (a: Acc, at: string | null | undefined) => {
    if (at && (!a.last_activity || at > a.last_activity)) a.last_activity = at;
  };

  for (const p of projects) {
    const a = get(p.user_id as string);
    a.projects += 1;
    if (p.approved_at) a.approved += 1;
    if (p.is_paid && (p.price_cents as number) > 0) a.paid += 1;
    touch(a, p.created_at as string);
  }
  for (const v of versionsRes.data || []) {
    const uid = owner.get(v.project_id as string);
    if (!uid) continue;
    const a = get(uid);
    a.versions += 1;
    touch(a, v.created_at as string);
  }
  for (const c of activityRes.data || []) {
    const uid = owner.get(c.project_id as string);
    if (!uid) continue;
    const a = get(uid);
    if (c.kind === "open") a.client_opens += 1;
  }
  for (const c of commentsRes.data || []) {
    const uid = owner.get(c.project_id as string);
    if (!uid) continue;
    const a = get(uid);
    if (c.author_role === "client") a.client_notes += 1;
    else {
      a.studio_replies += 1;
      touch(a, c.created_at as string);
    }
  }
  for (const m of messagesRes.data || []) {
    const uid = owner.get(m.project_id as string);
    if (!uid) continue;
    const a = get(uid);
    if (m.author_role === "client") a.client_messages += 1;
    else {
      a.studio_replies += 1;
      touch(a, m.created_at as string);
    }
  }

  const now = Date.now();
  const testers: AdminTester[] = usersRes.data.users.map((u) => {
    const a = get(u.id);
    const lastSeen = [a.last_activity, u.last_sign_in_at || null].filter(Boolean).sort().pop() || null;
    const clientEngaged = a.client_opens > 0 || a.client_notes > 0 || a.client_messages > 0;
    const stage: AdminTester["stage"] =
      a.paid > 0 || a.approved > 0 ? "valide" : a.client_notes + a.client_messages > 0 ? "retours" : clientEngaged ? "client" : a.projects > 0 ? "projet" : "inscrit";
    const ageDays = (now - new Date(u.created_at).getTime()) / DAY;
    const idleDays = lastSeen ? (now - new Date(lastSeen).getTime()) / DAY : ageDays;
    const nudge: AdminTester["nudge"] =
      stage === "inscrit" && ageDays >= 2 ? "sans-projet" : stage === "projet" && ageDays >= 4 ? "sans-client" : idleDays >= 7 ? "inactif" : null;
    return {
      id: u.id,
      email: u.email || "",
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at || null,
      beta: Boolean((u.user_metadata as Record<string, unknown> | undefined)?.beta_code),
      studio_name: studioNames.get(u.id) || "",
      is_admin: isAdminUser(u),
      ...a,
      last_activity: lastSeen,
      stage,
      nudge,
    };
  });
  testers.sort((x, y) => (y.last_activity || y.created_at).localeCompare(x.last_activity || x.created_at));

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
  const emails = new Set((usersRes.data?.users || []).map((u) => (u.email || "").toLowerCase()));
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
