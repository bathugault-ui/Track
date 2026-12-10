import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";

/**
 * Notifications sur téléphone (Web Push, standard des navigateurs, gratuit).
 * Variables : NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:…).
 */
export const vapidPublicKey = () => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

export const isPushConfigured = () => Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let configured = false;
function setup() {
  if (configured || !isPushConfigured()) return isPushConfigured();
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:contact@example.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
  configured = true;
  return true;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Page ouverte au toucher de la notification. */
  url: string;
  /** Regroupe les notifications d'un même projet (la plus récente remplace l'ancienne). */
  tag?: string;
}

type PushTarget = { table: "push_subscriptions"; column: "user_id"; value: string } | { table: "client_push_subscriptions"; column: "project_id"; value: string };

/** Envoie à tous les appareils d'une cible. Les abonnements expirés sont supprimés. Renvoie le nombre d'envois réussis. */
async function sendPush(admin: SupabaseClient, target: PushTarget, msg: PushMessage): Promise<number> {
  if (!setup()) return 0;
  const { data: subs } = await admin.from(target.table).select("id, endpoint, p256dh, auth").eq(target.column, target.value);
  if (!subs?.length) return 0;
  const payload = JSON.stringify({
    title: msg.title.slice(0, 120),
    body: msg.body.slice(0, 240),
    url: msg.url,
    tag: msg.tag,
  });
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
          TTL: 24 * 3600,
          urgency: "high",
        });
        sent++;
        await admin.from(target.table).update({ last_used_at: new Date().toISOString() }).eq("id", s.id);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        // 404 / 410 : l'appareil s'est désabonné ou l'abonnement a expiré
        if (code === 404 || code === 410) await admin.from(target.table).delete().eq("id", s.id);
        else console.error("Notification non envoyée", code, (e as Error).message);
      }
    })
  );
  return sent;
}

/** Tous les appareils (téléphone, ordinateur) du studio. */
export const sendPushToUser = (admin: SupabaseClient, userId: string, msg: PushMessage) =>
  sendPush(admin, { table: "push_subscriptions", column: "user_id", value: userId }, msg);

/** Tous les appareils où le client a demandé à être prévenu pour ce projet. */
export const sendPushToClient = (admin: SupabaseClient, projectId: string, msg: PushMessage) =>
  sendPush(admin, { table: "client_push_subscriptions", column: "project_id", value: projectId }, msg);
