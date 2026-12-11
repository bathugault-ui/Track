import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildClientEmail, clientLinks, isEmailAddress, type NotificationKind } from "@/lib/emailTemplates";
import { sendEmail } from "@/lib/server/email";
import { sendPushToClient } from "@/lib/server/push";

/** Au-delà, plus aucun e-mail pour ce projet pendant 24 h (protection contre les envois en rafale). */
export const DAILY_LIMIT_PER_PROJECT = 20;

export type NotifyStatus = "sent" | "skipped" | "failed" | "duplicate" | "disabled" | "no_email" | "limit";

export interface NotifyProject {
  id: string;
  user_id: string;
  title: string;
  share_token: string;
  price_cents: number;
  currency: string;
  client_email: string | null;
  client_notify: boolean;
}

export const PROJECT_FIELDS = "id, user_id, title, share_token, price_cents, currency, client_email, client_notify";

const formatPrice = (cents: number, currency: string) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: (currency || "eur").toUpperCase() }).format(cents / 100);

export function appUrl(req?: Request) {
  const env = process.env.NEXT_PUBLIC_APP_URL;
  if (env && /^https?:\/\//.test(env) && !env.includes("localhost")) return env;
  if (req) return new URL(req.url).origin;
  return env || "http://localhost:3000";
}

/**
 * Envoie un e-mail au client du projet, une seule fois par (type, référence).
 * Le journal client_notifications garde la trace ; la contrainte unique empêche les doublons,
 * même si deux appels arrivent en même temps.
 */
export async function notifyClient(
  admin: SupabaseClient,
  project: NotifyProject,
  kind: NotificationKind,
  refId: string,
  details: { versionLabel?: string | null; replyExcerpt?: string | null; noteExcerpt?: string | null; changes?: string[] | null; baseUrl: string }
): Promise<{ status: NotifyStatus; error?: string }> {
  const to = (project.client_email || "").trim();
  const validEmail = Boolean(to) && isEmailAddress(to);
  // L'e-mail suit le choix du client (lien « ne plus recevoir ») ; la notification sur appareil, il l'a activée lui-même.
  const emailAllowed = validEmail && project.client_notify;
  const { count: devices } = await admin
    .from("client_push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("project_id", project.id);
  const hasPush = (devices ?? 0) > 0;
  if (!emailAllowed && !hasPush) return { status: validEmail ? "disabled" : "no_email" };
  const recipient = emailAllowed ? to : "notification";

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin
    .from("client_notifications")
    .select("id", { count: "exact", head: true })
    .eq("project_id", project.id)
    .gte("created_at", since);
  if ((count ?? 0) >= DAILY_LIMIT_PER_PROJECT) return { status: "limit" };

  // Réserve l'envoi : si la ligne existe déjà et a réussi (ou est en cours), c'est un doublon.
  // Un envoi raté ou fait avant la configuration des e-mails peut être retenté.
  const ref = refId.slice(0, 200);
  let logRow: { id: string } | null = null;
  const inserted = await admin
    .from("client_notifications")
    .insert({ project_id: project.id, kind, ref_id: ref, recipient })
    .select("id")
    .single();
  if (inserted.data) logRow = inserted.data;
  else {
    const { data: retry } = await admin
      .from("client_notifications")
      .update({ status: "pending", error: null, recipient })
      .eq("project_id", project.id)
      .eq("kind", kind)
      .eq("ref_id", ref)
      .in("status", ["failed", "skipped"])
      .select("id")
      .maybeSingle();
    logRow = retry;
  }
  if (!logRow) return { status: "duplicate" };

  const { data: profile } = await admin
    .from("profiles")
    .select("studio_name, studio_contact, studio_accent")
    .eq("id", project.user_id)
    .single();
  const studioName = (profile?.studio_name || "").trim() || "Votre studio";
  const contact = profile?.studio_contact || null;

  const email = buildClientEmail({
    kind,
    studio: { name: studioName, accent: profile?.studio_accent, contact },
    projectTitle: project.title,
    ...clientLinks(details.baseUrl, project.share_token),
    versionLabel: details.versionLabel,
    replyExcerpt: details.replyExcerpt,
    noteExcerpt: details.noteExcerpt,
    changes: details.changes,
    priceLabel: project.price_cents > 0 ? formatPrice(project.price_cents, project.currency) : null,
  });

  const links = clientLinks(details.baseUrl, project.share_token);
  const [result, pushed] = await Promise.all([
    emailAllowed
      ? sendEmail({
          to,
          ...email,
          studioName,
          // Le client répond directement au studio (jamais l'adresse du compte, qui reste privée)
          replyTo: contact && isEmailAddress(contact.trim()) ? contact.trim() : null,
        })
      : Promise.resolve({ ok: false, notConfigured: true, error: undefined as string | undefined }),
    hasPush
      ? sendPushToClient(admin, project.id, {
          title: `${studioName} · ${project.title}`,
          body: email.subject,
          url: links.shareUrl,
          tag: `${project.id}-${kind}`,
        }).catch(() => 0)
      : Promise.resolve(0),
  ]);

  if (result.ok || pushed > 0) {
    await admin.from("client_notifications").update({ status: "sent" }).eq("id", logRow.id);
    return { status: "sent" };
  }
  await admin
    .from("client_notifications")
    .update({ status: result.notConfigured ? "skipped" : "failed", error: result.error })
    .eq("id", logRow.id);
  return { status: result.notConfigured ? "skipped" : "failed", error: result.error };
}
