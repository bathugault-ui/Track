import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isPushConfigured, sendPushToUser } from "@/lib/server/push";
import { appUrl } from "@/lib/server/notifications";

export const runtime = "nodejs";

/**
 * Abonnement du téléphone du studio aux notifications.
 * POST { subscription, device? } : enregistre l'appareil · POST { test: true } : notification d'essai
 * DELETE { endpoint } : désabonne l'appareil. Toujours avec la session du studio (Authorization: Bearer).
 */
async function currentUser(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token || !supabaseAdmin) return null;
  const { data } = await supabaseAdmin.auth.getUser(token);
  return data.user ?? null;
}

const str = (v: unknown, max: number) => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

export async function POST(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  if (!isPushConfigured()) return NextResponse.json({ error: "Les notifications ne sont pas encore configurées sur le serveur." }, { status: 503 });
  const user = await currentUser(req);
  if (!user) return NextResponse.json({ error: "Connectez-vous pour activer les notifications." }, { status: 401 });

  let body: { subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }; device?: unknown; test?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  if (body.test) {
    const sent = await sendPushToUser(supabaseAdmin, user.id, {
      title: ".wave",
      body: "Les notifications marchent : vous serez prévenu dès qu’un client agit.",
      url: `${appUrl(req)}/dashboard`,
      tag: "test",
    });
    return sent > 0
      ? NextResponse.json({ sent })
      : NextResponse.json({ error: "Aucun appareil n’a reçu la notification. Réactivez-les sur ce téléphone." }, { status: 404 });
  }

  const endpoint = str(body.subscription?.endpoint, 1000);
  const p256dh = str(body.subscription?.keys?.p256dh, 200);
  const auth = str(body.subscription?.keys?.auth, 100);
  if (!endpoint || !p256dh || !auth || !/^https:\/\//.test(endpoint)) {
    return NextResponse.json({ error: "Abonnement invalide" }, { status: 400 });
  }
  const device = str(body.device, 120);
  // Un appareil = un endpoint : s'il change de compte, il passe au nouveau compte
  const { error } = await supabaseAdmin
    .from("push_subscriptions")
    .upsert({ user_id: user.id, endpoint, p256dh, auth, device }, { onConflict: "endpoint" });
  if (error) {
    console.error("Abonnement non enregistré", error.message);
    return NextResponse.json({ error: "L’abonnement n’a pas pu être enregistré. Réessayez." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!isAdminConfigured || !supabaseAdmin) return NextResponse.json({ error: "Base de données non configurée" }, { status: 503 });
  const user = await currentUser(req);
  if (!user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  let endpoint: string | null = null;
  try {
    endpoint = str((await req.json()).endpoint, 1000);
  } catch {
    /* corps vide */
  }
  if (!endpoint) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  await supabaseAdmin.from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", endpoint);
  return NextResponse.json({ ok: true });
}
