import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { appUrl } from "@/lib/server/notifications";
import { notifyStudio } from "@/lib/server/studioAlerts";
import { formatTimecode } from "@/lib/studioAlertTemplates";

export const runtime = "nodejs";

/** Seul un événement tout récent déclenche une alerte (pas d'e-mail rétroactif). */
const RECENT_MS = 10 * 60 * 1000;
const isRecent = (iso?: string | null) => Boolean(iso) && Date.now() - new Date(iso!).getTime() < RECENT_MS;

/**
 * Le client (sans compte) signale au serveur qu'il vient d'agir : le serveur prévient le studio par e-mail.
 * Body : { token, kind: "note" | "message" | "approved", refId? }
 *
 * Le serveur ne croit pas le navigateur : il retrouve le projet par son lien de partage et vérifie
 * que la note / le message existe, vient du client, appartient au projet et date de moins de 10 min.
 * Chaque élément ne déclenche qu'une alerte (journal studio_notifications), regroupées par salves de 15 min.
 * La réponse ne révèle jamais l'adresse du studio.
 */
export async function POST(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  }
  const admin = supabaseAdmin;

  let body: { token?: unknown; kind?: unknown; refId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const { token, kind, refId } = body;
  if (typeof token !== "string" || token.length < 16 || token.length > 200 || !["note", "message", "approved", "feedback"].includes(String(kind))) {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const { data: project } = await admin
    .from("projects")
    .select("id, user_id, title, approved_at, approved_by, approved_version, revision_rounds, feedback_sent_version, feedback_sent_at")
    .eq("share_token", token)
    .maybeSingle();
  if (!project) return NextResponse.json({ error: "Lien invalide" }, { status: 404 });

  const notFound = () => NextResponse.json({ error: "Élément introuvable" }, { status: 404 });
  const baseUrl = appUrl(req);
  let result;

  if (kind === "feedback") {
    // Fin d'un tour de révision : le client a envoyé ses retours sur la dernière version
    if (!project.feedback_sent_at || !project.feedback_sent_version || !isRecent(project.feedback_sent_at)) {
      return NextResponse.json({ status: "stale" });
    }
    const [{ data: notes }, { count: versionCount }] = await Promise.all([
      admin
        .from("comments")
        .select("author_name, resolved")
        .eq("project_id", project.id)
        .eq("author_role", "client")
        .is("parent_id", null)
        .eq("version_label", project.feedback_sent_version)
        .order("created_at", { ascending: false }),
      admin.from("project_versions").select("id", { count: "exact", head: true }).eq("project_id", project.id),
    ]);
    const open = (notes || []).filter((n) => !n.resolved).length;
    result = await notifyStudio(admin, project, "note", `feedback-${project.feedback_sent_at}`, {
      baseUrl,
      clientName: notes?.[0]?.author_name || "Votre client",
      versionLabel: project.feedback_sent_version,
      feedbackCount: open,
      roundLabel:
        project.revision_rounds && versionCount ? `tour ${versionCount} sur ${project.revision_rounds}` : null,
    });
  } else if (kind === "note") {
    if (typeof refId !== "string") return notFound();
    const { data: c } = await admin
      .from("comments")
      .select("id, project_id, author_name, author_role, content, voice_path, voice_duration_sec, timestamp_sec, version_label, parent_id, created_at")
      .eq("id", refId)
      .maybeSingle();
    if (!c || c.project_id !== project.id || c.author_role !== "client") return notFound();
    if (!isRecent(c.created_at)) return NextResponse.json({ status: "stale" });
    result = await notifyStudio(admin, project, "note", c.id, {
      baseUrl,
      clientName: c.author_name,
      body: c.content || (c.voice_path ? `Note vocale (${Math.round(Number(c.voice_duration_sec) || 0)} s) : écoutez-la sur TrackPin.` : ""),
      timecode: formatTimecode(Number(c.timestamp_sec)),
      versionLabel: c.version_label,
      isReply: Boolean(c.parent_id),
    });
  } else if (kind === "message") {
    if (typeof refId !== "string") return notFound();
    const { data: m } = await admin
      .from("project_messages")
      .select("id, project_id, author_name, author_role, body, created_at")
      .eq("id", refId)
      .maybeSingle();
    if (!m || m.project_id !== project.id || m.author_role !== "client") return notFound();
    if (!isRecent(m.created_at)) return NextResponse.json({ status: "stale" });
    result = await notifyStudio(admin, project, "message", m.id, { baseUrl, clientName: m.author_name, body: m.body });
  } else {
    if (!project.approved_at || !isRecent(project.approved_at)) return NextResponse.json({ status: "stale" });
    // Référence = la validation elle-même : une nouvelle validation (nouvelle version) prévient à nouveau
    result = await notifyStudio(admin, project, "approved", `approved-${project.approved_at}`, {
      baseUrl,
      clientName: project.approved_by || "Votre client",
      versionLabel: project.approved_version,
    });
  }

  // Le client apprend seulement si le studio a été prévenu (jamais l'adresse, ni la raison d'un refus)
  return NextResponse.json({ notified: result.status === "sent" || result.status === "grouped" });
}
