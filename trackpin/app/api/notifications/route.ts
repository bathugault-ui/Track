import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { appUrl, notifyClient, PROJECT_FIELDS, type NotifyProject } from "@/lib/server/notifications";
import { excerpt, type NotificationKind } from "@/lib/emailTemplates";
import { formatTimecode } from "@/lib/audioUtils";
import { normalizeSections, sectionAt } from "@/lib/sections";

export const runtime = "nodejs";

/** Un événement plus ancien n'est plus « nouveau » : pas d'e-mail rétroactif. */
const RECENT_MS = 30 * 60 * 1000;
/** Invitation manuelle : une toutes les 10 minutes au plus par projet. */
const INVITE_COOLDOWN_MS = 10 * 60 * 1000;

const CREATOR_KINDS = new Set<NotificationKind>(["invite", "new_version", "reply", "master_ready", "message"]);
/** Messages : un seul e-mail par salve. Les messages suivants (moins de 15 min) sont regroupés. */
const MESSAGE_GROUP_MS = 15 * 60 * 1000;
const isRecent = (iso?: string | null) => Boolean(iso) && Date.now() - new Date(iso!).getTime() < RECENT_MS;

/**
 * Prévient le client par e-mail après une action du créateur.
 * Body : { projectId, kind: "invite" | "new_version" | "reply" | "master_ready" | "message", refId? }
 * Header : Authorization: Bearer <access_token Supabase>
 *
 * Le serveur ne croit pas le navigateur sur parole : il vérifie que le projet appartient au créateur,
 * que la version / la réponse / le master existe vraiment et vient d'être ajouté.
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

  let body: { projectId?: unknown; kind?: unknown; refId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const { projectId, kind, refId } = body;
  if (typeof projectId !== "string" || typeof kind !== "string" || !CREATOR_KINDS.has(kind as NotificationKind)) {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const { data: projectRow } = await admin
    .from("projects")
    .select(`${PROJECT_FIELDS}, is_paid, master_file_path`)
    .eq("id", projectId)
    .single();
  if (!projectRow || projectRow.user_id !== user.id) {
    return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  }
  const project = projectRow as NotifyProject & { is_paid: boolean; master_file_path: string | null };
  const baseUrl = appUrl(req);
  const notFound = () => NextResponse.json({ error: "Élément introuvable" }, { status: 404 });

  let result;
  switch (kind as NotificationKind) {
    case "invite": {
      const { data: last } = await admin
        .from("client_notifications")
        .select("created_at")
        .eq("project_id", project.id)
        .eq("kind", "invite")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (last && Date.now() - new Date(last.created_at).getTime() < INVITE_COOLDOWN_MS) {
        return NextResponse.json({ status: "cooldown", error: "Lien déjà envoyé il y a moins de 10 minutes." }, { status: 429 });
      }
      result = await notifyClient(admin, project, "invite", `invite-${Date.now()}`, { baseUrl });
      break;
    }
    case "new_version": {
      if (typeof refId !== "string") return notFound();
      const { data: v } = await admin
        .from("project_versions")
        .select("id, project_id, label, created_at, studio_note")
        .eq("id", refId)
        .single();
      if (!v || v.project_id !== project.id) return notFound();
      if (!isRecent(v.created_at)) return NextResponse.json({ status: "stale" });
      // Ce qui a changé : les notes corrigées dans cette version, avec leur partie du morceau
      const { data: fixed } = await admin
        .from("comments")
        .select("timestamp_sec, content, voice_path")
        .eq("project_id", project.id)
        .eq("fixed_in_version", v.label)
        .eq("resolved", true)
        .is("parent_id", null)
        .order("timestamp_sec", { ascending: true })
        .limit(11);
      const { data: structure } = await admin.from("projects").select("sections").eq("id", project.id).single();
      const sections = normalizeSections(structure?.sections);
      const changes = (fixed || []).slice(0, 10).map((c) => {
        const sec = sectionAt(sections, Number(c.timestamp_sec));
        const at = formatTimecode(Number(c.timestamp_sec)).replace(/^00:/, "0:").replace(/\.\d$/, "");
        return `${sec ? `${sec.label} · ` : ""}${at} — ${excerpt(c.content || (c.voice_path ? "Note vocale" : "Note"), 90)}`;
      });
      if ((fixed || []).length > 10) changes.push("… et d’autres corrections");
      result = await notifyClient(admin, project, "new_version", v.id, {
        baseUrl,
        versionLabel: v.label,
        changes,
        replyExcerpt: v.studio_note ? excerpt(String(v.studio_note), 400) : null,
      });
      break;
    }
    case "reply": {
      if (typeof refId !== "string") return notFound();
      const { data: c } = await admin
        .from("comments")
        .select("id, project_id, content, voice_path, author_role, parent_id, created_at")
        .eq("id", refId)
        .single();
      if (!c || c.project_id !== project.id || c.author_role !== "creator" || !c.parent_id) return notFound();
      if (!isRecent(c.created_at)) return NextResponse.json({ status: "stale" });
      const { data: parent } = await admin.from("comments").select("content, voice_path, author_role").eq("id", c.parent_id).single();
      // Le studio qui répond à sa propre note : rien à signaler au client
      if (parent?.author_role !== "client") return NextResponse.json({ status: "not_client_note" });
      result = await notifyClient(admin, project, "reply", c.id, {
        baseUrl,
        replyExcerpt: c.content || (c.voice_path ? "Le studio vous a répondu par une note vocale." : ""),
        noteExcerpt: parent.content || (parent.voice_path ? "Votre note vocale" : ""),
      });
      break;
    }
    case "message": {
      if (typeof refId !== "string") return notFound();
      const { data: m } = await admin
        .from("project_messages")
        .select("id, project_id, author_role, body, created_at")
        .eq("id", refId)
        .single();
      if (!m || m.project_id !== project.id || m.author_role !== "creator") return notFound();
      if (!isRecent(m.created_at)) return NextResponse.json({ status: "stale" });
      // Le client a déjà été prévenu il y a peu et n'a pas encore ouvert : pas de second e-mail
      const { data: last } = await admin
        .from("client_notifications")
        .select("created_at, status")
        .eq("project_id", project.id)
        .eq("kind", "message")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (last && last.status === "sent" && Date.now() - new Date(last.created_at).getTime() < MESSAGE_GROUP_MS) {
        return NextResponse.json({ status: "grouped" });
      }
      result = await notifyClient(admin, project, "message", m.id, { baseUrl, replyExcerpt: m.body });
      break;
    }
    case "master_ready": {
      if (!project.master_file_path) return notFound();
      if (project.is_paid) return NextResponse.json({ status: "already_paid" });
      // Référence = fichier déposé : un remplacement du master prévient à nouveau
      result = await notifyClient(admin, project, "master_ready", project.master_file_path, { baseUrl });
      break;
    }
  }

  return NextResponse.json(result);
}
