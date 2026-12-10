import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isEmailAddress } from "@/lib/emailTemplates";
import { buildStudioAlert, studioLinks, type StudioAlertContext, type StudioAlertKind } from "@/lib/studioAlertTemplates";
import { sendEmail } from "@/lib/server/email";

/** Au-delà, plus d'alerte pour ce projet pendant 24 h. */
export const STUDIO_DAILY_LIMIT = 30;
/** Notes et messages : une alerte par salve. Les suivants (moins de 15 min) sont regroupés. */
export const STUDIO_GROUP_MS = 15 * 60 * 1000;

export type StudioAlertStatus = "sent" | "skipped" | "failed" | "duplicate" | "disabled" | "no_email" | "limit" | "grouped";

export interface AlertProject {
  id: string;
  user_id: string;
  title: string;
}

const FOCUS: Record<StudioAlertKind, "notes" | "messages" | "approval"> = {
  note: "notes",
  message: "messages",
  approved: "approval",
  paid: "approval",
};

/**
 * Prévient le studio après une action de son client, une seule fois par (type, référence).
 * Destinataire : l'adresse choisie dans « Mes alertes », sinon celle du compte. Jamais visible du client.
 */
export async function notifyStudio(
  admin: SupabaseClient,
  project: AlertProject,
  kind: StudioAlertKind,
  refId: string,
  details: Omit<StudioAlertContext, "kind" | "projectTitle" | "projectUrl" | "settingsUrl"> & { baseUrl: string }
): Promise<{ status: StudioAlertStatus; error?: string }> {
  const { data: profile } = await admin
    .from("profiles")
    .select("email, alert_email, alert_kinds")
    .eq("id", project.user_id)
    .single();
  const kinds: string[] = Array.isArray(profile?.alert_kinds) ? profile!.alert_kinds : ["note", "message", "approved", "paid"];
  if (!kinds.includes(kind)) return { status: "disabled" };

  let to = (profile?.alert_email || profile?.email || "").trim();
  if (!to) {
    const { data: user } = await admin.auth.admin.getUserById(project.user_id);
    to = (user.user?.email || "").trim();
  }
  if (!to || !isEmailAddress(to)) return { status: "no_email" };

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin
    .from("studio_notifications")
    .select("id", { count: "exact", head: true })
    .eq("project_id", project.id)
    .gte("created_at", since);
  if ((count ?? 0) >= STUDIO_DAILY_LIMIT) return { status: "limit" };

  if ((kind === "note" || kind === "message") && !refId.startsWith("feedback-")) {
    const { data: last } = await admin
      .from("studio_notifications")
      .select("created_at")
      .eq("project_id", project.id)
      .eq("kind", kind)
      .eq("status", "sent")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last && Date.now() - new Date(last.created_at).getTime() < STUDIO_GROUP_MS) return { status: "grouped" };
  }

  const ref = refId.slice(0, 200);
  let logRow: { id: string } | null = null;
  const inserted = await admin
    .from("studio_notifications")
    .insert({ project_id: project.id, kind, ref_id: ref, recipient: to })
    .select("id")
    .single();
  if (inserted.data) logRow = inserted.data;
  else {
    const { data: retry } = await admin
      .from("studio_notifications")
      .update({ status: "pending", error: null, recipient: to })
      .eq("project_id", project.id)
      .eq("kind", kind)
      .eq("ref_id", ref)
      .in("status", ["failed", "skipped"])
      .select("id")
      .maybeSingle();
    logRow = retry;
  }
  if (!logRow) return { status: "duplicate" };

  const { baseUrl, ...rest } = details;
  const email = buildStudioAlert({
    ...rest,
    kind,
    projectTitle: project.title,
    ...studioLinks(baseUrl, project.id, FOCUS[kind]),
  });
  const result = await sendEmail({ to, ...email, studioName: "" });

  if (result.ok) {
    await admin.from("studio_notifications").update({ status: "sent" }).eq("id", logRow.id);
    return { status: "sent" };
  }
  await admin
    .from("studio_notifications")
    .update({ status: result.notConfigured ? "skipped" : "failed", error: result.error })
    .eq("id", logRow.id);
  return { status: result.notConfigured ? "skipped" : "failed", error: result.error };
}
