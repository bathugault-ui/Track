import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NUDGES_PER_RUN, pendingNudges, type AdminNudge, type NudgeKind } from "@/lib/adminTypes";
import { nudgeEmail } from "@/lib/betaNudgeEmail";
import { LEGAL } from "@/lib/legal";
import { computeTesters } from "@/lib/server/betaTesters";
import { sendEmail } from "@/lib/server/email";

const secret = () => process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

/** Jeton du lien « Ne plus recevoir ces rappels » (impossible à deviner pour un autre compte). */
export function stopToken(userId: string) {
  return createHmac("sha256", secret()).update(`nudge-stop:${userId}`).digest("hex").slice(0, 32);
}
export function checkStopToken(userId: string, token: string) {
  const want = Buffer.from(stopToken(userId));
  const got = Buffer.from(token || "");
  return Boolean(secret()) && want.length === got.length && timingSafeEqual(want, got);
}

export const appUrl = (fallback: string) => (process.env.NEXT_PUBLIC_APP_URL || fallback).replace(/\/$/, "");

export type NudgeRun = { sent: number; failed: number; pending: number; errors: string[] };

/** Envoie les relances en attente (une par étape et par testeur, NUDGES_PER_RUN au plus par passage). */
export async function runNudges(admin: SupabaseClient, origin: string): Promise<NudgeRun | { error: string }> {
  const [computed, logRes] = await Promise.all([
    computeTesters(admin),
    admin.from("beta_nudges").select("user_id, kind, status, error, sent_at").limit(5000),
  ]);
  if ("error" in computed) return { error: computed.error };
  if (logRes.error) return { error: "Table des relances absente : appliquez la migration." };
  const pending = pendingNudges(computed.testers, (logRes.data || []) as AdminNudge[]);
  const base = appUrl(origin);
  const run: NudgeRun = { sent: 0, failed: 0, pending: pending.length, errors: [] };

  for (const t of pending.slice(0, NUDGES_PER_RUN)) {
    const kind: NudgeKind = t.nudge;
    const stopUrl = `${base}/api/beta-nudges/stop?u=${t.id}&t=${stopToken(t.id)}`;
    const mail = nudgeEmail(kind, base, stopUrl);
    const res = await sendEmail({ to: t.email, ...mail, studioName: "", replyTo: LEGAL.contactEmail });
    await admin.from("beta_nudges").insert({
      user_id: t.id,
      kind,
      status: res.ok ? "sent" : "failed",
      error: res.ok ? null : res.error.slice(0, 300),
    });
    if (res.ok) run.sent += 1;
    else {
      run.failed += 1;
      run.errors.push(res.error);
      if ("notConfigured" in res && res.notConfigured) break;
    }
  }
  return run;
}
