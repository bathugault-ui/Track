import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { checkStopToken } from "@/lib/server/betaNudges";

export const runtime = "nodejs";

const page = (title: string, text: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f3ee;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1b19">
<main style="max-width:420px;padding:28px;margin:16px;background:#fff;border-radius:16px"><p style="font-size:22px;font-weight:700;margin:0 0 10px">.wave</p><h1 style="font-size:20px;margin:0 0 8px">${title}</h1><p style="margin:0;line-height:1.5">${text}</p></main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );

/** Lien « Ne plus recevoir ces rappels » des relances de la bêta. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const u = url.searchParams.get("u") || "";
  const t = url.searchParams.get("t") || "";
  if (!/^[0-9a-f-]{36}$/i.test(u) || !checkStopToken(u, t)) return page("Lien invalide", "Ce lien de désinscription n’est pas valide.", 400);
  if (!isAdminConfigured || !supabaseAdmin) return page("Indisponible", "Réessayez dans quelques minutes.", 503);
  const { error } = await supabaseAdmin.from("beta_nudges").insert({ user_id: u, kind: "stop", status: "stop" });
  if (error && !/duplicate|unique/i.test(error.message)) return page("Indisponible", "Réessayez dans quelques minutes.", 500);
  return page("C’est noté", "Tu ne recevras plus de rappels sur la bêta. Ton compte .wave et tes projets ne changent pas.");
}
