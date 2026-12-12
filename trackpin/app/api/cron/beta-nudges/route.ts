import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { runNudges } from "@/lib/server/betaNudges";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Passage quotidien (Vercel Cron, voir vercel.json) : envoie les relances si elles sont activées dans /admin. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET manquant" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Accès refusé" }, { status: 401 });
  if (!isAdminConfigured || !supabaseAdmin) return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });

  const { data } = await supabaseAdmin.from("beta_settings").select("*").maybeSingle();
  if (!(data as { auto_nudges?: boolean } | null)?.auto_nudges) return NextResponse.json({ skipped: "relances désactivées" });
  const run = await runNudges(supabaseAdmin, new URL(req.url).origin);
  if ("error" in run) return NextResponse.json(run, { status: 500 });
  return NextResponse.json(run);
}
