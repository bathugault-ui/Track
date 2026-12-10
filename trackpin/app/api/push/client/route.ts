import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isPushConfigured, sendPushToClient } from "@/lib/server/push";
import { appUrl } from "@/lib/server/notifications";

export const runtime = "nodejs";

/** Appareils prévenus au plus par projet (protection contre les abus). */
const MAX_DEVICES_PER_PROJECT = 20;

/**
 * Le client d'un projet demande à être prévenu sur cet appareil (téléphone ou ordinateur).
 * Pas de compte : le lien d'écoute (token) suffit, comme pour les notes.
 * POST { token, subscription, device? } · POST { token, test: true } · DELETE { token, endpoint }
 */
const str = (v: unknown, max: number) => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

async function projectFor(token: unknown) {
  const t = str(token, 200);
  if (!t || !supabaseAdmin) return null;
  const { data } = await supabaseAdmin.from("projects").select("id, title, share_token").eq("share_token", t).maybeSingle();
  return data;
}

async function readBody(req: Request) {
  try {
    return (await req.json()) as Record<string, unknown> & {
      subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    };
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  if (!isPushConfigured()) return NextResponse.json({ error: "Les notifications ne sont pas encore disponibles." }, { status: 503 });
  const body = await readBody(req);
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const project = await projectFor(body.token);
  if (!project) return NextResponse.json({ error: "Lien d’écoute introuvable." }, { status: 404 });

  if (body.test) {
    const sent = await sendPushToClient(supabaseAdmin, project.id, {
      title: project.title,
      body: "C’est activé : vous serez prévenu à chaque nouvelle version ou réponse du studio.",
      url: `${appUrl(req)}/share/${project.share_token}`,
      tag: `${project.id}-test`,
    });
    return sent > 0
      ? NextResponse.json({ sent })
      : NextResponse.json({ error: "Aucun appareil n’a reçu la notification. Réactivez-les ici." }, { status: 404 });
  }

  const endpoint = str(body.subscription?.endpoint, 1000);
  const p256dh = str(body.subscription?.keys?.p256dh, 200);
  const auth = str(body.subscription?.keys?.auth, 100);
  if (!endpoint || !p256dh || !auth || !/^https:\/\//.test(endpoint)) {
    return NextResponse.json({ error: "Abonnement invalide" }, { status: 400 });
  }
  const { count } = await supabaseAdmin
    .from("client_push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("project_id", project.id);
  if ((count ?? 0) >= MAX_DEVICES_PER_PROJECT) {
    return NextResponse.json({ error: "Trop d’appareils pour ce projet." }, { status: 429 });
  }
  const { error } = await supabaseAdmin
    .from("client_push_subscriptions")
    .upsert(
      { project_id: project.id, endpoint, p256dh, auth, device: str(body.device, 120) },
      { onConflict: "project_id,endpoint" }
    );
  if (error) {
    console.error("Abonnement client non enregistré", error.message);
    return NextResponse.json({ error: "L’abonnement n’a pas pu être enregistré. Réessayez." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  const body = await readBody(req);
  const project = body ? await projectFor(body.token) : null;
  const endpoint = body ? str(body.endpoint, 1000) : null;
  if (!project || !endpoint) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  await supabaseAdmin.from("client_push_subscriptions").delete().eq("project_id", project.id).eq("endpoint", endpoint);
  return NextResponse.json({ ok: true });
}
